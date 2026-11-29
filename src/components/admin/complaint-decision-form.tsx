"use client";

import {
  type ReactNode,
  startTransition,
  useActionState,
  useEffect,
  useRef,
} from "react";

import { resolveComplaintAction } from "@/app/admin/complaints/actions";
import {
  FIELD,
  FIELD_INVALID,
  INPUT_ERROR_TEXT,
  LABEL,
} from "@/components/form-styles";

const ANSWER = {
  NOT_FOUND: "Рекламацията не беше намерена. Презаредете страницата.",
  STALE:
    "Рекламацията вече е решена от друг екран. Презаредете страницата, за да видите решението.",
};

let justDecided: number | null = null;

export function DecidedComplaint({
  id,
  children,
}: {
  id: number;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (justDecided !== id) return;
    justDecided = null;
    ref.current?.focus();
  }, [id]);

  return (
    <div ref={ref} tabIndex={-1} className="outline-none">
      {children}
    </div>
  );
}

export function ComplaintDecisionForm({
  id,
  hasEmail,
}: {
  id: number;
  hasEmail: boolean;
}) {
  const [result, formAction, pending] = useActionState(
    resolveComplaintAction,
    null,
  );
  const submitting = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    submitting.current = false;
    if (!result || result.ok) return;
    justDecided = null;

    const form = formRef.current;
    const field = form?.querySelector<HTMLElement>('[aria-invalid="true"]');
    const target =
      field instanceof HTMLFieldSetElement
        ? (field.querySelector<HTMLElement>("input:checked") ??
          field.querySelector<HTMLElement>("input"))
        : (field ?? form?.querySelector<HTMLElement>('[role="alert"]'));

    target?.focus();
  }, [result]);

  const invalid =
    result && !result.ok && result.code === "VALIDATION_ERROR"
      ? new Set(result.fields)
      : new Set<string>();
  const answer =
    result && !result.ok && result.code !== "VALIDATION_ERROR"
      ? ANSWER[result.code]
      : null;
  const resolutionId = `resolution-${id}`;

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (submitting.current) return;
        submitting.current = true;
        justDecided = id;

        const submitted = new FormData(event.currentTarget);

        startTransition(() => formAction(submitted));
      }}
      className="border-line mt-4 flex flex-col gap-4 border-t pt-4"
    >
      <input type="hidden" name="id" value={id} />
      {answer && (
        <p
          role="alert"
          tabIndex={-1}
          className="border-ink border-l-4 pl-4 font-medium"
        >
          {answer}
        </p>
      )}
      <fieldset
        aria-invalid={invalid.has("decision") || undefined}
        aria-describedby={
          invalid.has("decision") ? `decision-${id}-error` : undefined
        }
      >
        <legend className={LABEL}>Решение</legend>
        <div className="mt-2 flex flex-wrap gap-x-6 gap-y-2 pl-4">
          {[
            { value: "uphold", label: "Уважавам" },
            { value: "reject", label: "Отказвам" },
          ].map((option) => (
            <label
              key={option.value}
              className="flex min-h-11 items-center gap-2"
            >
              <input
                type="radio"
                name="decision"
                value={option.value}
                required
                className="accent-ink size-5"
              />
              {option.label}
            </label>
          ))}
        </div>
        {invalid.has("decision") && (
          <p id={`decision-${id}-error`} className={INPUT_ERROR_TEXT}>
            Изберете дали уважавате рекламацията.
          </p>
        )}
      </fieldset>
      <div>
        <label htmlFor={resolutionId} className={LABEL}>
          Как е решена или защо е отказана
        </label>
        <textarea
          id={resolutionId}
          name="resolution"
          required
          rows={3}
          maxLength={1000}
          className={`${invalid.has("resolution") ? FIELD_INVALID : FIELD} py-3`}
          aria-invalid={invalid.has("resolution") || undefined}
          aria-describedby={
            invalid.has("resolution") ? `${resolutionId}-error` : undefined
          }
        />
        {invalid.has("resolution") && (
          <p id={`${resolutionId}-error`} className={INPUT_ERROR_TEXT}>
            {hasEmail
              ? "Напишете между 5 и 1000 знака — купувачът ще ги получи по имейл."
              : "Напишете между 5 и 1000 знака — те влизат в акта за печат."}
          </p>
        )}
      </div>
      <button
        type="submit"
        disabled={pending}
        className="bg-action text-action-ink hover:bg-action-hover disabled:bg-placeholder disabled:text-ink-soft min-h-12 self-start rounded-full px-6 font-semibold disabled:cursor-not-allowed"
      >
        {pending
          ? "Записва се…"
          : hasEmail
            ? "Запиши и прати на купувача"
            : "Запиши решението"}
      </button>
    </form>
  );
}
