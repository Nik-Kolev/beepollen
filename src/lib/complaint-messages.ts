import type {
  ComplaintChannel,
  ComplaintRemedy,
} from "@/generated/prisma/enums";
import { FIELD_ERROR } from "@/lib/checkout-messages";
import type { PublicComplaintResult } from "@/lib/complaints";
import { CONTACT_EMAIL, OWNER_PHONE, SELLER } from "@/lib/site";

export const CHANNEL_LABEL: Record<ComplaintChannel, string> = {
  WEBSITE: "по електронен път чрез сайта",
  PHONE: "по телефона",
  EMAIL: "по имейл",
};

export function complaintAcceptedBy(channel: ComplaintChannel) {
  return `${SELLER.name}, ${CHANNEL_LABEL[channel]}`;
}

export const OFFERED_REMEDIES = [
  "REPLACE",
  "REFUND",
] as const satisfies readonly ComplaintRemedy[];

export const REMEDY_LABEL: Record<ComplaintRemedy, string> = {
  REPLACE: "Замяна със същата стока",
  PRICE_REDUCTION: "Намаляване на цената",
  REFUND: "Връщане на стоката и на парите",
};

export const COMPLAINT_FIELD_ERROR = {
  product: "Изберете стоката, за която е рекламацията.",
  reference:
    "Въведете номера на поръчката, например BP1810261, или оставете полето празно.",
  name: FIELD_ERROR.name,
  email: FIELD_ERROR.email,
  phone: FIELD_ERROR.phone,
  address: "Въведете адрес за връзка между 5 и 200 знака.",
  description: "Опишете какво не е наред, между 10 и 2000 знака.",
  remedy: "Изберете как искате да бъде решена рекламацията.",
} satisfies Record<
  | "product"
  | "reference"
  | "name"
  | "email"
  | "phone"
  | "address"
  | "description"
  | "remedy",
  string
>;

export const COMPLAINT_REFUSED = `Рекламацията не може да бъде приета през сайта в момента. Опитайте по-късно, обадете се на ${OWNER_PHONE.display} или пишете на ${CONTACT_EMAIL}.`;

export const INCOMPLETE_COMPLAINT =
  "Данните не са пълни. Презаредете страницата и опитайте отново.";

export function complaintSummaryError(result: PublicComplaintResult | null) {
  if (!result || result.ok) return null;
  if (result.code === "REJECTED") return COMPLAINT_REFUSED;

  return result.fields.every((field) => field in COMPLAINT_FIELD_ERROR)
    ? null
    : INCOMPLETE_COMPLAINT;
}

export function complaintNumber(number: number) {
  return `№ ${number}`;
}
