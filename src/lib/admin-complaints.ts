import { z } from "zod";

import { complaintFields, writeComplaint } from "@/lib/complaints";
import { contactEmailSchema, invalidFields } from "@/lib/orders";
import prisma from "@/lib/prisma";

export const recordComplaintSchema = z
  .object({
    ...complaintFields,
    channel: z.enum(["PHONE", "EMAIL"]),
    email: z
      .union([z.literal(""), contactEmailSchema])
      .optional()
      .transform((value) => value || null),
  })
  .superRefine((input, context) => {
    if (input.channel === "EMAIL" && !input.email) {
      context.addIssue({ code: "custom", path: ["email"], message: "email" });
    }
  });

export type ComplaintRecordResult =
  | { ok: true; number: number; hasEmail: boolean }
  | { ok: false; code: "VALIDATION_ERROR"; fields: string[] };

export function listAllComplaintGoods() {
  return prisma.product.findMany({
    orderBy: [{ isPublished: "desc" }, { id: "asc" }],
    select: { slug: true, name: true },
  });
}

export async function recordComplaint(
  raw: unknown,
  adminEmail: string,
  now = new Date(),
): Promise<ComplaintRecordResult> {
  const parsed = recordComplaintSchema.safeParse(raw);

  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      fields: invalidFields(parsed.error.issues),
    };
  }

  const input = parsed.data;
  const product = await prisma.product.findUnique({
    where: { slug: input.product },
    select: { id: true, name: true },
  });

  if (!product) {
    return { ok: false, code: "VALIDATION_ERROR", fields: ["product"] };
  }

  const complaint = await writeComplaint(
    { ...input, product, enteredBy: adminEmail },
    now,
  );

  return { ok: true, number: complaint.id, hasEmail: input.email !== null };
}

export const COMPLAINTS_MAX = 500;

export const COMPLAINT_DECISIONS = ["uphold", "reject"] as const;
export type ComplaintDecision = (typeof COMPLAINT_DECISIONS)[number];

export const resolveComplaintSchema = z.object({
  id: z.coerce.number().int().positive(),
  decision: z.enum(COMPLAINT_DECISIONS),
  resolution: z.string().trim().min(5).max(1000),
});

export type ComplaintResolveResult =
  | { ok: true; id: number; decision: ComplaintDecision }
  | { ok: false; code: "VALIDATION_ERROR"; fields: string[] }
  | { ok: false; code: "NOT_FOUND" }
  | { ok: false; code: "STALE" };

export function complaintStatus(complaint: {
  upheldAt: Date | null;
  rejectedAt: Date | null;
}) {
  if (complaint.upheldAt) return "UPHELD" as const;
  if (complaint.rejectedAt) return "REJECTED" as const;
  return "OPEN" as const;
}

export function listComplaints() {
  return prisma.complaint.findMany({
    orderBy: { id: "desc" },
    take: COMPLAINTS_MAX,
    select: {
      id: true,
      channel: true,
      enteredBy: true,
      createdAt: true,
      goods: true,
      orderReference: true,
      name: true,
      phone: true,
      email: true,
      address: true,
      description: true,
      remedy: true,
      upheldAt: true,
      rejectedAt: true,
      resolution: true,
      adminEmail: true,
      resolutionEmail: true,
    },
  });
}

export type AdminComplaint = Awaited<ReturnType<typeof listComplaints>>[number];

export function getComplaintForPrint(id: number) {
  return prisma.complaint.findUnique({
    where: { id },
    select: {
      id: true,
      channel: true,
      createdAt: true,
      goods: true,
      orderReference: true,
      name: true,
      address: true,
      remedy: true,
      upheldAt: true,
      rejectedAt: true,
      resolution: true,
    },
  });
}

export async function resolveComplaint(
  raw: unknown,
  adminEmail: string,
  now = new Date(),
): Promise<ComplaintResolveResult> {
  const parsed = resolveComplaintSchema.safeParse(raw);

  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      fields: invalidFields(parsed.error.issues),
    };
  }

  const { id, decision, resolution } = parsed.data;
  const { count } = await prisma.complaint.updateMany({
    where: { id, upheldAt: null, rejectedAt: null },
    data: {
      ...(decision === "uphold" ? { upheldAt: now } : { rejectedAt: now }),
      resolution,
      adminEmail,
    },
  });

  if (count === 1) return { ok: true, id, decision };

  const exists = await prisma.complaint.count({ where: { id } });
  return exists
    ? { ok: false, code: "STALE" }
    : { ok: false, code: "NOT_FOUND" };
}
