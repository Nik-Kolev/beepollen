"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";

import {
  type ComplaintRecordResult,
  type ComplaintResolveResult,
  recordComplaint,
  resolveComplaint,
} from "@/lib/admin-complaints";
import { requireAdmin } from "@/lib/admin-session";
import { text } from "@/lib/checkout-payload";
import {
  sendComplaintDecisionEmail,
  sendComplaintEmails,
} from "@/lib/complaint-emails";
import { complaintPayload } from "@/lib/complaint-payload";

export async function resolveComplaintAction(
  _previous: ComplaintResolveResult | null,
  formData: FormData,
): Promise<ComplaintResolveResult> {
  const { email } = await requireAdmin();
  const result = await resolveComplaint(
    {
      id: text(formData.get("id")),
      decision: text(formData.get("decision")),
      resolution: text(formData.get("resolution")),
    },
    email,
  );

  if (result.ok) {
    const { id } = result;
    after(() => sendComplaintDecisionEmail(id));
    revalidatePath("/admin/complaints");
  }
  return result;
}

export async function recordComplaintAction(
  _previous: ComplaintRecordResult | null,
  formData: FormData,
): Promise<ComplaintRecordResult> {
  const { email } = await requireAdmin();
  const result = await recordComplaint(
    {
      ...complaintPayload(formData),
      channel: text(formData.get("channel")),
    },
    email,
  );

  if (result.ok) {
    const { number } = result;
    if (result.hasEmail) after(() => sendComplaintEmails(number));
    revalidatePath("/admin/complaints");
  }
  return result;
}
