import { officeRow } from "@/lib/office-snapshot";
import prisma from "@/lib/prisma";

import {
  FIXTURE_OFFICES,
  SPEEDY_FIXTURE_OFFICES,
} from "../tests/support/fixture-offices";

const draft = {
  name: "Lorem ipsum",
  summary: "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
  description: "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
  variety: null,
  priceCents: 0,
  sortOrder: 2,
  isPublished: false,
  netWeightGrams: null,
  composition: null,
  origin: null,
  storage: null,
  bestBefore: null,
  allergenInfo: null,
};

const TEST_PRICES = {
  "pchelen-prashets-500g": 2450,
  "pchelen-prashets-1kg": 4590,
};

async function main() {
  await prisma.$transaction(
    Object.entries(TEST_PRICES).map(([slug, priceCents]) =>
      prisma.product.update({ where: { slug }, data: { priceCents } }),
    ),
  );
  console.log("Priced the seeded products for the tests.");

  await prisma.product.upsert({
    where: { slug: "lorem-ipsum" },
    update: draft,
    create: { slug: "lorem-ipsum", ...draft },
  });
  console.log("Seeded the lorem-ipsum test draft.");

  const fixtures = [
    ...FIXTURE_OFFICES.map((office) => ({ carrier: "ECONT" as const, office })),
    ...SPEEDY_FIXTURE_OFFICES.map((office) => ({
      carrier: "SPEEDY" as const,
      office,
    })),
  ];

  await prisma.$transaction(
    fixtures.map(({ carrier, office }) => {
      const row = officeRow(office);

      return prisma.deliveryOffice.upsert({
        where: { carrier_code: { carrier, code: office.code } },
        update: row,
        create: { carrier, ...row },
      });
    }),
  );
  console.log(`Seeded ${fixtures.length} test offices.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
