import type { ComplaintResult } from "@/lib/complaints";
import {
  complaintDecisionEmail,
  complaintReceivedEmail,
  ownerComplaintEmail,
} from "@/lib/email/templates";
import { sendEmail } from "@/lib/email/transport";
import type { Send } from "@/lib/order-emails";
import prisma from "@/lib/prisma";

export async function sendComplaintEmails(
  id: number,
  send: Send = sendEmail,
  ownerEmail = process.env.OWNER_EMAIL,
) {
  try {
    const complaint = await prisma.complaint.findUnique({
      where: { id },
      select: {
        id: true,
        channel: true,
        createdAt: true,
        goods: true,
        remedy: true,
        orderReference: true,
        name: true,
        phone: true,
        email: true,
        address: true,
        description: true,
      },
    });
    if (!complaint?.email) return;

    const data = { ...complaint, email: complaint.email, number: complaint.id };

    await send({
      to: complaint.email,
      message: complaintReceivedEmail(data),
      idempotencyKey: `complaint/${complaint.id}`,
    });

    if (ownerEmail && complaint.channel === "WEBSITE") {
      await send({
        to: ownerEmail,
        message: ownerComplaintEmail(data),
        idempotencyKey: `owner-complaint/${complaint.id}`,
      });
    }
  } catch (error) {
    console.error(`Complaint email ${id} could not be handled:`, error);
  }
}

export async function sendFiledComplaintEmails(
  result: ComplaintResult,
  send: Send = sendEmail,
  ownerEmail = process.env.OWNER_EMAIL,
) {
  if (!result.ok || !result.notify) return;
  await sendComplaintEmails(result.number, send, ownerEmail);
}

export async function sendComplaintDecisionEmail(
  id: number,
  send: Send = sendEmail,
) {
  try {
    const complaint = await prisma.complaint.findUnique({
      where: { id },
      select: {
        id: true,
        createdAt: true,
        goods: true,
        email: true,
        upheldAt: true,
        rejectedAt: true,
        resolution: true,
      },
    });
    const decidedAt = complaint?.upheldAt ?? complaint?.rejectedAt;
    if (!complaint?.email || !decidedAt || !complaint.resolution) return;

    const sent = await send({
      to: complaint.email,
      message: complaintDecisionEmail({
        number: complaint.id,
        createdAt: complaint.createdAt,
        goods: complaint.goods,
        upheld: complaint.upheldAt !== null,
        decidedAt,
        resolution: complaint.resolution,
      }),
      idempotencyKey: `complaint-decision/${complaint.id}`,
    });

    await prisma.complaint.update({
      where: { id },
      data: { resolutionEmail: sent.status },
    });
  } catch (error) {
    console.error(
      `Complaint decision email ${id} could not be handled:`,
      error,
    );
  }
}
