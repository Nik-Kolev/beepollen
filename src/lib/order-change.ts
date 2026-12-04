import { formatPrice } from "@/lib/money";
import { z } from "@/lib/zod";

const orderChangeSchema = z.discriminatedUnion("field", [
  z.object({
    field: z.enum(["name", "email", "phone", "delivery", "item"]),
    from: z.string(),
    to: z.string(),
  }),
  z.object({
    field: z.enum(["deliveryCents", "totalCents"]),
    from: z.number(),
    to: z.number(),
  }),
]);

export type OrderChange = z.infer<typeof orderChangeSchema>;

export const ORDER_CHANGE_LABEL: Record<OrderChange["field"], string> = {
  name: "Име",
  email: "Имейл",
  phone: "Телефон",
  delivery: "Доставка",
  item: "Продукт",
  deliveryCents: "Цена на доставката",
  totalCents: "Общо",
};

export function parseOrderChanges(value: unknown): OrderChange[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((change) => {
    const parsed = orderChangeSchema.safeParse(change);
    return parsed.success ? [parsed.data] : [];
  });
}

function changeText(value: string | number) {
  return typeof value === "number" ? formatPrice(value) : value;
}

export const NO_LINE = "—";

export function lineText(line: { name: string; quantity: number }) {
  return `${line.name} × ${line.quantity}`;
}

function parseLine(text: string) {
  const match = /^(.*) × (\d+)$/.exec(text);
  return match ? { name: match[1], quantity: match[2] } : null;
}

const EDITED: Record<Exclude<OrderChange["field"], "item">, string> = {
  name: "Името е сменено",
  email: "Имейлът е сменен",
  phone: "Телефонът е сменен",
  delivery: "Доставката е сменена",
  deliveryCents: "Цената на доставката е сменена",
  totalCents: "Общата сума е сменена",
};

function itemSentence(from: string, to: string) {
  const was = parseLine(from);
  const now = parseLine(to);

  if (from === NO_LINE && now) {
    return `Добавен продукт: ${now.name}, ${now.quantity} бр.`;
  }
  if (was && to === NO_LINE) {
    return `Махнат продукт: ${was.name}, ${was.quantity} бр.`;
  }
  if (was && now && was.name === now.name) {
    return `${now.name}: количеството е сменено от ${was.quantity} на ${now.quantity} бр.`;
  }
  return `Продуктът е сменен от ${from} на ${to}.`;
}

export function editSentence(change: OrderChange) {
  if (change.field === "item") return itemSentence(change.from, change.to);

  return `${EDITED[change.field]} от ${changeText(change.from)} на ${changeText(change.to)}.`;
}

export function mismatchSentence(change: OrderChange) {
  return `${ORDER_CHANGE_LABEL[change.field]} в поръчката: ${changeText(change.from)}; въведено: ${changeText(change.to)}.`;
}
