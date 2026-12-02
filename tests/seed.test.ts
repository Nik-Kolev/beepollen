import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { after, test } from "node:test";

import { readOfficeSnapshot } from "@/lib/office-snapshot";
import prisma from "@/lib/prisma";

import { SPEEDY_FIXTURE_OFFICES } from "./support/fixture-offices";

after(async () => {
  await prisma.$disconnect();
});

function runScript(path: string) {
  execFileSync(process.execPath, ["--import", "tsx", path], {
    env: process.env,
    stdio: "ignore",
  });
}

test("re-seeding keeps the price and stock set in the admin, and restores the seeded content", async () => {
  const slug = "pchelen-prashets-500g";
  const seeded = await prisma.product.findUniqueOrThrow({ where: { slug } });

  await prisma.product.update({
    where: { slug },
    data: { priceCents: 3120, stock: "LOW", name: "Сменено име" },
  });

  try {
    runScript("prisma/seed.ts");

    const reseeded = await prisma.product.findUniqueOrThrow({
      where: { slug },
    });
    assert.equal(reseeded.priceCents, 3120);
    assert.equal(reseeded.stock, "LOW");
    assert.equal(reseeded.name, seeded.name);
  } finally {
    await prisma.product.update({
      where: { slug },
      data: {
        priceCents: seeded.priceCents,
        stock: seeded.stock,
        name: seeded.name,
      },
    });
    runScript("scripts/seed-test-fixtures.ts");
  }
});

test("each carrier's seed leaves the other carrier's offices alone", async () => {
  for (const carrier of ["ECONT", "SPEEDY"] as const) {
    const rows = await prisma.deliveryOffice.findMany({
      where: { carrier },
      select: { code: true },
    });
    const stored = new Set(rows.map((row) => row.code));

    for (const office of readOfficeSnapshot(carrier)) {
      assert.ok(stored.has(office.code), `${carrier} ${office.code} missing`);
    }
  }

  const speedyRows = await prisma.deliveryOffice.count({
    where: { carrier: "SPEEDY" },
  });
  assert.equal(
    speedyRows,
    readOfficeSnapshot("SPEEDY").length + SPEEDY_FIXTURE_OFFICES.length,
  );
});
