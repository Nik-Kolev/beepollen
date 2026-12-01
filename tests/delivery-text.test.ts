import assert from "node:assert/strict";
import { test } from "node:test";

import { COURIER_DELIVERY, deliveryText } from "@/lib/delivery";
import { formatPrice } from "@/lib/money";

test("an office order with no stored price is paid to the courier", () => {
  assert.equal(deliveryText("OFFICE", 0), COURIER_DELIVERY);
});

test("a Попово order is free", () => {
  assert.equal(deliveryText("LOCAL", 0), "Безплатна");
});

test("an older order keeps showing the price it was placed with", () => {
  assert.equal(deliveryText("OFFICE", 590), formatPrice(590));
});
