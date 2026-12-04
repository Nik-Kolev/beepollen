import { DeliveryMethod } from "@/generated/prisma/enums";
import { formatPrice } from "@/lib/money";

export { DeliveryMethod };

export const LOCAL_DELIVERY_CITY = "Попово";

export const DELIVERY_PERIOD =
  "Срокът за доставка е до 2 работни дни от поръчката.";

export const DISPATCH_NOTE = `${DELIVERY_PERIOD} Ако има промяна, ще се свържем с вас.`;

export const COURIER_DELIVERY =
  "по тарифата на куриера, плаща се при получаване";

export const DELIVERY_SENTENCE: Record<DeliveryMethod, string> = {
  OFFICE: "Доставката е по тарифата на куриера и се плаща при получаване.",
  LOCAL: `Доставката в гр. ${LOCAL_DELIVERY_CITY} е безплатна.`,
};

export function deliveryText(
  method: DeliveryMethod,
  deliveryCents: number,
): string {
  if (deliveryCents > 0) return formatPrice(deliveryCents);

  return method === DeliveryMethod.LOCAL ? "Безплатна" : COURIER_DELIVERY;
}

export function inPlace(name: string) {
  return /^[вф]/i.test(name) ? `във ${name}` : `в ${name}`;
}
