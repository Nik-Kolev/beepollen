import type { Metadata } from "next";

import { CheckoutForm } from "@/components/checkout-form";
import { Container } from "@/components/container";
import { listOffices } from "@/lib/delivery-offices";
import { CHECKOUT_CARRIERS } from "@/lib/offices";
import { orderingOpen } from "@/lib/ordering";
import { listPublishedProductsForCart } from "@/lib/products";

export const metadata: Metadata = {
  title: "Поръчка",
  description: "Данни за връзка и преглед на поръчката.",
  alternates: { canonical: "/checkout" },
  robots: { index: false, follow: true },
};

export default async function CheckoutPage() {
  const [products, officeLists] = await Promise.all([
    listPublishedProductsForCart(),
    Promise.all(CHECKOUT_CARRIERS.map((carrier) => listOffices(carrier))),
  ]);
  const offices = officeLists.flat();

  return (
    <Container>
      <div className="py-8 sm:py-12">
        <h1 className="text-2xl font-semibold sm:text-3xl">Поръчка</h1>

        <CheckoutForm
          products={products}
          offices={offices}
          orderingOpen={orderingOpen()}
        />
      </div>
    </Container>
  );
}
