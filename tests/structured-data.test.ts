import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";

import prisma from "@/lib/prisma";
import {
  getPublishedProductBySlug,
  listPublishedVariantSlugs,
} from "@/lib/products";
import { SHOP_NAME, SITE_URL } from "@/lib/site";
import { packSize, productJsonLd } from "@/lib/structured-data";

after(async () => {
  await prisma.$disconnect();
});

async function smallPack() {
  const product = await getPublishedProductBySlug("pchelen-prashets-500g");
  assert.ok(product);
  return product;
}

function expectedVariant(summary: string) {
  const url = `${SITE_URL}/products/pchelen-prashets-500g`;

  return {
    "@type": "Product",
    sku: "pchelen-prashets-500g",
    name: "Пчелен прашец 500 г",
    description: summary,
    url,
    image: [
      `${SITE_URL}/products/pollen-500g-bag.jpg`,
      `${SITE_URL}/products/pollen-plate.jpg`,
    ],
    size: "500 г",
    weight: { "@type": "QuantitativeValue", value: 500, unitCode: "GRM" },
    offers: {
      "@type": "Offer",
      url,
      price: "24.50",
      priceCurrency: "EUR",
      availability: "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
    },
  };
}

const BRAND = { "@type": "Brand", name: SHOP_NAME };

test("a pack is sized in grams below a whole kilogram and in kilograms from one", () => {
  assert.equal(packSize(500), "500 г");
  assert.equal(packSize(1000), "1 кг");
  assert.equal(packSize(1500), "1500 г");
  assert.equal(packSize(2000), "2 кг");
});

test("the seeded packs name each other as the other sizes of their group", async () => {
  assert.deepEqual(
    await listPublishedVariantSlugs("Пчелен прашец", "pchelen-prashets-500g"),
    ["pchelen-prashets-1kg"],
  );
  assert.deepEqual(
    await listPublishedVariantSlugs("Пчелен прашец", "pchelen-prashets-1kg"),
    ["pchelen-prashets-500g"],
  );
});

test("a product on sale in another group, or in none, is never named as a size of this one", async () => {
  const outsiders = await Promise.all(
    [null, "Друга група"].map((productGroup) =>
      prisma.product.create({
        data: {
          slug: `outside-group-${randomUUID()}`,
          name: "Продукт извън групата",
          summary: "test",
          description: "test",
          priceCents: 1000,
          isPublished: true,
          productGroup,
        },
      }),
    ),
  );

  try {
    assert.deepEqual(
      await listPublishedVariantSlugs("Пчелен прашец", "pchelen-prashets-500g"),
      ["pchelen-prashets-1kg"],
    );
  } finally {
    await prisma.product.deleteMany({
      where: { id: { in: outsiders.map(({ id }) => id) } },
    });
  }
});

test("a pack with other sizes on sale is a product group: itself in full, the others by address", async () => {
  const product = await smallPack();

  assert.deepEqual(productJsonLd(product, ["pchelen-prashets-1kg"]), {
    "@context": "https://schema.org",
    "@type": "ProductGroup",
    name: "Пчелен прашец",
    description: product.summary,
    brand: BRAND,
    productGroupID: "Пчелен прашец",
    variesBy: "https://schema.org/size",
    hasVariant: [
      expectedVariant(product.summary),
      { url: `${SITE_URL}/products/pchelen-prashets-1kg` },
    ],
  });
});

test("a pack with no other size on sale, or with no group, is a plain product", async () => {
  const product = await smallPack();
  const plain = {
    "@context": "https://schema.org",
    ...expectedVariant(product.summary),
    brand: BRAND,
  };

  assert.deepEqual(productJsonLd(product, []), plain);
  assert.deepEqual(
    productJsonLd({ ...product, productGroup: null }, ["pchelen-prashets-1kg"]),
    plain,
  );
});

test("a sold-out pack is offered out of stock, at a price valid until its promotion's last day", async () => {
  const product = await smallPack();
  const variant = expectedVariant(product.summary);

  assert.deepEqual(
    productJsonLd(
      { ...product, stock: "NONE", promotionEndsOn: "2026-12-31" },
      [],
    ),
    {
      "@context": "https://schema.org",
      ...variant,
      offers: {
        ...variant.offers,
        priceValidUntil: "2026-12-31",
        availability: "https://schema.org/OutOfStock",
      },
      brand: BRAND,
    },
  );
});
