import type { Metadata } from "next";
import Link from "next/link";

import { ComplaintForm } from "@/components/complaint-form";
import { Container } from "@/components/container";
import { TEXT_LINK } from "@/components/link-styles";
import { listComplaintGoods } from "@/lib/complaints";
import { OWNER_PHONE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Рекламация",
  description: "Подайте рекламация за стока, която не отговаря на договора.",
  alternates: { canonical: "/complaint" },
  robots: { index: false, follow: true },
};

export default async function ComplaintPage() {
  const goods = await listComplaintGoods();

  return (
    <Container>
      <div className="mx-auto max-w-2xl py-8 sm:py-12">
        <h1 className="text-2xl font-semibold sm:text-3xl">Рекламация</h1>

        <ComplaintForm
          goods={goods}
          intro={
            <p className="mt-4">
              Ако стоката не отговаря на поръчаното, можете да я рекламирате до
              две години от получаването ѝ. Вписваме всяка рекламация в
              регистъра и ви даваме номер. Можете да я подадете и по телефона,
              на{" "}
              <a href={OWNER_PHONE.href} className={TEXT_LINK}>
                {OWNER_PHONE.display}
              </a>
              . Правата ви при стока, която не отговаря на поръчаното, са
              описани в{" "}
              <Link href="/legal-guarantee" className={TEXT_LINK}>
                гаранцията по закон
              </Link>
              .
            </p>
          }
        />
      </div>
    </Container>
  );
}
