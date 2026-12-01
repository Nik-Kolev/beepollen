"use client";

import Link from "next/link";
import {
  startTransition,
  useActionState,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
} from "react";

import { submitOrder } from "@/app/(shop)/checkout/actions";
import { OfficeCityPicker } from "@/components/delivery/office-city-picker";
import { EmptyCart } from "@/components/empty-cart";
import { ProductPrice } from "@/components/product-price";
import {
  ERROR_TEXT,
  FIELD,
  FIELD_INVALID,
  INPUT_ERROR_TEXT,
  LABEL,
} from "@/components/form-styles";
import { TEXT_LINK } from "@/components/link-styles";
import { Reveal } from "@/components/reveal";
import { useCart } from "@/hooks/use-cart";
import { isPurchasable, purchasableTotal, type CartItem } from "@/lib/cart";
import { newIdempotencyKey } from "@/lib/checkout-payload";
import {
  blockedReason,
  CARRIER_ERROR,
  FIELD_ERROR,
  ORDERING_CLOSED,
  summaryError,
} from "@/lib/checkout-messages";
import {
  clearDraft,
  holdScroll,
  readDraft,
  releaseRestoredScroll,
  releaseScroll,
  takeHeldScroll,
  writeDraft,
} from "@/lib/checkout-draft";
import { CONSENT_WORDING } from "@/lib/consent";
import {
  deliveryPrice,
  DISPATCH_NOTE,
  LOCAL_DELIVERY_CITY,
} from "@/lib/delivery";
import {
  CARRIER_NAMES,
  CHECKOUT_CARRIERS,
  type CheckoutCarrier,
  type Office,
} from "@/lib/offices";
import {
  LEGAL_GUARANTEE_PATH,
  LEGAL_GUARANTEE_RIGHTS,
} from "@/lib/legal-guarantee";
import { formatPrice } from "@/lib/money";
import type { PlaceOrderResult, PlacedOrder } from "@/lib/orders";
import type { CartProduct } from "@/lib/products";
import { OWNER_PHONE } from "@/lib/site";

const CHECKBOX = "accent-action size-5 shrink-0";

const CHECKBOX_LABEL = "flex min-h-11 items-center gap-3 text-sm";

const CONSENT_BOX = "border-line bg-ground rounded-lg border px-4 py-2";

const CARD = "bg-surface ring-line rounded-xl p-5 shadow-sm ring-1 sm:p-6";
type FocusTarget = () => HTMLElement | null | undefined;

function StepCard({
  step,
  title,
  children,
}: {
  step: number;
  title: string;
  children: ReactNode;
}) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={CARD}>
      <h2
        id={headingId}
        className="flex items-center gap-3 text-lg font-semibold"
      >
        <span
          aria-hidden="true"
          className="bg-action text-action-ink grid size-8 shrink-0 place-items-center rounded-full text-sm"
        >
          {step}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

type Answers = {
  name: string;
  email: string;
  phone: string;
  localDelivery: boolean;
  acceptsTerms: boolean;
  acceptsOffers: boolean;
};

const EMPTY_ANSWERS: Answers = {
  name: "",
  email: "",
  phone: "",
  localDelivery: false,
  acceptsTerms: false,
  acceptsOffers: false,
};

type Corrected = { of: PlaceOrderResult | null; fields: Set<string> };

const NOTHING_CORRECTED: Corrected = { of: null, fields: new Set() };

function OrderPlaced({
  order,
  office,
}: {
  order: PlacedOrder;
  office: Office | null;
}) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="py-10">
      <div className={`${CARD} mx-auto max-w-xl text-center`}>
        <p className="text-brand-deep text-2xl font-semibold sm:text-3xl">
          Благодарим за поръчката!
        </p>
        <h2 ref={heading} tabIndex={-1} className="mt-2 text-lg font-semibold">
          Поръчката е приета
        </h2>
        <dl className="mt-6 flex flex-col items-center gap-2">
          <div className="flex gap-2">
            <dt className="text-ink-soft">Номер на поръчката:</dt>
            <dd className="font-semibold">{order.reference}</dd>
          </div>
          <div className="flex items-baseline gap-2">
            <dt className="text-ink-soft">Общо:</dt>
            <dd className="text-brand-deep text-lg font-semibold">
              {formatPrice(order.totalCents)}
            </dd>
          </div>
        </dl>
        {office ? (
          <p className="mt-6">
            Ще изпратим поръчката до офис на {CARRIER_NAMES[office.carrier]}:{" "}
            <span className="font-semibold">
              {office.city}, офис {office.label}, {office.street}
            </span>
            . {DISPATCH_NOTE}
          </p>
        ) : (
          <p className="mt-6">
            Ще се свържем с вас възможно най-скоро по телефона, за да уговорим
            доставката в гр. {LOCAL_DELIVERY_CITY}.
          </p>
        )}
        <p className="text-ink-soft mt-2">
          Ако имате въпроси, обадете се на{" "}
          <a
            href={OWNER_PHONE.href}
            className="text-brand-deep font-medium whitespace-nowrap underline underline-offset-4"
          >
            {OWNER_PHONE.display}
          </a>
          .
        </p>
        <Link
          href="/"
          className="bg-action text-action-ink hover:bg-action-hover mt-8 inline-flex min-h-14 items-center rounded-full px-8 text-lg font-semibold transition-colors"
        >
          Към продуктите
        </Link>
      </div>
    </div>
  );
}

function FilledCheckout({
  ready,
  items,
  products,
  offices,
  carrier,
  setCarrier,
  office,
  setOffice,
  city,
  setCity,
  restored,
  answers,
  setAnswers,
  corrected,
  setCorrected,
  result,
  pending,
  formAction,
  onRemove,
  orderingOpen,
}: {
  ready: boolean;
  items: CartItem[];
  products: CartProduct[];
  offices: Office[];
  carrier: CheckoutCarrier | null;
  setCarrier: Dispatch<SetStateAction<CheckoutCarrier | null>>;
  office: Office | null;
  setOffice: Dispatch<SetStateAction<Office | null>>;
  city: string | null;
  setCity: Dispatch<SetStateAction<string | null>>;
  restored: boolean;
  answers: Answers;
  setAnswers: Dispatch<SetStateAction<Answers>>;
  corrected: Corrected;
  setCorrected: Dispatch<SetStateAction<Corrected>>;
  result: PlaceOrderResult | null;
  pending: boolean;
  formAction: (formData: FormData) => void;
  onRemove: (slug: string, focusTarget: FocusTarget) => void;
  orderingOpen: boolean;
}) {
  const idempotencyKey = useRef<string | null>(null);
  const removeButtons = useRef(new Map<string, HTMLButtonElement>());
  const summaryHeading = useRef<HTMLHeadingElement>(null);
  const [submittedLocalTotal, setSubmittedLocalTotal] = useState<number | null>(
    null,
  );
  const catalogue = new Map(products.map((product) => [product.slug, product]));
  const lines = items.map((item) => ({
    ...item,
    product: catalogue.get(item.slug),
  }));
  const unavailable =
    result && !result.ok && result.code === "UNAVAILABLE_ITEMS"
      ? new Set(result.slugs)
      : new Set<string>();
  const sellable = lines
    .filter(isPurchasable)
    .filter((line) => !unavailable.has(line.slug));
  const itemsCents = purchasableTotal(sellable);
  const deliveryMethod = answers.localDelivery ? "LOCAL" : "OFFICE";
  const deliveryCents = deliveryPrice(deliveryMethod);
  const blocked = blockedReason(lines);
  const itemCount = sellable.reduce((total, line) => total + line.quantity, 0);
  const localTotalCents =
    itemsCents === null
      ? null
      : itemsCents + (itemCount > 0 ? deliveryCents : 0);
  const totalStillApplies =
    submittedLocalTotal !== null && submittedLocalTotal === localTotalCents;
  const changedTotal =
    result && !result.ok && result.code === "TOTAL_CHANGED" && totalStillApplies
      ? result.totalCents
      : null;
  const totalCents = changedTotal ?? localTotalCents;
  const totalText = !ready
    ? null
    : totalCents === null
      ? "TODO: цена"
      : formatPrice(totalCents);
  const [pickerRound, setPickerRound] = useState(0);
  const [deliveryTouched, setDeliveryTouched] = useState(false);
  const totalLine = useRef<HTMLParagraphElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const submitting = useRef(false);

  useEffect(() => {
    submitting.current = false;
    if (!result || result.ok) return;

    const form = formRef.current;
    const target =
      form?.querySelector<HTMLElement>('[aria-invalid="true"]') ??
      form?.querySelector<HTMLElement>('[role="alert"]');

    target?.scrollIntoView({ block: "center" });
    if (target?.matches("input")) target.focus({ preventScroll: true });
  }, [result]);

  const correctedFields =
    corrected.of === result ? corrected.fields : new Set<string>();
  const reported =
    result && !result.ok && result.code === "VALIDATION_ERROR"
      ? result.fields
      : [];
  const invalid = new Set(
    reported.filter((field) => !correctedFields.has(field)),
  );
  const stillUnavailable = lines.some((line) => unavailable.has(line.slug));
  const removable = lines.filter(
    ({ slug, product }) =>
      !product || unavailable.has(slug) || product.stock === "NONE",
  );

  function removeLine(slug: string) {
    const index = removable.findIndex((line) => line.slug === slug);
    const rest = removable.filter((line) => line.slug !== slug);
    const next = rest[index] ?? rest[index - 1];

    onRemove(
      slug,
      next
        ? () => removeButtons.current.get(next.slug)
        : () =>
            summaryHeading.current &&
            summaryHeading.current.getClientRects().length > 0
              ? summaryHeading.current
              : totalLine.current,
    );
  }

  function removeButtonRef(slug: string) {
    return (button: HTMLButtonElement) => {
      removeButtons.current.set(slug, button);
      return () => {
        removeButtons.current.delete(slug);
      };
    };
  }
  const linesNeedAction = stillUnavailable || blocked !== null;
  const summary = summaryError(
    result,
    stillUnavailable,
    correctedFields.has("officeCode"),
    totalStillApplies,
  );

  function fieldProps(name: string) {
    return invalid.has(name)
      ? { "aria-invalid": true as const, "aria-describedby": `${name}-error` }
      : {};
  }

  function fieldClass(name: string) {
    return invalid.has(name) ? FIELD_INVALID : FIELD;
  }

  function markCorrected(field: string) {
    setCorrected((current) => ({
      of: result,
      fields:
        current.of === result
          ? new Set(current.fields).add(field)
          : new Set([field]),
    }));
  }

  function onAnswerChange(field: keyof Answers) {
    return (event: ChangeEvent<HTMLInputElement>) => {
      const { value, checked, type } = event.target;

      markCorrected(field);
      setAnswers((current) => ({
        ...current,
        [field]: type === "checkbox" ? checked : value,
      }));
    };
  }

  function chooseCarrier(next: CheckoutCarrier) {
    if (next === carrier) return;

    markCorrected("officeCode");
    setCarrier(next);
    setCity(null);
    setOffice(null);
  }

  const carrierInvalid = invalid.has("officeCode") && carrier === null;
  const carrierOffices = useMemo(
    () => offices.filter((candidate) => candidate.carrier === carrier),
    [offices, carrier],
  );

  function onLocalDeliveryChange(event: ChangeEvent<HTMLInputElement>) {
    const { checked } = event.target;

    markCorrected("officeCode");
    setOffice(null);
    setCity(null);
    if (!checked) setPickerRound((round) => round + 1);
    setDeliveryTouched(true);
    setAnswers((current) => ({ ...current, localDelivery: checked }));
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (submitting.current) return;
        submitting.current = true;

        const submitted = new FormData(event.currentTarget);
        idempotencyKey.current ??= newIdempotencyKey();
        submitted.set("idempotencyKey", idempotencyKey.current);
        if (totalCents !== null) {
          submitted.set("shownTotalCents", String(totalCents));
        }
        setSubmittedLocalTotal(localTotalCents);

        startTransition(() => formAction(submitted));
      }}
      className="mt-4"
    >
      <Link
        href="/cart"
        className="text-ink hover:text-brand-deep mb-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold underline underline-offset-4"
      >
        <span aria-hidden="true">←</span>
        Обратно към количката
      </Link>

      <input
        type="hidden"
        name="items"
        value={JSON.stringify(
          items.map(({ slug, quantity }) => ({ slug, quantity })),
        )}
      />
      <input type="hidden" name="officeCarrier" value={office?.carrier ?? ""} />
      <input type="hidden" name="officeCode" value={office?.code ?? ""} />

      <fieldset
        disabled={!ready}
        className="flex min-w-0 flex-col gap-6 lg:flex-row lg:items-start lg:gap-8"
      >
        <section
          className={`${CARD} lg:sticky lg:top-20 lg:order-last lg:w-80 lg:shrink-0 ${linesNeedAction ? "" : "hidden lg:block"}`}
        >
          <h2
            ref={summaryHeading}
            tabIndex={-1}
            className="text-lg font-semibold focus:outline-none"
          >
            Вашата поръчка
          </h2>

          <ul
            role="list"
            className="border-line divide-line mt-4 divide-y border-y"
          >
            {lines.map(({ slug, name, quantity, product }) => {
              const withdrawn = !product || unavailable.has(slug);
              const soldOut = !withdrawn && product.stock === "NONE";

              return (
                <li key={slug} className="flex items-start gap-4 py-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium break-words">
                      {product?.name ?? name}
                    </p>
                    {!withdrawn && !soldOut && (
                      <div className="mt-1">
                        <ProductPrice
                          priceCents={product.priceCents}
                          regularPriceCents={product.regularPriceCents}
                          netWeightGrams={product.netWeightGrams}
                          promotionEndsOn={product.promotionEndsOn}
                          size="line"
                          perUnit
                        />
                      </div>
                    )}
                    <p className="text-ink-soft mt-1 text-sm">
                      {withdrawn
                        ? "Вече не се предлага"
                        : soldOut
                          ? "Изчерпан"
                          : `${quantity} бр.`}
                    </p>
                    {removable.some((line) => line.slug === slug) && (
                      <button
                        ref={removeButtonRef(slug)}
                        type="button"
                        onClick={() => removeLine(slug)}
                        className="text-ink hover:text-brand-deep mt-2 inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4 sm:min-h-0"
                      >
                        Премахни
                        <span className="sr-only">
                          {" "}
                          {product?.name ?? name}
                        </span>
                      </button>
                    )}
                  </div>
                  {!withdrawn && !soldOut && (
                    <p className="shrink-0 font-semibold tabular-nums">
                      {product.priceCents > 0
                        ? formatPrice(product.priceCents * quantity)
                        : null}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>

          <p className="mt-4 flex items-center justify-between">
            <span>Доставка</span>
            <span className="font-semibold tabular-nums">
              {deliveryCents === 0 ? "Безплатна" : formatPrice(deliveryCents)}
            </span>
          </p>

          <p className="mt-4 hidden items-center justify-between text-lg font-semibold lg:flex">
            <span>Общо</span>
            <span className="text-brand-deep">{totalText}</span>
          </p>
        </section>

        <div className="flex min-w-0 flex-col gap-6 lg:flex-1">
          {summary && (
            <p
              role="alert"
              className="border-ink text-ink border-l-4 pl-4 font-medium"
            >
              {summary}
            </p>
          )}

          <StepCard step={1} title="Данни за връзка">
            <div className="mt-4 flex flex-col gap-4">
              <div>
                <label htmlFor="name" className={LABEL}>
                  Име и фамилия
                </label>
                <input
                  id="name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  value={answers.name}
                  onChange={onAnswerChange("name")}
                  className={fieldClass("name")}
                  {...fieldProps("name")}
                />
                {invalid.has("name") && (
                  <p id="name-error" className={INPUT_ERROR_TEXT}>
                    {FIELD_ERROR.name}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="email" className={LABEL}>
                  Имейл
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={answers.email}
                  onChange={onAnswerChange("email")}
                  className={fieldClass("email")}
                  {...fieldProps("email")}
                />
                {invalid.has("email") && (
                  <p id="email-error" className={INPUT_ERROR_TEXT}>
                    {FIELD_ERROR.email}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="phone" className={LABEL}>
                  Телефон
                </label>
                <input
                  id="phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  required
                  value={answers.phone}
                  onChange={onAnswerChange("phone")}
                  className={fieldClass("phone")}
                  {...fieldProps("phone")}
                />
                {invalid.has("phone") && (
                  <p id="phone-error" className={INPUT_ERROR_TEXT}>
                    {FIELD_ERROR.phone}
                  </p>
                )}
              </div>
            </div>
          </StepCard>

          <StepCard step={2} title="Доставка">
            <label className={`mt-4 ${CHECKBOX_LABEL}`}>
              <input
                type="checkbox"
                name="localDelivery"
                checked={answers.localDelivery}
                onChange={onLocalDeliveryChange}
                className={CHECKBOX}
              />
              <span>
                Поръчката е за гр. {LOCAL_DELIVERY_CITY} — доставяме лично и
                безплатно.
              </span>
            </label>

            <Reveal open={!answers.localDelivery} animate={deliveryTouched}>
              <div className="pt-4">
                <p className="text-ink-soft mb-6 text-sm">{DISPATCH_NOTE}</p>
                <fieldset>
                  <legend className={LABEL}>Куриер</legend>
                  <div className="mt-2 grid grid-cols-2 gap-3">
                    {CHECKOUT_CARRIERS.map((option) => (
                      <label
                        key={option}
                        className={`bg-surface flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-4 py-3 transition-colors ${
                          carrier === option
                            ? "border-action ring-action border ring-1"
                            : carrierInvalid
                              ? "border-error border-2"
                              : "border-line hover:border-action border"
                        }`}
                      >
                        <input
                          type="radio"
                          name="carrier"
                          value={option}
                          checked={carrier === option}
                          onChange={() => chooseCarrier(option)}
                          className="accent-action size-5 shrink-0"
                          {...(carrierInvalid
                            ? {
                                "aria-invalid": true as const,
                                "aria-describedby": "carrier-error",
                              }
                            : {})}
                        />
                        <span className="text-ink font-medium">
                          {CARRIER_NAMES[option]}
                        </span>
                      </label>
                    ))}
                  </div>
                  {carrierInvalid && (
                    <p id="carrier-error" className={INPUT_ERROR_TEXT}>
                      {CARRIER_ERROR}
                    </p>
                  )}
                </fieldset>
                {carrier && (
                  <div className="mt-6">
                    <OfficeCityPicker
                      key={`${restored ? "restored" : "initial"}-${pickerRound}-${carrier}`}
                      offices={carrierOffices}
                      initialCity={city}
                      initialOfficeCode={office?.code ?? null}
                      onCityChange={setCity}
                      error={
                        invalid.has("officeCode")
                          ? {
                              id: "officeCode-error",
                              message: FIELD_ERROR.officeCode,
                            }
                          : null
                      }
                      onSelect={(chosen) => {
                        markCorrected("officeCode");
                        setOffice(chosen);
                      }}
                    />
                  </div>
                )}
              </div>
            </Reveal>
          </StepCard>

          <StepCard step={3} title="Потвърждение">
            <div className="mt-4 flex flex-col gap-3">
              <div className={CONSENT_BOX}>
                <label className={CHECKBOX_LABEL}>
                  <input
                    type="checkbox"
                    name="acceptsTerms"
                    aria-required
                    checked={answers.acceptsTerms}
                    onChange={onAnswerChange("acceptsTerms")}
                    className={CHECKBOX}
                    {...fieldProps("acceptsTerms")}
                  />
                  <span>
                    Прочетох и приемам{" "}
                    <Link
                      href="/terms"
                      target="_blank"
                      aria-describedby="new-tab-note"
                      className={TEXT_LINK}
                    >
                      общите условия
                    </Link>
                    .
                  </span>
                </label>
                {invalid.has("acceptsTerms") && (
                  <p id="acceptsTerms-error" className={ERROR_TEXT}>
                    {FIELD_ERROR.acceptsTerms}
                  </p>
                )}
              </div>

              <p className="text-sm">
                Как обработваме данните ви:{" "}
                <Link
                  href="/privacy"
                  target="_blank"
                  aria-describedby="new-tab-note"
                  className={TEXT_LINK}
                >
                  Политика за поверителност
                </Link>
              </p>

              <p className="text-sm">
                <Link
                  href={LEGAL_GUARANTEE_PATH}
                  target="_blank"
                  aria-describedby="new-tab-note"
                  className={TEXT_LINK}
                >
                  {LEGAL_GUARANTEE_RIGHTS}
                </Link>
                <span id="new-tab-note" className="sr-only">
                  Отваря се в нов раздел.
                </span>
              </p>

              <label className={`${CONSENT_BOX} ${CHECKBOX_LABEL}`}>
                <input
                  type="checkbox"
                  name="acceptsOffers"
                  checked={answers.acceptsOffers}
                  onChange={onAnswerChange("acceptsOffers")}
                  className={CHECKBOX}
                />
                <span>{CONSENT_WORDING.OFFERS}</span>
              </label>
            </div>

            {ready && sellable.length > 0 && (
              <div className="border-line mt-6 border-t pt-4 lg:hidden">
                <ul role="list" className="flex flex-col gap-2">
                  {sellable.map(({ slug, quantity, product }) => (
                    <li key={slug}>
                      <div className="flex items-baseline justify-between gap-4">
                        <span className="min-w-0 break-words">
                          {product.name}{" "}
                          <span className="text-ink-soft whitespace-nowrap">
                            × {quantity}
                          </span>
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums">
                          {product.priceCents > 0
                            ? formatPrice(product.priceCents * quantity)
                            : null}
                        </span>
                      </div>
                      <div className="mt-1">
                        <ProductPrice
                          priceCents={product.priceCents}
                          regularPriceCents={product.regularPriceCents}
                          netWeightGrams={product.netWeightGrams}
                          promotionEndsOn={product.promotionEndsOn}
                          size="line"
                          perUnit
                        />
                      </div>
                    </li>
                  ))}
                  <li className="flex items-baseline justify-between gap-4">
                    <span>Доставка</span>
                    <span className="font-semibold tabular-nums">
                      {deliveryCents === 0
                        ? "Безплатна"
                        : formatPrice(deliveryCents)}
                    </span>
                  </li>
                </ul>
              </div>
            )}

            <p
              ref={totalLine}
              tabIndex={-1}
              className="mt-4 flex items-center justify-between text-lg font-semibold focus:outline-none"
            >
              <span>Общо</span>
              <span className="text-brand-deep">{totalText}</span>
            </p>

            {orderingOpen ? (
              <button
                type="submit"
                disabled={pending || blocked !== null || stillUnavailable}
                className="bg-action text-action-ink hover:bg-action-hover disabled:bg-placeholder disabled:text-ink-soft mt-4 min-h-14 w-full rounded-full px-6 py-3 text-base leading-snug font-semibold disabled:cursor-not-allowed sm:px-8 sm:text-lg"
              >
                {pending ? "Изпращане…" : "Поръчай с плащане при доставка"}
              </button>
            ) : (
              <p className="border-ink mt-4 border-l-4 pl-4 font-medium">
                {ORDERING_CLOSED} Ако искате да поръчате, обадете се на{" "}
                <a
                  href={OWNER_PHONE.href}
                  className="text-brand-deep whitespace-nowrap underline underline-offset-4"
                >
                  {OWNER_PHONE.display}
                </a>
                .
              </p>
            )}

            {blocked && <p className={ERROR_TEXT}>{blocked}</p>}
          </StepCard>

          <div className="sr-only" aria-hidden="true">
            <label htmlFor="extra_info">Extra info</label>
            <input
              id="extra_info"
              name="extra_info"
              type="text"
              tabIndex={-1}
              autoComplete="off"
            />
          </div>
        </div>
      </fieldset>
    </form>
  );
}

export function CheckoutForm({
  products,
  offices,
  orderingOpen,
}: {
  products: CartProduct[];
  offices: Office[];
  orderingOpen: boolean;
}) {
  const { cart, ready, remove, clear } = useCart();
  const [carrier, setCarrier] = useState<CheckoutCarrier | null>(null);
  const [office, setOffice] = useState<Office | null>(null);
  const [city, setCity] = useState<string | null>(null);
  const [answers, setAnswers] = useState(EMPTY_ANSWERS);
  const [corrected, setCorrected] = useState(NOTHING_CORRECTED);
  const [restored, setRestored] = useState(false);
  const [result, formAction, pending] = useActionState(submitOrder, null);
  const placed = result?.ok ? result.order : null;
  const emptyHeading = useRef<HTMLHeadingElement>(null);
  const focusAfterRemove = useRef<FocusTarget | null>(null);

  if (ready && !restored) {
    const draft = readDraft();

    setRestored(true);
    if (draft) {
      const carrierOffices = offices.filter(
        (candidate) => candidate.carrier === draft.carrier,
      );
      const storedOffice = draft.localDelivery
        ? null
        : (carrierOffices.find(
            (candidate) =>
              candidate.code === draft.officeCode &&
              candidate.city === draft.city,
          ) ?? null);

      setAnswers((current) => ({
        ...current,
        name: draft.name,
        email: draft.email,
        phone: draft.phone,
        localDelivery: draft.localDelivery,
      }));
      setCarrier(draft.carrier);
      setCity(
        !draft.localDelivery &&
          carrierOffices.some((candidate) => candidate.city === draft.city)
          ? draft.city
          : null,
      );
      setOffice(storedOffice);
    }
  }

  useEffect(() => {
    if (!restored || placed) return;

    const draft = {
      name: answers.name,
      email: answers.email,
      phone: answers.phone,
      localDelivery: answers.localDelivery,
      carrier,
      city: answers.localDelivery ? null : city,
      officeCode: answers.localDelivery ? null : (office?.code ?? null),
    };
    const empty =
      !draft.name &&
      !draft.email &&
      !draft.phone &&
      !draft.localDelivery &&
      !draft.carrier &&
      !draft.city;

    if (empty) clearDraft();
    else writeDraft(draft);
  }, [
    restored,
    placed,
    answers.name,
    answers.email,
    answers.phone,
    answers.localDelivery,
    carrier,
    city,
    office,
  ]);

  useEffect(() => {
    addEventListener("pagehide", holdScroll);
    addEventListener("pageshow", releaseRestoredScroll);
    return () => {
      removeEventListener("pagehide", holdScroll);
      removeEventListener("pageshow", releaseRestoredScroll);
      history.scrollRestoration = "auto";
    };
  }, []);

  useEffect(() => {
    if (!restored) return;

    const y = takeHeldScroll();
    if (y === null) {
      releaseScroll();
      return;
    }

    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (scrollY === 0) scrollTo(0, y);
        releaseScroll();
      }),
    );
  }, [restored]);

  useEffect(() => {
    if (!placed) return;

    clearDraft();
    clear();
  }, [placed, clear]);

  useEffect(() => {
    focusAfterRemove.current?.()?.focus();
    focusAfterRemove.current = null;
  }, [cart.items]);

  function removeLine(slug: string, focusTarget: FocusTarget) {
    focusAfterRemove.current =
      cart.items.length === 1 ? () => emptyHeading.current : focusTarget;
    remove(slug);
  }

  if (placed) {
    return (
      <OrderPlaced
        order={placed}
        office={answers.localDelivery ? null : office}
      />
    );
  }
  if (ready && cart.items.length === 0) {
    return <EmptyCart headingRef={emptyHeading} />;
  }

  return (
    <FilledCheckout
      ready={ready}
      items={cart.items}
      products={products}
      offices={offices}
      carrier={carrier}
      setCarrier={setCarrier}
      office={office}
      setOffice={setOffice}
      city={city}
      setCity={setCity}
      restored={restored}
      answers={answers}
      setAnswers={setAnswers}
      corrected={corrected}
      setCorrected={setCorrected}
      result={result}
      pending={pending}
      formAction={formAction}
      onRemove={removeLine}
      orderingOpen={orderingOpen}
    />
  );
}
