"use client";

import Link from "next/link";
import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type ReactNode,
} from "react";

import { submitComplaint } from "@/app/(shop)/complaint/actions";
import {
  FIELD,
  FIELD_INVALID,
  INPUT_ERROR_TEXT,
  LABEL,
} from "@/components/form-styles";
import { ComplaintRemedy } from "@/generated/prisma/enums";
import {
  complaintAcceptedBy,
  COMPLAINT_FIELD_ERROR,
  complaintNumber,
  complaintSummaryError,
  REMEDY_LABEL,
} from "@/lib/complaint-messages";
import type { PublicComplaintResult } from "@/lib/complaints";
import { CONTACT_EMAIL, OWNER_PHONE } from "@/lib/site";
import { formatWithdrawalTime } from "@/lib/withdrawal-messages";

const CARD = "bg-surface ring-line rounded-xl p-5 shadow-sm ring-1 sm:p-6";

const CHOICE =
  "border-line has-[:checked]:border-ink has-[:focus-visible]:outline-ink flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2";

const TEXT_FIELDS = [
  {
    name: "reference",
    label: "Номер на поръчката (ако го имате)",
    type: "text",
    autoComplete: "off",
    required: false,
    hint: "Започва с BP. Ще го намерите в имейла „Поръчка … е приета“.",
  },
  {
    name: "name",
    label: "Име и фамилия",
    type: "text",
    autoComplete: "name",
    required: true,
  },
  {
    name: "phone",
    label: "Телефон",
    type: "tel",
    autoComplete: "tel",
    required: true,
  },
  {
    name: "email",
    label: "Имейл",
    type: "email",
    autoComplete: "email",
    required: true,
  },
  {
    name: "address",
    label: "Адрес за връзка",
    type: "text",
    autoComplete: "street-address",
    required: true,
  },
] as const;

type FieldName =
  (typeof TEXT_FIELDS)[number]["name"] | "product" | "description" | "remedy";

type Answers = Record<FieldName, string>;

const EMPTY_ANSWERS: Answers = {
  product: "",
  reference: "",
  name: "",
  phone: "",
  email: "",
  address: "",
  description: "",
  remedy: "",
};

type Corrected = { of: PublicComplaintResult | null; fields: Set<string> };

const NOTHING_CORRECTED: Corrected = { of: null, fields: new Set() };

function subscribeToNothing() {
  return () => {};
}

function ComplaintReceived({
  number,
  createdAt,
  goods,
}: {
  number: number;
  createdAt: Date;
  goods: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className={`${CARD} mt-6`}>
      <h2
        ref={heading}
        tabIndex={-1}
        className="text-center text-xl font-semibold"
      >
        Рекламацията е приета
      </h2>
      <p className="mt-4 text-center">
        Вписахме я в регистъра на рекламациите. Запишете или снимайте тези данни
        — те са документът за рекламацията.
      </p>
      <dl className="bg-ground mt-6 grid gap-x-4 gap-y-2 rounded-lg p-4 sm:grid-cols-[auto_1fr]">
        <dt className="text-ink-soft">Номер в регистъра</dt>
        <dd className="mb-2 font-semibold sm:mb-0">
          {complaintNumber(number)}
        </dd>
        <dt className="text-ink-soft">Дата</dt>
        <dd className="mb-2 font-semibold tabular-nums sm:mb-0">
          <time dateTime={createdAt.toISOString()}>
            {formatWithdrawalTime(createdAt)}
          </time>
        </dd>
        <dt className="text-ink-soft">Стока</dt>
        <dd className="mb-2 font-semibold sm:mb-0">{goods}</dd>
        <dt className="text-ink-soft">Приел</dt>
        <dd className="font-semibold">{complaintAcceptedBy("WEBSITE")}</dd>
      </dl>
      <p className="mt-6">
        Ще ви се обадим, за да уговорим как да я решим. Ако имате въпроси,
        обадете се на{" "}
        <a
          href={OWNER_PHONE.href}
          className="text-brand-deep font-medium whitespace-nowrap underline underline-offset-4"
        >
          {OWNER_PHONE.display}
        </a>
        .
      </p>
      <div className="mt-8 text-center">
        <Link
          href="/"
          className="bg-action text-action-ink hover:bg-action-hover inline-flex min-h-14 items-center rounded-full px-8 text-lg font-semibold transition-colors"
        >
          Към продуктите
        </Link>
      </div>
    </div>
  );
}

export function ComplaintForm({
  goods,
  intro,
}: {
  goods: { slug: string; name: string }[];
  intro: ReactNode;
}) {
  const [answers, setAnswers] = useState(EMPTY_ANSWERS);
  const [corrected, setCorrected] = useState(NOTHING_CORRECTED);
  const [result, formAction, pending] = useActionState(submitComplaint, null);
  const formRef = useRef<HTMLFormElement>(null);
  const submitting = useRef(false);
  const ready = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );

  useEffect(() => {
    submitting.current = false;
    if (!result || result.ok) return;

    const form = formRef.current;
    const field = form?.querySelector<HTMLElement>('[aria-invalid="true"]');
    const alert = form?.querySelector<HTMLElement>('[role="alert"]');

    const target =
      field instanceof HTMLFieldSetElement
        ? (field.querySelector<HTMLElement>("input:checked") ??
          field.querySelector<HTMLElement>("input"))
        : field;

    (field ?? alert)?.scrollIntoView({ block: "center" });
    (
      target ?? form?.querySelector<HTMLElement>('input[name="product"]')
    )?.focus({ preventScroll: true });
  }, [result]);

  if (result?.ok) {
    return (
      <ComplaintReceived
        number={result.number}
        createdAt={result.createdAt}
        goods={result.goods}
      />
    );
  }

  const correctedFields =
    corrected.of === result ? corrected.fields : new Set<string>();
  const reported =
    result && result.code === "VALIDATION_ERROR" ? result.fields : [];
  const invalid = new Set(
    reported.filter((field) => !correctedFields.has(field)),
  );
  const summary = complaintSummaryError(result);

  function onChange(field: FieldName) {
    return (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      const { value } = event.target;

      setCorrected((current) => ({
        of: result,
        fields:
          current.of === result
            ? new Set(current.fields).add(field)
            : new Set([field]),
      }));
      setAnswers((current) => ({ ...current, [field]: value }));
    };
  }

  function error(field: FieldName) {
    return invalid.has(field) ? (
      <p id={`${field}-error`} className={INPUT_ERROR_TEXT}>
        {COMPLAINT_FIELD_ERROR[field]}
      </p>
    ) : null;
  }

  function choices(
    field: "product" | "remedy",
    legend: string,
    options: { value: string; label: string }[],
  ) {
    const isInvalid = invalid.has(field);

    return (
      <fieldset
        aria-invalid={isInvalid || undefined}
        aria-describedby={isInvalid ? `${field}-error` : undefined}
      >
        <legend className={LABEL}>{legend}</legend>
        <div className="mt-2 flex flex-col gap-2">
          {options.map((option) => (
            <label key={option.value} className={CHOICE}>
              <input
                type="radio"
                name={field}
                value={option.value}
                required
                checked={answers[field] === option.value}
                onChange={onChange(field)}
                className="accent-ink size-5 shrink-0"
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
        {error(field)}
      </fieldset>
    );
  }

  return (
    <>
      {intro}
      <form
        ref={formRef}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (submitting.current) return;
          submitting.current = true;

          const submitted = new FormData(event.currentTarget);

          startTransition(() => formAction(submitted));
        }}
        className={`${CARD} mt-6`}
      >
        <fieldset disabled={!ready} className="flex min-w-0 flex-col gap-5">
          {summary && (
            <p
              role="alert"
              className="border-ink text-ink border-l-4 pl-4 font-medium"
            >
              {summary}
            </p>
          )}

          {choices(
            "product",
            "Стока",
            goods.map((item) => ({ value: item.slug, label: item.name })),
          )}

          {TEXT_FIELDS.map((field) => {
            const isInvalid = invalid.has(field.name);
            const hintId = "hint" in field ? `${field.name}-hint` : null;
            const errorId = isInvalid ? `${field.name}-error` : null;
            const describedBy = [hintId, errorId].filter(Boolean).join(" ");

            return (
              <div key={field.name}>
                <label htmlFor={field.name} className={LABEL}>
                  {field.label}
                </label>
                <input
                  id={field.name}
                  name={field.name}
                  type={field.type}
                  autoComplete={field.autoComplete}
                  required={field.required}
                  value={answers[field.name]}
                  onChange={onChange(field.name)}
                  className={isInvalid ? FIELD_INVALID : FIELD}
                  aria-invalid={isInvalid || undefined}
                  aria-describedby={describedBy || undefined}
                />
                {"hint" in field && (
                  <p
                    id={hintId ?? undefined}
                    className="text-ink-soft mt-2 pl-4 text-sm"
                  >
                    {field.hint}
                  </p>
                )}
                {error(field.name)}
              </div>
            );
          })}

          <div>
            <label htmlFor="description" className={LABEL}>
              Какво не е наред
            </label>
            <textarea
              id="description"
              name="description"
              required
              rows={5}
              maxLength={2000}
              value={answers.description}
              onChange={onChange("description")}
              className={`${invalid.has("description") ? FIELD_INVALID : FIELD} py-3`}
              aria-invalid={invalid.has("description") || undefined}
              aria-describedby={
                invalid.has("description") ? "description-error" : undefined
              }
            />
            {error("description")}
          </div>

          {choices(
            "remedy",
            "Как искате да бъде решена",
            Object.values(ComplaintRemedy).map((remedy) => ({
              value: remedy,
              label: REMEDY_LABEL[remedy],
            })),
          )}

          <p className="text-ink-soft text-sm">
            Документа за плащане, ако го имате, и снимки на стоката изпратете на{" "}
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="underline underline-offset-4"
            >
              {CONTACT_EMAIL}
            </a>
            .
          </p>

          <button
            type="submit"
            disabled={pending}
            className="bg-action text-action-ink hover:bg-action-hover disabled:bg-placeholder disabled:text-ink-soft min-h-14 w-full rounded-full px-6 py-3 text-base font-semibold disabled:cursor-not-allowed sm:text-lg"
          >
            {pending ? "Изпращане…" : "Подавам рекламацията"}
          </button>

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
        </fieldset>
      </form>
    </>
  );
}
