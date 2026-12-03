import type { Metadata } from "next";

export const SITE_URL = "https://beepollen.bg";

export const SHOP_NAME = "Пчелни продукти Д & Н Димитрови";

export const OPEN_GRAPH = {
  type: "website",
  locale: "bg_BG",
  siteName: SHOP_NAME,
  images: [
    {
      url: "/og-image.jpg",
      width: 1200,
      height: 630,
      alt: `${SHOP_NAME}: пчелен прашец в чиния`,
    },
  ],
} satisfies Metadata["openGraph"];

export const LAUNCH_DATE: string | null = "2026-12-03";

export const CONTACT_EMAIL = "beepollenbg@gmail.com";

export const SELLER = {
  name: "Димитър Димитров",
  status: "регистриран земеделски производител",
  address: "гр. Попово, ул. „Сан Стефано“ 10",
  eik: "179940540",
};

export const OWNER_PHONE = {
  display: "0893 868 656",
  href: "tel:+359893868656",
};
