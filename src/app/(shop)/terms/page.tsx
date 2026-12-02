import type { Metadata } from "next";
import Link from "next/link";

import { Container } from "@/components/container";
import { BackToTopLink } from "@/components/layout/back-to-top";
import { Section } from "@/components/legal-section";
import { TEXT_LINK } from "@/components/link-styles";
import { Todo } from "@/components/todo";
import { DELIVERY_PERIOD } from "@/lib/delivery";
import { LEGAL_GUARANTEE_PATH } from "@/lib/legal-guarantee";
import { CONTACT_EMAIL, OWNER_PHONE, SELLER } from "@/lib/site";
import {
  CONFORMITY,
  DISPUTE_APPLICATION,
  DISPUTE_BODIES,
  REFUND_TERMS,
  RETURN_TERMS,
  SEALED_PACKAGES,
  WITHDRAWAL_BY_FORM,
  WITHDRAWAL_BY_STATEMENT,
  WITHDRAWAL_DEADLINE,
  WITHDRAWAL_FORM,
  WITHDRAWAL_RIGHT,
} from "@/lib/withdrawal-terms";

export const metadata: Metadata = {
  title: "Общи условия",
  description:
    "Условията за поръчка, доставка, плащане, отказ и рекламации в магазина.",
  alternates: { canonical: "/terms" },
};

const SELLER_ROWS = [
  ["Продавач", `${SELLER.name}, ${SELLER.status}`],
  ["Адрес", `${SELLER.address} (по регистрация и за кореспонденция)`],
  ["Телефон", OWNER_PHONE.display],
  ["Имейл", CONTACT_EMAIL],
  ["Регистрация", `ЕИК ${SELLER.eik}`],
  ["ДДС", "Не е регистриран по ЗДДС"],
];

const ORDER_STEPS = [
  "Добавяте продукти в количката.",
  "От количката преминавате към поръчката и попълвате име, телефон, имейл и начин на доставка.",
  "Отбелязвате, че сте прочели и приемате тези общи условия.",
  "Натискате „Поръчай с плащане при доставка“. С това договорът е сключен.",
  "Получавате номер на поръчката на екрана и потвърждение по имейл.",
];

export default function TermsPage() {
  return (
    <Container>
      <article className="mx-auto flex max-w-2xl flex-col gap-8 py-8 sm:py-12">
        <header className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold sm:text-3xl">Общи условия</h1>
          <p className="text-ink-soft text-sm">
            Последна промяна: <Todo>TODO: дата на публикуване</Todo>
          </p>
        </header>

        <Section id="seller" title="Продавач">
          <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-[auto_1fr]">
            {SELLER_ROWS.map(([term, value]) => (
              <div key={term} className="contents">
                <dt className="text-ink-soft">{term}</dt>
                <dd className="mb-2 sm:mb-0">{value}</dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section id="scope" title="Предмет">
          <p>
            Тези условия уреждат покупките на пчелни продукти през този сайт от
            потребители в България. Прилагат се условията, публикувани в момента
            на поръчката.
          </p>
        </Section>

        <Section id="prices" title="Продукти и цени">
          <p>
            Цените са крайни. Продавачът не е регистриран по ЗДДС. Цените не
            включват доставката до офис, която се заплаща на куриера (вижте
            „Доставка“). Доставката на ръка в Попово е безплатна.
          </p>
        </Section>

        <Section id="order" title="Как се прави поръчка">
          <ol role="list" className="flex list-decimal flex-col gap-2 pl-5">
            {ORDER_STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p>
            Преди да натиснете бутона, можете да поправите всяко поле и да
            промените количката. Договорът се сключва на български език. Пазим
            поръчката в системата си и можете да поискате копие от нея.
          </p>
        </Section>

        <Section id="delivery" title="Доставка">
          <p>
            Доставяме до избран от вас офис на Еконт или Спиди в цялата страна.
            Доставката до офис се заплаща на куриера при получаване, по неговата
            тарифа. За град Попово доставяме на ръка, като се уговаряме по
            телефона. {DELIVERY_PERIOD} Рискът от погиване на стоката преминава
            върху вас, когато я получите.
          </p>
        </Section>

        <Section id="payment" title="Плащане">
          <p>
            Плащате с наложен платеж при получаване в офиса на куриера или в
            брой при доставка на ръка в Попово.
          </p>
        </Section>

        <Section id="withdrawal" title="Право на отказ">
          <p>{WITHDRAWAL_RIGHT}</p>
          <p>{SEALED_PACKAGES}</p>
          <p>Отказът се заявява по един от тези начини:</p>
          <ul role="list" className="flex list-disc flex-col gap-2 pl-5">
            <li>
              с функцията{" "}
              <Link href="/withdraw" className={TEXT_LINK}>
                „Откажете се от договора тук“
              </Link>{" "}
              в долната част на всяка страница — получавате потвърждение по
              имейл;
            </li>
            <li>{WITHDRAWAL_BY_FORM};</li>
            <li>{WITHDRAWAL_BY_STATEMENT}.</li>
          </ul>
          <p>
            {WITHDRAWAL_DEADLINE} След като го получим, ще ви се обадим, за да
            уговорим връщането. {RETURN_TERMS}
          </p>
          <p>{REFUND_TERMS}</p>
        </Section>

        <Section id="complaints" title="Рекламации">
          <p>
            {CONFORMITY} Ако получите повреден пакет или продукт, който не
            отговаря на описанието, подайте рекламация до две години от
            получаването —{" "}
            <Link href="/complaint" className={TEXT_LINK}>
              през формата за рекламация
            </Link>
            , на {OWNER_PHONE.display} или на{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className={TEXT_LINK}>
              {CONTACT_EMAIL}
            </a>
            . При рекламация разходите по изпращането на стоката са за наша
            сметка.
          </p>
          <p>
            Посочете стоката, какво не е наред, как искате да бъде решена
            рекламацията — със замяна, намаляване на цената или връщане на
            парите — и адрес за връзка, и приложете документа за плащане, ако го
            имате. Вписваме всяка рекламация в регистъра и ви даваме документ с
            номера, датата и стоката. Замяната става до един месец от
            рекламацията. Ако я уважим, получавате акт за това.
          </p>
          <p>
            Официалното известие на Европейския съюз е на страницата{" "}
            <Link href={LEGAL_GUARANTEE_PATH} className={TEXT_LINK}>
              „Законова гаранция“
            </Link>
            .
          </p>
        </Section>

        <Section id="disputes" title="Решаване на спорове">
          <p>
            {DISPUTE_BODIES} {DISPUTE_APPLICATION.lead}{" "}
            <a href={DISPUTE_APPLICATION.href} className={TEXT_LINK}>
              {DISPUTE_APPLICATION.label}
            </a>
            .
          </p>
        </Section>

        <Section id="data" title="Лични данни">
          <p>
            Как обработваме данните ви пише в{" "}
            <Link href="/privacy" className={TEXT_LINK}>
              политиката за поверителност
            </Link>
            , а за бисквитките — в{" "}
            <Link href="/cookies" className={TEXT_LINK}>
              политиката за бисквитките
            </Link>
            .
          </p>
        </Section>

        <Section id="law" title="Приложимо право">
          <p>
            За неуредените в тези условия въпроси се прилага българското
            законодателство.
          </p>
        </Section>

        <Section id="form" title={WITHDRAWAL_FORM.title}>
          <p className="text-ink-soft text-sm">{WITHDRAWAL_FORM.intro}</p>
          <div className="border-line bg-surface flex flex-col gap-2 rounded-xl border p-4 text-sm">
            {WITHDRAWAL_FORM.lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
            <p className="text-ink-soft">{WITHDRAWAL_FORM.note}</p>
          </div>
        </Section>
        <BackToTopLink />
      </article>
    </Container>
  );
}
