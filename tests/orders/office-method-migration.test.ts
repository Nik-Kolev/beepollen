import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, test } from "node:test";

import { placeOrder } from "@/lib/orders";
import prisma from "@/lib/prisma";

import { distinctBuyer, validCheckoutInput } from "../support/checkout";

after(async () => {
  await prisma.$disconnect();
});

const MIGRATION = readFileSync(
  "prisma/migrations/20261201000000_rename_office_delivery_method/migration.sql",
  "utf8",
);

async function storedMethod(id: number) {
  const [row] = await prisma.$queryRaw<{ deliveryMethod: string }[]>`
    SELECT "deliveryMethod" FROM "Order" WHERE "id" = ${id}`;
  return row.deliveryMethod;
}

test("the migration turns an order stored as ECONT_OFFICE into OFFICE and leaves LOCAL alone", async () => {
  const office = await placeOrder(validCheckoutInput(distinctBuyer()), null);
  const local = await placeOrder(
    validCheckoutInput({
      ...distinctBuyer(),
      deliveryMethod: "LOCAL",
      officeCode: "",
    }),
    null,
  );
  assert.ok(office.ok && local.ok);

  await prisma.$executeRaw`
    UPDATE "Order" SET "deliveryMethod" = 'ECONT_OFFICE' WHERE "id" = ${office.order.id}`;
  assert.equal(await storedMethod(office.order.id), "ECONT_OFFICE");

  await prisma.$executeRawUnsafe(MIGRATION);

  assert.equal(await storedMethod(office.order.id), "OFFICE");
  assert.equal(await storedMethod(local.order.id), "LOCAL");
});
