import { cache } from "react";

import prisma from "@/lib/prisma";
import { PUBLISHED } from "@/lib/published";
import {
  activePromotionQuery,
  sofiaToday,
  withPromotion,
} from "@/lib/promotions";

export async function listPublishedProducts() {
  const products = await prisma.product.findMany({
    where: PUBLISHED,
    orderBy: { sortOrder: "asc" },
    select: {
      id: true,
      slug: true,
      name: true,
      summary: true,
      priceCents: true,
      netWeightGrams: true,
      images: {
        orderBy: { sortOrder: "asc" },
        take: 1,
        select: { path: true, alt: true },
      },
      promotions: activePromotionQuery(sofiaToday()),
    },
  });

  return products.map(withPromotion);
}

export type ProductListItem = Awaited<
  ReturnType<typeof listPublishedProducts>
>[number];

export async function listPublishedProductsForCart() {
  const products = await prisma.product.findMany({
    where: PUBLISHED,
    orderBy: { sortOrder: "asc" },
    select: {
      slug: true,
      name: true,
      priceCents: true,
      netWeightGrams: true,
      stock: true,
      images: {
        orderBy: { sortOrder: "asc" },
        take: 1,
        select: { path: true, alt: true },
      },
      promotions: activePromotionQuery(sofiaToday()),
    },
  });

  return products.map(withPromotion);
}

export type CartProduct = Awaited<
  ReturnType<typeof listPublishedProductsForCart>
>[number];

export function listPublishedProductSlugs() {
  return prisma.product.findMany({
    where: PUBLISHED,
    select: { slug: true },
  });
}

export const getPublishedProductBySlug = cache(async (slug: string) => {
  const product = await prisma.product.findUnique({
    where: { slug, ...PUBLISHED },
    select: {
      slug: true,
      name: true,
      summary: true,
      description: true,
      variety: true,
      seoTitle: true,
      seoDescription: true,
      productGroup: true,
      productGroupName: true,
      priceCents: true,
      stock: true,
      netWeightGrams: true,
      composition: true,
      origin: true,
      storage: true,
      bestBefore: true,
      allergenInfo: true,
      images: {
        orderBy: { sortOrder: "asc" },
        select: { id: true, path: true, alt: true },
      },
      promotions: activePromotionQuery(sofiaToday()),
    },
  });

  return product && withPromotion(product);
});

export type ProductDetail = NonNullable<
  Awaited<ReturnType<typeof getPublishedProductBySlug>>
>;

export async function listPublishedVariantSlugs(
  productGroup: string,
  exceptSlug: string,
) {
  const variants = await prisma.product.findMany({
    where: { productGroup, slug: { not: exceptSlug }, ...PUBLISHED },
    orderBy: { sortOrder: "asc" },
    select: { slug: true },
  });

  return variants.map(({ slug }) => slug);
}
