import assert from "node:assert/strict";
import { after, test } from "node:test";

import { LOCAL_DELIVERY_CITY } from "@/lib/delivery";
import { readOfficeSnapshot } from "@/lib/office-snapshot";
import { placeOrder } from "@/lib/orders";
import prisma from "@/lib/prisma";

import { TEST_OFFICE_CODE, validCheckoutInput } from "../support/checkout";
import { SPEEDY_OFFICE_A } from "../support/fixture-offices";

after(async () => {
  await prisma.$disconnect();
});

test("the test fixtures carry the office every other test orders to", async () => {
  const office = await prisma.deliveryOffice.findUnique({
    where: { carrier_code: { carrier: "ECONT", code: TEST_OFFICE_CODE } },
  });

  assert.ok(
    office,
    `Office ${TEST_OFFICE_CODE} is missing: scripts/seed-test-fixtures.ts seeds it from tests/support/fixture-offices.ts`,
  );
});

test("refuses a code that is not in the office table", async () => {
  const result = await placeOrder(
    validCheckoutInput({ officeCode: "no-such-office" }),
    null,
  );

  assert.equal(result.ok, false);
  if (result.ok) return;

  assert.equal(result.code, "UNKNOWN_OFFICE");
});

test("names officeCode when no office was chosen", async () => {
  const result = await placeOrder(validCheckoutInput({ officeCode: "" }), null);

  assert.equal(result.ok, false);
  if (result.ok) return;

  assert.equal(result.code, "VALIDATION_ERROR");
  assert.deepEqual(result.fields, ["officeCode"]);
});

test("snapshots the chosen office onto the order, so the address outlives its row", async () => {
  const office = await prisma.deliveryOffice.create({
    data: {
      carrier: "ECONT",
      code: "test-doomed-office",
      name: "Тестов офис",
      city: "Тестово",
      postCode: "0000",
      street: "ул. Тестова 1",
      hours: "09:00 – 18:00",
      phone: null,
      latitude: null,
      longitude: null,
    },
  });

  let result;
  try {
    result = await placeOrder(
      validCheckoutInput({ officeCode: office.code }),
      null,
    );
  } finally {
    await prisma.deliveryOffice.delete({ where: { id: office.id } });
  }

  assert.equal(result.ok, true);
  if (!result.ok) return;

  const order = await prisma.order.findUniqueOrThrow({
    where: { id: result.order.id },
  });

  assert.equal(order.officeCarrier, "ECONT");
  assert.equal(order.officeCode, "test-doomed-office");
  assert.equal(order.officeName, "Тестов офис");
  assert.equal(order.officeCity, "Тестово");
  assert.equal(order.officeStreet, "ул. Тестова 1");
});

test("names officeCode when an office is sent with no carrier, and officeCarrier when the carrier is unknown", async () => {
  const missing = await placeOrder(
    validCheckoutInput({ officeCarrier: undefined }),
    null,
  );
  const unknown = await placeOrder(
    validCheckoutInput({ officeCarrier: "DHL" }),
    null,
  );

  assert.deepEqual(
    [missing, unknown].map((result) =>
      !result.ok && result.code === "VALIDATION_ERROR" ? result.fields : null,
    ),
    [["officeCode"], ["officeCarrier"]],
  );
});

test("orders to a Speedy office, snapshotting it under its carrier", async () => {
  const speedy = readOfficeSnapshot("SPEEDY").find(
    (office) => office.city !== LOCAL_DELIVERY_CITY,
  );
  assert.ok(speedy);

  const result = await placeOrder(
    validCheckoutInput({ officeCarrier: "SPEEDY", officeCode: speedy.code }),
    null,
  );

  assert.equal(result.ok, true);
  if (!result.ok) return;

  const order = await prisma.order.findUniqueOrThrow({
    where: { id: result.order.id },
  });

  assert.equal(order.deliveryMethod, "OFFICE");
  assert.equal(order.officeCarrier, "SPEEDY");
  assert.equal(order.officeCode, speedy.code);
  assert.equal(order.officeName, speedy.name);
  assert.equal(order.officeCity, speedy.city);
});

test("refuses a Speedy office's code sent under Econt", async () => {
  const result = await placeOrder(
    validCheckoutInput({
      officeCarrier: "ECONT",
      officeCode: SPEEDY_OFFICE_A.code,
    }),
    null,
  );

  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.code, "UNKNOWN_OFFICE");
});

test("refuses Speedy's own office in the hand-delivery town", async () => {
  const popovo = readOfficeSnapshot("SPEEDY").find(
    (office) => office.city === LOCAL_DELIVERY_CITY,
  );
  assert.ok(popovo);

  const result = await placeOrder(
    validCheckoutInput({ officeCarrier: "SPEEDY", officeCode: popovo.code }),
    null,
  );

  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.equal(result.code, "UNKNOWN_OFFICE");
});
