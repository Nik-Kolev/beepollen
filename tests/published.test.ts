import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { listComplaintGoods } from "@/lib/complaints";
import prisma from "@/lib/prisma";
import {
  getPublishedProductBySlug,
  listPublishedProducts,
  listPublishedProductsForCart,
  listPublishedProductSlugs,
  listPublishedVariantSlugs,
} from "@/lib/products";

const SLUG = "pchelen-prashets-1kg";

let priceCents = 0;

before(async () => {
  const product = await prisma.product.findUniqueOrThrow({
    where: { slug: SLUG },
    select: { priceCents: true, isPublished: true },
  });
  assert.equal(product.isPublished, true);
  assert.ok(product.priceCents > 0);
  priceCents = product.priceCents;
  await prisma.product.update({
    where: { slug: SLUG },
    data: { priceCents: 0 },
  });
});

after(async () => {
  await prisma.product.update({ where: { slug: SLUG }, data: { priceCents } });
  await prisma.$disconnect();
});

test("a published product priced at zero is left out of every shop listing", async () => {
  const slugs = (items: { slug: string }[]) => items.map((item) => item.slug);

  assert.ok(!slugs(await listPublishedProducts()).includes(SLUG));
  assert.ok(!slugs(await listPublishedProductsForCart()).includes(SLUG));
  assert.ok(!slugs(await listPublishedProductSlugs()).includes(SLUG));
  assert.ok(!slugs(await listComplaintGoods()).includes(SLUG));
  assert.ok(slugs(await listPublishedProducts()).length > 0);
});

test("a published product priced at zero has no product page", async () => {
  assert.equal(await getPublishedProductBySlug(SLUG), null);
});

test("a published product priced at zero is no longer named as another size of its group", async () => {
  assert.deepEqual(
    await listPublishedVariantSlugs(
      "pchelen-prashets",
      "pchelen-prashets-500g",
    ),
    [],
  );
});
