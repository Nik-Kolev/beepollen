"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";

import { recordComplaintAction } from "@/app/admin/complaints/actions";
import {
  FIELD,
  FIELD_INVALID,
  INPUT_ERROR_TEXT,
  LABEL,
} from "@/components/form-styles";
import { ComplaintRemedy } from "@/generated/prisma/enums";
import {
  COMPLAINT_FIELD_ERROR,
  complaintNumber,
  REMEDY_LABEL,
} from "@/lib/complaint-messages";

const FIELD_ERROR: Record<string, string> = {
  ...COMPLAINT_FIELD_ERROR,
  channel: "Изберете как е подадена рекламацията.",
  email: "Въведете валиден имейл. При рекламация по имейл той е задължителен.",
};

const TEXT_FIELDS = [
  {
    name: "reference",
    label: "Номер на поръчката (ако е посочен)",
    type: "text",
  },
  { name: "name", label: "Име и фамилия", type: "text" },
  { name: "phone", label: "Телефон", type: "tel" },
  { name: "email", label: "Имейл (за документа)", type: "email" },
  { name: "address", label: "Адрес за връзка", type: "text" },
] as const;

export function ComplaintEntryForm({
  goods,
}: {
  goods: { slug: string; name: string }[];
}) {
  const [result, formAction, pending] = useActionState(
    recordComplaintAction,
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const submitting = useRef(false);

  useEffect(() => {
    submitting.current = false;
    if (!result) return;

    const form = formRef.current;
    if (result.ok) {
      form?.reset();
      noticeRef.current?.focus();
      return;
    }

    const field = form?.querySelector<HTMLElement>('[aria-invalid="true"]');
    const target =
      field instanceof HTMLFieldSetElement
        ? (field.querySelector<HTMLElement>("input:checked") ??
          field.querySelector<HTMLElement>("input"))
        : field;
    target?.focus();
  }, [result]);

  const invalid =
    result && !result.ok ? new Set(result.fields) : new Set<string>();

  function described(name: string) {
    return invalid.has(name) ? `entry-${name}-error` : undefined;
  }

  function error(name: string) {
    return invalid.has(name) ? (
      <p id={`entry-${name}-error`} className={INPUT_ERROR_TEXT}>
        {FIELD_ERROR[name]}
      </p>
    ) : null;
  }

  function radios(
    name: string,
    legend: string,
    options: { value: string; label: string }[],
  ) {
    return (
      <fieldset
        aria-invalid={invalid.has(name) || undefined}
        aria-describedby={described(name)}
      >
        <legend className={LABEL}>{legend}</legend>
        <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2 pl-4">
          {options.map((option) => (
            <label
              key={option.value}
              className="flex min-h-11 items-center gap-2"
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                required
                className="accent-ink size-5"
              />
              {option.label}
            </label>
          ))}
        </div>
        {error(name)}
      </fieldset>
    );
  }

  return (
    <details className="bg-surface ring-line mt-6 rounded-xl p-4 shadow-sm ring-1 sm:p-5">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">
        Впишете рекламация, подадена по телефона или по имейл
      </summary>
      {result?.ok && (
        <p
          ref={noticeRef}
          tabIndex={-1}
          role="status"
          className="border-ink mt-4 border-l-4 pl-4 font-medium"
        >
          Вписана под {complaintNumber(result.number)}.
          {result.hasEmail
            ? " Купувачът получава документа по имейл."
            : " Разпечатайте документа за купувача от картата ѝ в регистъра."}
        </p>
      )}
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
        className="mt-4 flex flex-col gap-4"
      >
        {radios("channel", "Подадена", [
          { value: "PHONE", label: "По телефона" },
          { value: "EMAIL", label: "По имейл" },
        ])}
        <div>
          <label htmlFor="entry-product" className={LABEL}>
            Стока
          </label>
          <select
            id="entry-product"
            name="product"
            required
            defaultValue=""
            className={invalid.has("product") ? FIELD_INVALID : FIELD}
            aria-invalid={invalid.has("product") || undefined}
            aria-describedby={described("product")}
          >
            <option value="" disabled>
              Изберете…
            </option>
            {goods.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.name}
              </option>
            ))}
          </select>
          {error("product")}
        </div>
        {TEXT_FIELDS.map((field) => (
          <div key={field.name}>
            <label htmlFor={`entry-${field.name}`} className={LABEL}>
              {field.label}
            </label>
            <input
              id={`entry-${field.name}`}
              name={field.name}
              type={field.type}
              autoComplete="off"
              className={invalid.has(field.name) ? FIELD_INVALID : FIELD}
              aria-invalid={invalid.has(field.name) || undefined}
              aria-describedby={described(field.name)}
            />
            {error(field.name)}
          </div>
        ))}
        <div>
          <label htmlFor="entry-description" className={LABEL}>
            Какво не е наред
          </label>
          <textarea
            id="entry-description"
            name="description"
            required
            rows={4}
            maxLength={2000}
            className={`${invalid.has("description") ? FIELD_INVALID : FIELD} py-3`}
            aria-invalid={invalid.has("description") || undefined}
            aria-describedby={described("description")}
          />
          {error("description")}
        </div>
        {radios(
          "remedy",
          "Как иска да бъде решена",
          Object.values(ComplaintRemedy).map((remedy) => ({
            value: remedy,
            label: REMEDY_LABEL[remedy],
          })),
        )}
        <button
          type="submit"
          disabled={pending}
          className="bg-action text-action-ink hover:bg-action-hover disabled:bg-placeholder disabled:text-ink-soft min-h-12 self-start rounded-full px-6 font-semibold disabled:cursor-not-allowed"
        >
          {pending ? "Вписва се…" : "Впиши в регистъра"}
        </button>
      </form>
    </details>
  );
}
