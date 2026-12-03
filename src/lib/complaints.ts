import { z } from "zod";

import type { ComplaintChannel } from "@/generated/prisma/enums";
import type { ComplaintRemedy } from "@/generated/prisma/enums";
import { OFFERED_REMEDIES } from "@/lib/complaint-messages";
import {
  contactEmailSchema,
  contactNameSchema,
  contactPhoneSchema,
  inboxOf,
  invalidFields,
} from "@/lib/orders";
import prisma from "@/lib/prisma";
import { PUBLISHED } from "@/lib/published";
import { rateLimitSubject, takeToken, takeTokens } from "@/lib/rate-limit";

export const COMPLAINT_RATE_LIMIT = { limit: 5, windowMs: 10 * 60 * 1000 };

export const COMPLAINT_EMAIL_CAPS = {
  overall: { limit: 10, windowMs: 24 * 60 * 60 * 1000 },
  perContact: { limit: 3, windowMs: 24 * 60 * 60 * 1000 },
};

export const complaintFields = {
  product: z.string().trim().min(1).max(100),
  reference: z
    .string()
    .trim()
    .toUpperCase()
    .max(32)
    .regex(/^(BP\d{7,})?$/)
    .optional()
    .transform((value) => value || null),
  name: contactNameSchema,
  phone: contactPhoneSchema,
  address: z.string().trim().min(5).max(200),
  description: z.string().trim().min(10).max(2000),
  remedy: z.enum(OFFERED_REMEDIES),
};

export const complaintInputSchema = z.object({
  ...complaintFields,
  email: contactEmailSchema,
  extra_info: z.string().optional(),
});

export type ComplaintResult =
  | {
      ok: true;
      number: number;
      goods: string;
      createdAt: Date;
      notify: boolean;
    }
  | { ok: false; code: "VALIDATION_ERROR"; fields: string[] }
  | { ok: false; code: "REJECTED" };

export type PublicComplaintResult =
  | Omit<Extract<ComplaintResult, { ok: true }>, "notify">
  | Extract<ComplaintResult, { ok: false }>;

export function publicComplaintResult(
  result: ComplaintResult,
): PublicComplaintResult {
  if (!result.ok) return result;

  return {
    ok: true,
    number: result.number,
    goods: result.goods,
    createdAt: result.createdAt,
  };
}

export function listComplaintGoods() {
  return prisma.product.findMany({
    where: PUBLISHED,
    orderBy: { id: "asc" },
    select: { slug: true, name: true },
  });
}

export type ComplaintRecord = {
  product: { id: number; name: string };
  reference: string | null;
  name: string;
  email: string | null;
  phone: string;
  address: string;
  description: string;
  remedy: ComplaintRemedy;
  channel: ComplaintChannel;
  enteredBy: string | null;
};

export function writeComplaint(record: ComplaintRecord, now: Date) {
  return prisma.complaint.create({
    data: {
      channel: record.channel,
      enteredBy: record.enteredBy,
      productId: record.product.id,
      goods: record.product.name,
      orderReference: record.reference,
      name: record.name,
      email: record.email,
      phone: record.phone,
      address: record.address,
      description: record.description,
      remedy: record.remedy,
      createdAt: now,
    },
    select: { id: true, goods: true, createdAt: true },
  });
}

export async function fileComplaint(
  raw: unknown,
  ipAddress: string | null,
  now = new Date(),
): Promise<ComplaintResult> {
  const parsed = complaintInputSchema.safeParse(raw);

  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      fields: invalidFields(parsed.error.issues),
    };
  }

  const input = parsed.data;

  if (input.extra_info) return { ok: false, code: "REJECTED" };

  if (
    ipAddress &&
    !takeToken(
      `complaint:${rateLimitSubject(ipAddress)}`,
      COMPLAINT_RATE_LIMIT,
      now.getTime(),
    )
  ) {
    return { ok: false, code: "REJECTED" };
  }

  const product = await prisma.product.findUnique({
    where: { slug: input.product, ...PUBLISHED },
    select: { id: true, name: true },
  });

  if (!product) {
    return { ok: false, code: "VALIDATION_ERROR", fields: ["product"] };
  }

  const complaint = await writeComplaint(
    {
      ...input,
      product,
      channel: "WEBSITE",
      enteredBy: null,
    },
    now,
  );

  const notify = takeTokens(
    [
      { key: "complaint-email", options: COMPLAINT_EMAIL_CAPS.overall },
      {
        key: `complaint-email:phone:${input.phone}`,
        options: COMPLAINT_EMAIL_CAPS.perContact,
      },
      {
        key: `complaint-email:inbox:${inboxOf(input.email)}`,
        options: COMPLAINT_EMAIL_CAPS.perContact,
      },
    ],
    now.getTime(),
  );

  return {
    ok: true,
    number: complaint.id,
    goods: complaint.goods,
    createdAt: complaint.createdAt,
    notify,
  };
}
