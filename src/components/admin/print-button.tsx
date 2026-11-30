"use client";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="bg-action text-action-ink hover:bg-action-hover min-h-12 rounded-full px-6 font-semibold print:hidden"
    >
      Принтирай
    </button>
  );
}
