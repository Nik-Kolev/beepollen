import type { ReactNode } from "react";

import { AdminBar } from "@/components/layout/admin-bar";
import { Analytics } from "@/components/layout/analytics";
import { BackToTop } from "@/components/layout/back-to-top";
import { CookieBanner } from "@/components/layout/cookie-banner";
import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { ShowcaseBanner } from "@/components/layout/showcase-banner";

export function ShopFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <div id="top" tabIndex={-1} className="outline-none" />
      <AdminBar />
      <ShowcaseBanner />
      <Header />
      <main className="flex-1">{children}</main>
      <Footer />
      <BackToTop />
      <CookieBanner />
      <Analytics />
    </>
  );
}
