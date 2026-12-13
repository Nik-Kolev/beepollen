import type { ProductDetail } from "@/lib/products";
import {
  CONTACT_EMAIL,
  OWNER_PHONE,
  SELLER,
  SHOP_NAME,
  SITE_URL,
} from "@/lib/site";

const HOME_URL = new URL("/", SITE_URL).href;

const BRAND = { "@type": "Brand", name: SHOP_NAME };

export const SHOP_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      name: SHOP_NAME,
      alternateName: ["beepollen.bg", "Д & Н Димитрови"],
      url: HOME_URL,
    },
    {
      "@type": "OnlineStore",
      name: SHOP_NAME,
      url: HOME_URL,
      logo: new URL("/apple-icon.png", SITE_URL).href,
      description:
        "Био пчелен прашец и мед от собствения ни пчелин край Попово",
      email: CONTACT_EMAIL,
      telephone: OWNER_PHONE.href.replace("tel:", ""),
      address: {
        "@type": "PostalAddress",
        streetAddress: SELLER.street,
        addressLocality: SELLER.city,
        addressCountry: "BG",
      },
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "BG",
        returnPolicyCategory:
          "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: 14,
        returnMethod: "https://schema.org/ReturnByMail",
        returnFees: "https://schema.org/ReturnFeesCustomerResponsibility",
        itemCondition: "https://schema.org/NewCondition",
        merchantReturnLink: new URL("/terms#withdrawal", SITE_URL).href,
      },
    },
  ],
};

export function packSize(grams: number) {
  return grams % 1000 === 0 ? `${grams / 1000} кг` : `${grams} г`;
}

function productUrl(slug: string) {
  return new URL(`/products/${slug}`, SITE_URL).href;
}

export function productJsonLd(
  product: ProductDetail,
  otherVariantSlugs: string[],
) {
  const url = productUrl(product.slug);
  const item = {
    "@type": "Product",
    sku: product.slug,
    name: product.name,
    description: product.summary,
    url,
    image: product.images.map((image) => new URL(image.path, SITE_URL).href),
    ...(product.netWeightGrams !== null && {
      size: packSize(product.netWeightGrams),
      weight: {
        "@type": "QuantitativeValue",
        value: product.netWeightGrams,
        unitCode: "GRM",
      },
    }),
    offers: {
      "@type": "Offer",
      url,
      price: (product.priceCents / 100).toFixed(2),
      priceCurrency: "EUR",
      ...(product.promotionEndsOn && {
        priceValidUntil: product.promotionEndsOn,
      }),
      availability:
        product.stock === "NONE"
          ? "https://schema.org/OutOfStock"
          : "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
    },
  };

  if (
    product.productGroup === null ||
    product.productGroupName === null ||
    otherVariantSlugs.length === 0
  ) {
    return { "@context": "https://schema.org", ...item, brand: BRAND };
  }

  return {
    "@context": "https://schema.org",
    "@type": "ProductGroup",
    name: product.productGroupName,
    description: product.summary,
    brand: BRAND,
    productGroupID: product.productGroup,
    variesBy: "https://schema.org/size",
    hasVariant: [
      item,
      ...otherVariantSlugs.map((slug) => ({ url: productUrl(slug) })),
    ],
  };
}
