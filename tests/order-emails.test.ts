import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";

import {
  applyOrderStep,
  type OrderStatus,
  type OrderStep,
  recordOrderStep,
} from "@/lib/admin-orders";
import { LOCAL_DELIVERY_CITY } from "@/lib/delivery";
import { readEmailToken } from "@/lib/email-token";
import type { Outgoing, Sent } from "@/lib/email/transport";
import { editOrderContact } from "@/lib/order-edit";
import {
  sendEditEmail,
  sendPlacedEmails,
  sendStepEmail,
  sendUnmatchedWithdrawalEmail,
  sendWithdrawalEmails,
} from "@/lib/order-emails";
import { placeOrder } from "@/lib/orders";
import prisma from "@/lib/prisma";
import { withdrawFromOrder } from "@/lib/withdrawal";

import { validCheckoutInput } from "./support/checkout";

after(async () => {
  await prisma.$disconnect();
});

const OWNER = "owner@example.com";

function recorder(status: Sent["status"] = "SENT") {
  const sent: Outgoing[] = [];
  const send = async (outgoing: Outgoing) => {
    sent.push(outgoing);
    return {
      status,
      resendEmailId: status === "SENT" ? randomUUID() : null,
    };
  };
  return { sent, send };
}

async function place(overrides: Record<string, unknown> = {}) {
  const input = validCheckoutInput(overrides);
  const result = await placeOrder(input, null);
  if (!result.ok) throw new Error("order was refused");
  return { reference: result.order.reference, input };
}

async function statusOf(reference: string, kind: string) {
  const event = await prisma.orderEvent.findFirst({
    where: { order: { reference }, kind: kind as never },
    orderBy: { id: "desc" },
    select: { emailStatus: true },
  });
  return event?.emailStatus ?? null;
}

test("a placed order sends the buyer's confirmation and the owner's notice, and records the buyer's", async () => {
  const { reference, input } = await place();
  const { sent, send } = recorder();

  await sendPlacedEmails(reference, false, send, OWNER);

  assert.deepEqual(
    sent.map(({ to, idempotencyKey }) => ({ to, idempotencyKey })),
    [
      { to: input.email, idempotencyKey: `order-accepted/${reference}` },
      { to: OWNER, idempotencyKey: `owner-notification/${reference}` },
    ],
  );
  assert.equal(sent[0].message.subject, `Поръчка ${reference} е приета`);
  assert.equal(await statusOf(reference, "PLACED"), "SENT");
});

test("a replayed submission resends the buyer's confirmation alone, under the same key", async () => {
  const { reference, input } = await place();
  const { sent, send } = recorder();

  await sendPlacedEmails(reference, true, send, OWNER);

  assert.deepEqual(
    sent.map(({ to, idempotencyKey }) => ({ to, idempotencyKey })),
    [{ to: input.email, idempotencyKey: `order-accepted/${reference}` }],
  );
});

test("with no owner address set, only the buyer is written to", async () => {
  const { reference } = await place();
  const { sent, send } = recorder();

  await sendPlacedEmails(reference, false, send, undefined);

  assert.equal(sent.length, 1);
});

test("with no API key the confirmation is recorded as skipped", async () => {
  const { reference } = await place();

  await sendPlacedEmails(reference, false);

  assert.equal(await statusOf(reference, "PLACED"), "SKIPPED");
});

test("a failed send is recorded as failed and does not throw", async () => {
  const { reference } = await place();
  const { send } = recorder("FAILED");

  await sendPlacedEmails(reference, false, send, OWNER);

  assert.equal(await statusOf(reference, "PLACED"), "FAILED");
});

async function step(reference: string, next: OrderStep, from: OrderStatus) {
  const { result, eventId } = await recordOrderStep(
    reference,
    next,
    from,
    new Date(),
    false,
    null,
  );
  if (!result.ok || eventId === null) throw new Error("step was refused");
  return eventId;
}

async function statusOfEvent(id: number) {
  const event = await prisma.orderEvent.findUniqueOrThrow({
    where: { id },
    select: { emailStatus: true },
  });
  return event.emailStatus;
}

test("an unknown order sends nothing and does not throw", async () => {
  const { sent, send } = recorder();

  await sendPlacedEmails("BP0101990", false, send, OWNER);
  await sendStepEmail("BP0101990", "send", 1, send);
  await sendWithdrawalEmails("BP0101990", send);

  assert.equal(sent.length, 0);
});

test("a send that throws is reported, not thrown, and records nothing", async () => {
  const { reference } = await place();
  let calls = 0;
  const failing = async () => {
    calls += 1;
    throw new Error("database gone");
  };

  await sendPlacedEmails(reference, false, failing, OWNER);

  assert.equal(calls, 1);
  assert.equal(await statusOf(reference, "PLACED"), null);
});

test("a replay never downgrades a confirmation already sent", async () => {
  const { reference } = await place();

  await sendPlacedEmails(reference, false, recorder("SENT").send, OWNER);
  await sendPlacedEmails(reference, true, recorder("FAILED").send, OWNER);

  assert.equal(await statusOf(reference, "PLACED"), "SENT");
});

test("marking an Econt order sent emails the buyer and records it on that step", async () => {
  const { reference, input } = await place();
  const eventId = await step(reference, "send", "new");
  const { sent, send } = recorder();

  await sendStepEmail(reference, "send", eventId, send);

  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, input.email);
  assert.equal(sent[0].message.subject, `Поръчка ${reference} е изпратена`);
  assert.equal(sent[0].idempotencyKey, `order-send/${eventId}`);
  assert.equal(await statusOfEvent(eventId), "SENT");
});

test("each send after an undo is its own email, recorded on its own step", async () => {
  const { reference } = await place();
  const { sent, send } = recorder();

  const first = await step(reference, "send", "new");
  await step(reference, "undo", "sent");
  const second = await step(reference, "send", "new");
  await sendStepEmail(reference, "send", first, send);
  await sendStepEmail(reference, "send", second, send);

  assert.deepEqual(
    sent.map(({ idempotencyKey }) => idempotencyKey),
    [`order-send/${first}`, `order-send/${second}`],
  );
  assert.equal(await statusOfEvent(first), "SENT");
  assert.equal(await statusOfEvent(second), "SENT");
});

test("cancelling an order emails the buyer and records it on that step", async () => {
  const { reference } = await place();
  const eventId = await step(reference, "cancel", "new");
  const { sent, send } = recorder();

  await sendStepEmail(reference, "cancel", eventId, send);

  assert.equal(sent[0].message.subject, `Поръчка ${reference} е анулирана`);
  assert.equal(await statusOfEvent(eventId), "SENT");
});

test("a step email naming another order's or another kind's event sends nothing", async () => {
  const { reference } = await place();
  const other = await place();
  const foreign = await step(other.reference, "send", "new");
  const own = await step(reference, "cancel", "new");
  const { sent, send } = recorder();

  await sendStepEmail(reference, "send", foreign, send);
  await sendStepEmail(reference, "send", own, send);

  assert.equal(sent.length, 0);
});

test("a withdrawal is acknowledged to the buyer and recorded on the withdrawal", async () => {
  const { reference, input } = await place();
  await applyOrderStep(reference, "send", "new");
  await withdrawFromOrder(
    {
      reference,
      name: "Иван Иванов",
      phone: input.phone,
      email: input.email,
    },
    null,
  );
  const { sent, send } = recorder();

  await sendWithdrawalEmails(reference, send);

  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, input.email);
  assert.equal(sent[0].idempotencyKey, `withdrawal/${reference}`);
  assert.ok(sent[0].message.text.includes("уговорим връщането"));
  assert.ok(sent[0].message.text.includes(`имейл ${input.email}`));
  assert.equal(await statusOf(reference, "WITHDRAWN"), "SENT");
});

test("an office order is acknowledged as one even when a snapshot column is empty", async () => {
  const { reference, input } = await place();
  await applyOrderStep(reference, "send", "new");
  await prisma.order.update({
    where: { reference },
    data: { officeCity: null },
  });
  await withdrawFromOrder(
    { reference, name: "Иван Иванов", phone: input.phone, email: input.email },
    null,
  );
  const { sent, send } = recorder();

  await sendWithdrawalEmails(reference, send, "");

  assert.ok(sent[0].message.text.includes("уговорим връщането"));
  assert.ok(
    !sent[0].message.text.includes("уговорим как да ни върнете стоката"),
  );
});

test("a Popovo order withdrawn after the hand-over is acknowledged with a call, not an office", async () => {
  const { reference, input } = await place({
    deliveryMethod: "LOCAL",
    officeCode: "",
  });
  await applyOrderStep(reference, "handOver", "new");
  await withdrawFromOrder(
    { reference, name: "Иван Иванов", phone: input.phone, email: input.email },
    null,
  );
  const { sent, send } = recorder();

  await sendWithdrawalEmails(reference, send, "");

  assert.ok(
    sent[0].message.text.includes("уговорим как да ни върнете стоката"),
  );
  assert.ok(!sent[0].message.text.includes("Еконт"));
});

test("cancelling a reopened order the buyer withdrew says so", async () => {
  const { reference, input } = await place();
  await withdrawFromOrder(
    { reference, name: "Иван Иванов", phone: input.phone, email: input.email },
    null,
  );
  await step(reference, "undo", "cancelled");
  const eventId = await step(reference, "cancel", "new");
  const { sent, send } = recorder();

  await sendStepEmail(reference, "cancel", eventId, send);

  assert.ok(sent[0].message.text.includes("е анулирана след отказа ви"));
});

test("a withdrawal also tells the owner, naming who withdrew and whether the order left", async () => {
  const { reference, input } = await place();
  await withdrawFromOrder(
    {
      reference,
      name: "Петър Петров",
      phone: input.phone,
      email: input.email,
    },
    null,
  );
  const { sent, send } = recorder();

  await sendWithdrawalEmails(reference, send, OWNER);

  assert.deepEqual(
    sent.map(({ to, idempotencyKey }) => ({ to, idempotencyKey })),
    [
      { to: input.email, idempotencyKey: `withdrawal/${reference}` },
      { to: OWNER, idempotencyKey: `owner-withdrawal/${reference}` },
    ],
  );
  assert.ok(sent[1].message.text.includes("Петър Петров"));
  assert.ok(sent[1].message.text.includes("не я изпращайте"));
});

async function withdrawn() {
  const { reference, input } = await place();
  await withdrawFromOrder(
    { reference, name: "Иван Иванов", phone: input.phone, email: input.email },
    null,
  );
  return { reference, input };
}

function failingFirst(failures: number) {
  const sent: Outgoing[] = [];
  const send = async (outgoing: Outgoing): Promise<Sent> => {
    sent.push(outgoing);
    const buyerAttempts = sent.filter((s) => s.to !== OWNER).length;
    return outgoing.to !== OWNER && buyerAttempts <= failures
      ? { status: "FAILED", resendEmailId: null }
      : { status: "SENT", resendEmailId: randomUUID() };
  };
  return { sent, send };
}

const NO_WAIT = [0, 0, 0];
const UNACKNOWLEDGED = "не стигна до купувача";

test("a failed acknowledgement tells the owner at once, then is retried under the same key", async () => {
  const { reference, input } = await withdrawn();
  const { sent, send } = failingFirst(2);

  await sendWithdrawalEmails(reference, send, OWNER, NO_WAIT);

  assert.deepEqual(
    sent.map(({ to, idempotencyKey }) => ({ to, idempotencyKey })),
    [
      { to: input.email, idempotencyKey: `withdrawal/${reference}` },
      { to: OWNER, idempotencyKey: `owner-withdrawal/${reference}` },
      { to: input.email, idempotencyKey: `withdrawal/${reference}` },
      { to: input.email, idempotencyKey: `withdrawal/${reference}` },
    ],
  );
  assert.equal(await statusOf(reference, "WITHDRAWN"), "SENT");
  assert.ok(!sent[1].message.text.includes(UNACKNOWLEDGED));
});

test("an acknowledgement that never goes through sends the owner a second email to call the buyer", async () => {
  const { reference, input } = await withdrawn();
  const { sent, send } = failingFirst(Infinity);

  await sendWithdrawalEmails(reference, send, OWNER, NO_WAIT);

  const toBuyer = sent.filter(({ to }) => to === input.email);
  assert.equal(toBuyer.length, 1 + NO_WAIT.length);
  assert.equal(await statusOf(reference, "WITHDRAWN"), "FAILED");
  const owner = sent.at(-1);
  assert.equal(owner?.to, OWNER);
  assert.equal(
    owner?.idempotencyKey,
    `owner-withdrawal-unacknowledged/${reference}`,
  );
  assert.ok(owner?.message.text.includes(UNACKNOWLEDGED));
  assert.ok(owner?.message.html.includes(UNACKNOWLEDGED));
  assert.ok(
    owner?.message.text.includes(String(input.phone).replace(/^0/, "+359")),
  );
});

test("an acknowledgement skipped because sending is not set up is not retried", async () => {
  const { reference } = await withdrawn();
  const { sent, send } = recorder("SKIPPED");

  await sendWithdrawalEmails(reference, send, OWNER, NO_WAIT);

  assert.deepEqual(
    sent.map(({ to }) => to),
    [sent[0].to, OWNER],
  );
  assert.notEqual(sent[0].to, OWNER);
});

test("an order never withdrawn gets no acknowledgement", async () => {
  const { reference } = await place();
  const { sent, send } = recorder();

  await sendWithdrawalEmails(reference, send);

  assert.equal(sent.length, 0);
});

async function unmatchedWithdrawal() {
  const { reference, input } = await place();
  const outcome = await withdrawFromOrder(
    {
      reference,
      name: "Мария <b>Петрова</b>",
      phone: "0877111222",
      email: input.email,
    },
    null,
  );
  if (outcome.ok || outcome.code !== "UNMATCHED") {
    throw new Error("the withdrawal was not unmatched");
  }
  const order = await prisma.order.findUniqueOrThrow({
    where: { reference },
    select: { contactPhone: true },
  });
  return {
    reference,
    eventId: outcome.eventId,
    orderPhone: order.contactPhone,
  };
}

test("an unmatched withdrawal tells the owner what was typed and the order's own phone", async () => {
  const { reference, eventId, orderPhone } = await unmatchedWithdrawal();
  const { sent, send } = recorder();

  await sendUnmatchedWithdrawalEmail(eventId, send, OWNER);

  assert.deepEqual(
    sent.map(({ to, idempotencyKey }) => ({ to, idempotencyKey })),
    [{ to: OWNER, idempotencyKey: `owner-withdrawal-unmatched/${eventId}` }],
  );
  const { subject, text, html } = sent[0].message;
  assert.equal(subject, `Неприет отказ от поръчка ${reference}`);
  assert.ok(text.includes("Име: Мария <b>Петрова</b>"));
  assert.ok(text.includes("Телефон: +359877111222"));
  assert.ok(text.includes(orderPhone));
  assert.ok(html.includes("Мария &lt;b&gt;Петрова&lt;/b&gt;"));
  assert.ok(!html.includes("<b>Петрова"));
  const event = await prisma.orderEvent.findUniqueOrThrow({
    where: { id: eventId },
    select: { emailStatus: true, resendEmailId: true },
  });
  assert.deepEqual(event, { emailStatus: "SENT", resendEmailId: null });
});

test("an unmatched withdrawal sends nothing without an owner address", async () => {
  const { eventId } = await unmatchedWithdrawal();
  const { sent, send } = recorder();

  await sendUnmatchedWithdrawalEmail(eventId, send, "");

  assert.equal(sent.length, 0);
});

async function edit(reference: string, overrides: Record<string, unknown>) {
  const order = await prisma.order.findUniqueOrThrow({
    where: { reference },
    select: {
      contactName: true,
      contactPhone: true,
      customer: { select: { email: true } },
      deliveryMethod: true,
      officeCarrier: true,
      officeCode: true,
      items: { orderBy: { id: "asc" }, select: { slug: true, quantity: true } },
    },
  });
  const original = {
    name: order.contactName,
    email: order.customer.email,
    phone: order.contactPhone,
    deliveryMethod: order.deliveryMethod,
    officeCarrier: order.officeCarrier,
    officeCode: order.officeCode ?? "",
    items: order.items,
  };
  const result = await editOrderContact({
    reference,
    original,
    ...original,
    ...overrides,
  });
  if (!result.ok || result.eventId === null) {
    throw new Error("edit was refused");
  }
  return result;
}

test("an edit emails the buyer the order as it now stands, without their name, and records it on the edit", async () => {
  const { reference } = await place({ name: "Петър Петров" });
  const email = `fixed-${randomUUID()}@example.com`;
  const { eventId } = await edit(reference, { email, phone: "0899111222" });
  const { sent, send } = recorder();

  await sendEditEmail(reference, eventId ?? 0, send);

  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, email);
  assert.equal(sent[0].message.subject, `Поръчка ${reference} е обновена`);
  assert.equal(sent[0].idempotencyKey, `order-edit/${eventId}`);
  assert.ok(sent[0].message.text.includes("+359899111222"));
  assert.ok(!sent[0].message.text.includes("Петър"));
  assert.ok(!sent[0].message.html.includes("Петър"));
  assert.equal(await statusOfEvent(eventId ?? 0), "SENT");
});

test("a failed edit email is recorded as failed on the edit", async () => {
  const { reference } = await place();
  const { eventId } = await edit(reference, { phone: "0899111222" });
  const { send } = recorder("FAILED");

  await sendEditEmail(reference, eventId ?? 0, send);

  assert.equal(await statusOfEvent(eventId ?? 0), "FAILED");
});

test("an order switched to Попово is emailed with hand delivery and no office", async () => {
  const { reference } = await place();
  const before = await prisma.order.findUniqueOrThrow({
    where: { reference },
    select: { officeName: true, officeStreet: true },
  });
  assert.ok(before.officeStreet);
  const { eventId } = await edit(reference, {
    deliveryMethod: "LOCAL",
    officeCode: "",
  });
  const { sent, send } = recorder();

  await sendEditEmail(reference, eventId ?? 0, send);

  const text = sent[0].message.text;
  assert.ok(text.includes(`гр. ${LOCAL_DELIVERY_CITY}`));
  assert.ok(text.includes("Доставка: Безплатна"));
  assert.ok(!text.includes(before.officeStreet));
});

test("a corrected email with offers ticked tells the new address it is subscribed, with its own unsubscribe link", async () => {
  const { reference } = await place({ acceptsOffers: true });
  const email = `fixed-${randomUUID()}@example.com`;
  const { eventId } = await edit(reference, { email });
  const { customerId } = await prisma.order.findUniqueOrThrow({
    where: { reference },
    select: { customerId: true },
  });
  const { sent, send } = recorder();

  await sendEditEmail(reference, eventId ?? 0, send);

  assert.deepEqual(
    sent.map(({ to, idempotencyKey }) => ({ to, idempotencyKey })),
    [{ to: email, idempotencyKey: `order-edit/${eventId}` }],
  );
  const { message, headers } = sent[0];
  assert.match(message.text, /Абонирани сте/);
  assert.match(message.html, /Абонирани сте/);
  const token = /\/subscription\/unsubscribe\?token=([^\s>"]+)/.exec(
    message.text,
  )?.[1];
  assert.equal(readEmailToken(token ?? "", "unsubscribe"), customerId);
  assert.equal(
    headers?.["List-Unsubscribe-Post"],
    "List-Unsubscribe=One-Click",
  );
});

test("an edit email to a buyer who is not subscribed says nothing about a subscription", async () => {
  const { reference } = await place();
  const { eventId } = await edit(reference, { phone: "0899111222" });
  const { sent, send } = recorder();

  await sendEditEmail(reference, eventId ?? 0, send);

  assert.doesNotMatch(sent[0].message.text, /Абонирани сте/);
  assert.equal(sent[0].headers, undefined);
});

test("an edit email naming another order's or another kind's event sends nothing", async () => {
  const { reference } = await place();
  const other = await place();
  const foreign = await edit(other.reference, { name: "Петър Петров" });
  const cancel = await step(reference, "cancel", "new");
  const { sent, send } = recorder();

  await sendEditEmail(reference, foreign.eventId ?? 0, send);
  await sendEditEmail(reference, cancel, send);

  assert.equal(sent.length, 0);
});
