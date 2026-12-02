import type { OrderEventKind } from "@/generated/prisma/enums";
import {
  orderAcceptedEmail,
  orderCancelledEmail,
  type OrderEmailData,
  orderSentEmail,
  orderUpdatedEmail,
  ownerNotificationEmail,
  ownerUnmatchedWithdrawalEmail,
  ownerWithdrawalEmail,
  ownerWithdrawalUnacknowledgedEmail,
  withdrawalReceivedEmail,
} from "@/lib/email/templates";
import { DeliveryMethod } from "@/lib/delivery";
import { sendEmail, type Sent } from "@/lib/email/transport";
import { parseOrderChanges } from "@/lib/order-change";
import prisma from "@/lib/prisma";
import {
  isSubscribed,
  unsubscribeHeaders,
  unsubscribeUrl,
} from "@/lib/subscriptions";

export type Send = typeof sendEmail;

export const EMAIL_STEPS = ["send", "cancel"] as const;
export type EmailStep = (typeof EMAIL_STEPS)[number];

export function isEmailStep(step: string): step is EmailStep {
  return (EMAIL_STEPS as readonly string[]).includes(step);
}

const STEP_KIND: Record<EmailStep, OrderEventKind> = {
  send: "SEND",
  cancel: "CANCEL",
};

async function loadOrder(reference: string) {
  const order = await prisma.order.findUnique({
    where: { reference },
    select: {
      id: true,
      reference: true,
      contactName: true,
      contactPhone: true,
      customer: { select: { id: true, email: true } },
      items: {
        orderBy: { id: "asc" },
        select: { name: true, quantity: true, unitPriceCents: true },
      },
      deliveryCents: true,
      totalCents: true,
      deliveryMethod: true,
      officeCarrier: true,
      officeCity: true,
      officeName: true,
      officeStreet: true,
      sentAt: true,
      withdrawnAt: true,
      withdrawalName: true,
    },
  });
  if (!order) return null;

  const data: OrderEmailData = {
    reference: order.reference,
    contactName: order.contactName,
    contactPhone: order.contactPhone,
    email: order.customer.email,
    items: order.items,
    deliveryMethod: order.deliveryMethod,
    deliveryCents: order.deliveryCents,
    totalCents: order.totalCents,
    office:
      order.officeCarrier &&
      order.officeCity &&
      order.officeName &&
      order.officeStreet
        ? {
            carrier: order.officeCarrier,
            city: order.officeCity,
            name: order.officeName,
            street: order.officeStreet,
          }
        : null,
  };
  return { order, data };
}

async function latestEvent(orderId: number, kind: OrderEventKind) {
  return prisma.orderEvent.findFirst({
    where: { orderId, kind },
    orderBy: { id: "desc" },
    select: { id: true },
  });
}

function unsubscribeLinks(customerId: number) {
  try {
    return {
      url: unsubscribeUrl(customerId),
      headers: unsubscribeHeaders(customerId),
    };
  } catch (error) {
    console.error("Unsubscribe link could not be signed:", error);
    return null;
  }
}

function recorded(sent: Sent) {
  return { emailStatus: sent.status, resendEmailId: sent.resendEmailId };
}

async function report(label: string, work: () => Promise<void>) {
  try {
    await work();
  } catch (error) {
    console.error(`Order email "${label}" could not be handled:`, error);
  }
}

export function sendPlacedEmails(
  reference: string,
  repeated: boolean,
  send: Send = sendEmail,
  ownerEmail = process.env.OWNER_EMAIL,
) {
  return report(`placed ${reference}`, async () => {
    const loaded = await loadOrder(reference);
    if (!loaded) return;
    const { order, data } = loaded;
    const customerId = order.customer.id;
    const subscribed = await isSubscribed(customerId);
    const links = subscribed ? unsubscribeLinks(customerId) : null;

    const sent = await send({
      to: data.email,
      message: orderAcceptedEmail({ ...data, unsubscribeUrl: links?.url }),
      idempotencyKey: `order-accepted/${reference}`,
      headers: links?.headers,
    });
    const placed = await latestEvent(order.id, "PLACED");
    if (placed) {
      await prisma.orderEvent.updateMany({
        where: {
          id: placed.id,
          OR: [
            { emailStatus: null },
            { emailStatus: { in: ["FAILED", "SKIPPED"] } },
          ],
        },
        data: recorded(sent),
      });
    }

    if (!repeated && ownerEmail) {
      await send({
        to: ownerEmail,
        message: ownerNotificationEmail(data),
        idempotencyKey: `owner-notification/${reference}`,
      });
    }
  });
}

export function sendStepEmail(
  reference: string,
  step: EmailStep,
  eventId: number,
  send: Send = sendEmail,
) {
  return report(`${step} ${reference}`, async () => {
    const loaded = await loadOrder(reference);
    if (!loaded) return;
    const { order, data } = loaded;

    const event = await prisma.orderEvent.findFirst({
      where: { id: eventId, orderId: order.id, kind: STEP_KIND[step] },
      select: { id: true },
    });
    if (!event) return;

    const message =
      step === "cancel"
        ? orderCancelledEmail(data, order.withdrawnAt !== null)
        : data.office
          ? orderSentEmail({ ...data, office: data.office })
          : null;
    if (!message) return;

    const sent = await send({
      to: data.email,
      message,
      idempotencyKey: `order-${step}/${event.id}`,
    });
    await prisma.orderEvent.update({
      where: { id: event.id },
      data: recorded(sent),
    });
  });
}

export function sendEditEmail(
  reference: string,
  eventId: number,
  send: Send = sendEmail,
) {
  return report(`edit ${reference}`, async () => {
    const loaded = await loadOrder(reference);
    if (!loaded) return;
    const { order, data } = loaded;

    const event = await prisma.orderEvent.findFirst({
      where: { id: eventId, orderId: order.id, kind: "EDIT" },
      select: { id: true },
    });
    if (!event) return;

    const customerId = order.customer.id;
    const links = (await isSubscribed(customerId))
      ? unsubscribeLinks(customerId)
      : null;
    const sent = await send({
      to: data.email,
      message: orderUpdatedEmail({ ...data, unsubscribeUrl: links?.url }),
      idempotencyKey: `order-edit/${event.id}`,
      headers: links?.headers,
    });
    await prisma.orderEvent.update({
      where: { id: event.id },
      data: recorded(sent),
    });
  });
}

export const WITHDRAWAL_RETRY_DELAYS_MS = [60_000, 300_000, 900_000];

export function sendWithdrawalEmails(
  reference: string,
  send: Send = sendEmail,
  ownerEmail = process.env.OWNER_EMAIL,
  retryDelaysMs = WITHDRAWAL_RETRY_DELAYS_MS,
) {
  return report(`withdrawal ${reference}`, async () => {
    const loaded = await loadOrder(reference);
    const withdrawnAt = loaded?.order.withdrawnAt;
    if (!loaded || !withdrawnAt) return;
    const { order, data } = loaded;
    const withdrawal = {
      reference,
      withdrawnAt,
      sent: order.sentAt !== null,
      local: order.deliveryMethod === DeliveryMethod.LOCAL,
      contactPhone: data.contactPhone,
      email: data.email,
    };

    const event = await latestEvent(order.id, "WITHDRAWN");
    const acknowledge = async () => {
      const sent = await send({
        to: data.email,
        message: withdrawalReceivedEmail(withdrawal),
        idempotencyKey: `withdrawal/${reference}`,
      });
      if (event) {
        await prisma.orderEvent.update({
          where: { id: event.id },
          data: recorded(sent),
        });
      }
      return sent;
    };

    let sent = await acknowledge();

    if (ownerEmail) {
      await send({
        to: ownerEmail,
        message: ownerWithdrawalEmail({
          ...withdrawal,
          withdrawalName: order.withdrawalName,
        }),
        idempotencyKey: `owner-withdrawal/${reference}`,
      });
    }

    for (const delayMs of retryDelaysMs) {
      if (sent.status !== "FAILED") return;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      sent = await acknowledge();
    }

    if (sent.status === "FAILED" && ownerEmail) {
      await send({
        to: ownerEmail,
        message: ownerWithdrawalUnacknowledgedEmail(withdrawal),
        idempotencyKey: `owner-withdrawal-unacknowledged/${reference}`,
      });
    }
  });
}

export function sendUnmatchedWithdrawalEmail(
  eventId: number,
  send: Send = sendEmail,
  ownerEmail = process.env.OWNER_EMAIL,
) {
  return report(`unmatched withdrawal ${eventId}`, async () => {
    if (!ownerEmail) return;
    const event = await prisma.orderEvent.findUnique({
      where: { id: eventId },
      select: {
        kind: true,
        changes: true,
        order: { select: { reference: true, contactPhone: true } },
      },
    });
    if (!event || event.kind !== "WITHDRAWAL_UNMATCHED") return;

    const typed = { name: "", phone: "", email: "" };
    for (const change of parseOrderChanges(event.changes)) {
      if (change.field in typed && typeof change.to === "string") {
        typed[change.field as keyof typeof typed] = change.to;
      }
    }

    const sent = await send({
      to: ownerEmail,
      message: ownerUnmatchedWithdrawalEmail({
        reference: event.order.reference,
        orderPhone: event.order.contactPhone,
        typed,
      }),
      idempotencyKey: `owner-withdrawal-unmatched/${eventId}`,
    });
    await prisma.orderEvent.update({
      where: { id: eventId },
      data: { emailStatus: sent.status },
    });
  });
}
