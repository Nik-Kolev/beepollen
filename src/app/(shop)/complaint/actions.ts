"use server";

import { after } from "next/server";

import { clientIp } from "@/lib/client-ip";
import { sendFiledComplaintEmails } from "@/lib/complaint-emails";
import { complaintPayload } from "@/lib/complaint-payload";
import {
  fileComplaint,
  publicComplaintResult,
  type PublicComplaintResult,
} from "@/lib/complaints";

export async function submitComplaint(
  _previous: PublicComplaintResult | null,
  formData: FormData,
): Promise<PublicComplaintResult> {
  const result = await fileComplaint(
    complaintPayload(formData),
    await clientIp(),
  );

  if (result.ok) after(() => sendFiledComplaintEmails(result));
  return publicComplaintResult(result);
}
