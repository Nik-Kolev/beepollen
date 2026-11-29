import type { Metadata } from "next";

import { FONT_VARIABLES } from "@/app/fonts";
import { OPEN_GRAPH, SHOP_NAME, SITE_URL } from "@/lib/site";

import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SHOP_NAME,
    template: `%s | ${SHOP_NAME}`,
  },
  description: "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
  openGraph: OPEN_GRAPH,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="bg"
      className={`${FONT_VARIABLES} h-full scroll-pt-24 scroll-pb-20 antialiased sm:scroll-pt-20`}
    >
      <body className="bg-ground text-ink flex min-h-full flex-col font-sans lining-nums">
        {children}
      </body>
    </html>
  );
}
