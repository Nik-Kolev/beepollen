import { z } from "zod";

import { Prisma } from "@/generated/prisma/client";
import { collapseDuplicates, MAX_LINE_QUANTITY, MAX_LINES } from "@/lib/cart";
import { CONSENT_WORDING } from "@/lib/consent";
import {
  DeliveryMethod,
  deliveryPrice,
  LOCAL_DELIVERY_CITY,
} from "@/lib/delivery";
import { findOffice } from "@/lib/delivery-offices";
import { CHECKOUT_CARRIERS } from "@/lib/offices";
import { orderingOpen } from "@/lib/ordering";
import prisma from "@/lib/prisma";
import {
  activePromotionQuery,
  sofiaToday,
  withPromotion,
} from "@/lib/promotions";
import {
  rateLimitSubject,
  returnTokens,
  takeToken,
  takeTokens,
} from "@/lib/rate-limit";

export const ORDER_RATE_LIMIT = { limit: 10, windowMs: 5 * 60 * 1000 };

export const ORDER_CAPS = {
  overall: { limit: 30, windowMs: 60 * 60 * 1000 },
  perContact: { limit: 3, windowMs: 24 * 60 * 60 * 1000 },
};

const GMAIL_DOMAINS = new Set(["gmail.com", "googlemail.com"]);

export function inboxOf(email: string) {
  const at = email.lastIndexOf("@");
  const domain = email.slice(at + 1);
  const local = email.slice(0, at).split("+")[0];

  return GMAIL_DOMAINS.has(domain)
    ? `${local.replaceAll(".", "")}@gmail.com`
    : `${local}@${domain}`;
}

const BULGARIAN_PHONE = /^(?:(?:\+|00)3590?|0)([1-9]\d{7,8})$/;

export const contactNameSchema = z.string().trim().min(2).max(100);

export const contactEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().max(200));

export const contactPhoneSchema = z
  .string()
  .max(30)
  .transform((value) => value.replace(/[\s().-]/g, ""))
  .pipe(z.string().regex(BULGARIAN_PHONE))
  .transform((value) => value.replace(BULGARIAN_PHONE, "+359$1"));

export function invalidFields(issues: z.core.$ZodIssue[]) {
  return [
    ...new Set(
      issues.map((issue) =>
        issue.path.length > 0 ? String(issue.path[0]) : "_root",
      ),
    ),
  ];
}

export const checkoutInputSchema = z
  .object({
    name: contactNameSchema,
    email: contactEmailSchema,
    phone: contactPhoneSchema,
    items: z
      .array(
        z.object({
          slug: z.string().min(1).max(200),
          quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY),
        }),
      )
      .min(1)
      .max(MAX_LINES),
    deliveryMethod: z.enum(DeliveryMethod),
    officeCarrier: z.enum(CHECKOUT_CARRIERS).optional(),
    officeCode: z.string().trim().max(50),
    acceptsTerms: z.literal(true),
    acceptsOffers: z.boolean(),
    idempotencyKey: z.uuid(),
    shownTotalCents: z.number().int().min(0).optional(),
    extra_info: z.string().optional(),
  })
  .superRefine((input, ctx) => {
    if (
      input.deliveryMethod === "OFFICE" &&
      (input.officeCode === "" || input.officeCarrier === undefined)
    ) {
      ctx.addIssue({ code: "custom", path: ["officeCode"], message: "" });
    }
  });

export type CheckoutInput = z.infer<typeof checkoutInputSchema>;

export type PlacedOrder = {
  id: number;
  reference: string;
  itemsCents: number;
  deliveryCents: number;
  totalCents: number;
};

export type PlaceOrderResult =
  | { ok: true; order: PlacedOrder; repeated: boolean }
  | { ok: false; code: "VALIDATION_ERROR"; fields: string[] }
  | { ok: false; code: "UNAVAILABLE_ITEMS"; slugs: string[] }
  | { ok: false; code: "UNKNOWN_OFFICE" }
  | {
      ok: false;
      code: "TOTAL_CHANGED";
      totalCents: number;
      shownTotalCents: number;
    }
  | { ok: false; code: "REJECTED" }
  | { ok: false; code: "ORDERING_CLOSED" };

const REFERENCE_ATTEMPTS = 5;

const sofiaDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Sofia",
  day: "2-digit",
  month: "2-digit",
  year: "2-digit",
});

export function orderReferencePrefix(now: Date) {
  return `BP${sofiaDate.format(now).replace(/\D/g, "")}`;
}

export function nextOrderReference(prefix: string, last: string | null) {
  const previous = last ? Number(last.slice(prefix.length)) : 0;
  const sequence =
    Number.isInteger(previous) && previous > 0 ? previous + 1 : 1;

  return `${prefix}${sequence}`;
}

function findByIdempotencyKey(idempotencyKey: string) {
  return prisma.order.findUnique({
    where: { idempotencyKey },
    select: {
      id: true,
      reference: true,
      itemsCents: true,
      deliveryCents: true,
      totalCents: true,
    },
  });
}

function conflictingFields(error: unknown): string[] {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return [];
  if (error.code !== "P2002") return [];

  const meta = error.meta as
    | {
        target?: string | string[];
        driverAdapterError?: { cause?: { constraint?: { fields?: string[] } } };
      }
    | undefined;

  const fields = meta?.driverAdapterError?.cause?.constraint?.fields;

  if (fields) return fields;
  if (Array.isArray(meta?.target)) return meta.target;

  return meta?.target ? [meta.target] : [];
}

export async function placeOrder(
  raw: unknown,
  ipAddress: string | null,
): Promise<PlaceOrderResult> {
  if (!orderingOpen()) return { ok: false, code: "ORDERING_CLOSED" };

  const parsed = checkoutInputSchema.safeParse(raw);

  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      fields: invalidFields(parsed.error.issues),
    };
  }

  const input = parsed.data;

  if (input.extra_info) return { ok: false, code: "REJECTED" };

  if (
    ipAddress &&
    !takeToken(`order:${rateLimitSubject(ipAddress)}`, ORDER_RATE_LIMIT)
  ) {
    return { ok: false, code: "REJECTED" };
  }

  const existing = await findByIdempotencyKey(input.idempotencyKey);

  if (existing) {
    return { ok: true, order: existing, repeated: true };
  }

  const items = collapseDuplicates(input.items);

  const products = (
    await prisma.product.findMany({
      where: {
        slug: { in: items.map((item) => item.slug) },
        isPublished: true,
        stock: { not: "NONE" },
        priceCents: { gt: 0 },
      },
      select: {
        id: true,
        slug: true,
        name: true,
        priceCents: true,
        promotions: activePromotionQuery(sofiaToday()),
      },
    })
  ).map(withPromotion);

  const sellable = new Map(products.map((product) => [product.slug, product]));
  const lines: {
    productId: number;
    slug: string;
    name: string;
    unitPriceCents: number;
    quantity: number;
  }[] = [];
  const unavailable: string[] = [];

  for (const item of items) {
    const product = sellable.get(item.slug);

    if (!product) {
      unavailable.push(item.slug);
      continue;
    }

    lines.push({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      unitPriceCents: product.priceCents,
      quantity: item.quantity,
    });
  }

  if (unavailable.length > 0) {
    return { ok: false, code: "UNAVAILABLE_ITEMS", slugs: unavailable };
  }

  const office =
    input.deliveryMethod === "OFFICE" && input.officeCarrier
      ? await findOffice(input.officeCarrier, input.officeCode)
      : null;

  if (
    input.deliveryMethod === "OFFICE" &&
    (!office || office.city === LOCAL_DELIVERY_CITY)
  ) {
    return { ok: false, code: "UNKNOWN_OFFICE" };
  }

  const itemsCents = lines.reduce(
    (total, line) => total + line.unitPriceCents * line.quantity,
    0,
  );
  const deliveryCents = deliveryPrice(input.deliveryMethod);
  const totalCents = itemsCents + deliveryCents;

  if (
    input.shownTotalCents !== undefined &&
    input.shownTotalCents !== totalCents
  ) {
    return {
      ok: false,
      code: "TOTAL_CHANGED",
      totalCents,
      shownTotalCents: input.shownTotalCents,
    };
  }

  const caps = ipAddress
    ? [
        { key: "orders", options: ORDER_CAPS.overall },
        {
          key: `orders-email:${inboxOf(input.email)}`,
          options: ORDER_CAPS.perContact,
        },
        { key: `orders-phone:${input.phone}`, options: ORDER_CAPS.perContact },
      ]
    : [];
  const takenAt = Date.now();
  if (caps.length > 0 && !takeTokens(caps, takenAt)) {
    return { ok: false, code: "REJECTED" };
  }

  let placed = false;
  try {
    const consents: {
      kind: "TERMS" | "OFFERS";
      wording: string;
      ipAddress: string | null;
    }[] = [
      { kind: "TERMS", wording: CONSENT_WORDING.TERMS, ipAddress },
      ...(input.acceptsOffers
        ? [
            {
              kind: "OFFERS" as const,
              wording: CONSENT_WORDING.OFFERS,
              ipAddress,
            },
          ]
        : []),
    ];

    const prefix = orderReferencePrefix(new Date());

    for (let attempt = 1; attempt <= REFERENCE_ATTEMPTS; attempt += 1) {
      try {
        const order = await prisma.$transaction(async (tx) => {
          const customer = await tx.customer.upsert({
            where: { email: input.email },
            update: { name: input.name, phone: input.phone },
            create: {
              name: input.name,
              email: input.email,
              phone: input.phone,
            },
            select: { id: true },
          });

          const last = await tx.order.findFirst({
            where: { reference: { startsWith: prefix } },
            orderBy: { id: "desc" },
            select: { reference: true },
          });

          return tx.order.create({
            data: {
              customerId: customer.id,
              contactName: input.name,
              contactPhone: input.phone,
              deliveryMethod: input.deliveryMethod,
              officeCarrier: office?.carrier ?? null,
              officeCode: office?.code ?? null,
              officeName: office?.name ?? null,
              officeCity: office?.city ?? null,
              officeStreet: office?.street ?? null,
              reference: nextOrderReference(prefix, last?.reference ?? null),
              itemsCents,
              deliveryCents,
              totalCents,
              idempotencyKey: input.idempotencyKey,
              items: { create: lines },
              consents: { create: consents },
              events: { create: { kind: "PLACED" } },
            },
            select: {
              id: true,
              reference: true,
              itemsCents: true,
              deliveryCents: true,
              totalCents: true,
            },
          });
        });

        placed = true;
        return { ok: true, order, repeated: false };
      } catch (error) {
        const conflicts = conflictingFields(error);

        if (conflicts.includes("idempotencyKey")) {
          const winner = await findByIdempotencyKey(input.idempotencyKey);

          if (!winner) throw error;

          return { ok: true, order: winner, repeated: true };
        }

        if (!conflicts.includes("reference")) throw error;
      }
    }

    return { ok: false, code: "REJECTED" };
  } finally {
    if (!placed) returnTokens(caps, takenAt);
  }
}
