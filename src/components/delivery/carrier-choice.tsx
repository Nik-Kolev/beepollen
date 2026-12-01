"use client";

import { INPUT_ERROR_TEXT, LABEL } from "@/components/form-styles";
import { CARRIER_ERROR } from "@/lib/checkout-messages";
import {
  CARRIER_NAMES,
  CHECKOUT_CARRIERS,
  type CheckoutCarrier,
} from "@/lib/offices";

export function CarrierChoice({
  name,
  errorId,
  value,
  invalid,
  onChoose,
}: {
  name: string;
  errorId: string;
  value: CheckoutCarrier | null;
  invalid: boolean;
  onChoose: (carrier: CheckoutCarrier) => void;
}) {
  return (
    <fieldset>
      <legend className={LABEL}>Куриер</legend>
      <div className="mt-2 grid grid-cols-2 gap-3">
        {CHECKOUT_CARRIERS.map((option) => (
          <label
            key={option}
            className={`bg-surface flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-4 py-3 transition-colors ${
              value === option
                ? "border-action ring-action border ring-1"
                : invalid
                  ? "border-error border-2"
                  : "border-line hover:border-action border"
            }`}
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={value === option}
              onChange={() => onChoose(option)}
              className="accent-action size-5 shrink-0"
              {...(invalid
                ? {
                    "aria-invalid": true as const,
                    "aria-describedby": errorId,
                  }
                : {})}
            />
            <span className="text-ink font-medium">
              {CARRIER_NAMES[option]}
            </span>
          </label>
        ))}
      </div>
      {invalid && (
        <p id={errorId} className={INPUT_ERROR_TEXT}>
          {CARRIER_ERROR}
        </p>
      )}
    </fieldset>
  );
}
