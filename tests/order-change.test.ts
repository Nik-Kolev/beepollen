import assert from "node:assert/strict";
import { test } from "node:test";

import { formatPrice } from "@/lib/money";
import {
  editSentence,
  lineText,
  mismatchSentence,
  NO_LINE,
} from "@/lib/order-change";

const HALF_KILO = lineText({ name: "Пчелен прашец 500 г", quantity: 2 });

test("an edit reads as one sentence naming the field, the old value and the new one", () => {
  assert.equal(
    editSentence({
      field: "phone",
      from: "+359888123456",
      to: "+359899111222",
    }),
    "Телефонът е сменен от +359888123456 на +359899111222.",
  );
  assert.equal(
    editSentence({ field: "totalCents", from: 4656, to: 11574 }),
    `Общата сума е сменена от ${formatPrice(4656)} на ${formatPrice(11574)}.`,
  );
});

test("a product line reads as added, removed, or its quantity changed", () => {
  assert.equal(
    editSentence({ field: "item", from: NO_LINE, to: HALF_KILO }),
    "Добавен продукт: Пчелен прашец 500 г, 2 бр.",
  );
  assert.equal(
    editSentence({ field: "item", from: HALF_KILO, to: NO_LINE }),
    "Махнат продукт: Пчелен прашец 500 г, 2 бр.",
  );
  assert.equal(
    editSentence({
      field: "item",
      from: lineText({ name: "Пчелен прашец 500 г", quantity: 1 }),
      to: HALF_KILO,
    }),
    "Пчелен прашец 500 г: количеството е сменено от 1 на 2 бр.",
  );
});

test("a line whose product changed names both lines", () => {
  assert.equal(
    editSentence({
      field: "item",
      from: HALF_KILO,
      to: lineText({ name: "Пчелен прашец 1 кг", quantity: 1 }),
    }),
    "Продуктът е сменен от Пчелен прашец 500 г × 2 на Пчелен прашец 1 кг × 1.",
  );
});

test("a line that is not in the recorded shape still reads as a change", () => {
  assert.equal(
    editSentence({ field: "item", from: "стар запис", to: HALF_KILO }),
    "Продуктът е сменен от стар запис на Пчелен прашец 500 г × 2.",
  );
});

test("an unmatched withdrawal names what the order holds and what was typed", () => {
  assert.equal(
    mismatchSentence({
      field: "email",
      from: "buyer@example.com",
      to: "someone@example.com",
    }),
    "Имейл в поръчката: buyer@example.com; въведено: someone@example.com.",
  );
});
