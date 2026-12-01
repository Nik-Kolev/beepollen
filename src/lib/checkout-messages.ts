import { isPurchasable } from "@/lib/cart";
import { formatPrice } from "@/lib/money";
import type { PlaceOrderResult } from "@/lib/orders";
import type { CartProduct } from "@/lib/products";

export const FIELD_ERROR: Record<string, string> = {
  name: "Въведете име между 2 и 100 знака.",
  email: "Въведете валиден имейл адрес.",
  phone: "Въведете български телефонен номер, например 0888 123 456.",
  acceptsTerms: "Трябва да приемете общите условия, за да продължите.",
  officeCode: "Изберете офис, до който да получите поръчката.",
};

export const CARRIER_ERROR = "Изберете куриер — Еконт или Спиди.";

export const UNKNOWN_OFFICE =
  "Избраният офис вече не фигурира в списъка на куриера. Изберете друг.";

export const INCOMPLETE_ORDER =
  "Данните на поръчката не са пълни. Презаредете страницата и опитайте отново.";

export const UNAVAILABLE_LINES =
  "Отбелязаните продукти вече не се предлагат. Премахнете ги, за да продължите.";

export const WITHDRAWN_LINES =
  "Премахнете продуктите, които вече не се предлагат, за да продължите.";

export const SOLD_OUT_LINES =
  "Премахнете изчерпаните продукти, за да продължите.";

export const MISSING_PRICE =
  "Продукт в количката все още няма цена, затова поръчката не може да бъде завършена.";

export const REFUSED =
  "Поръчката не може да бъде приета в момента. Опитайте по-късно.";

export const ORDERING_CLOSED = "Поръчките все още не се приемат.";

export function totalChanged(totalCents: number, shownTotalCents: number) {
  return `Цената се промени, докато поръчвахте. Новата обща сума е ${formatPrice(totalCents)} вместо ${formatPrice(shownTotalCents)}. Натиснете бутона отново, за да поръчате на новата цена.`;
}

export function summaryError(
  result: PlaceOrderResult | null,
  stillUnavailable: boolean,
  officeCorrected: boolean,
  totalStillApplies: boolean,
) {
  if (!result || result.ok) return null;
  if (result.code === "REJECTED") return REFUSED;
  if (result.code === "ORDERING_CLOSED") return ORDERING_CLOSED;
  if (result.code === "TOTAL_CHANGED") {
    return totalStillApplies
      ? totalChanged(result.totalCents, result.shownTotalCents)
      : null;
  }
  if (result.code === "UNKNOWN_OFFICE") {
    return officeCorrected ? null : UNKNOWN_OFFICE;
  }
  if (result.code === "UNAVAILABLE_ITEMS") {
    return stillUnavailable ? UNAVAILABLE_LINES : null;
  }

  return result.fields.every((field) => field in FIELD_ERROR)
    ? null
    : INCOMPLETE_ORDER;
}

type CheckoutLine = { product?: Pick<CartProduct, "priceCents" | "stock"> };

export function blockedReason(lines: CheckoutLine[]) {
  if (lines.some((line) => !line.product)) return WITHDRAWN_LINES;
  if (lines.some((line) => !isPurchasable(line))) return SOLD_OUT_LINES;
  if (lines.some((line) => (line.product?.priceCents ?? 0) <= 0)) {
    return MISSING_PRICE;
  }

  return null;
}
