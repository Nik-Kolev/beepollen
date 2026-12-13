import { OWNER_PHONE } from "@/lib/site";

export function ErrorHelp() {
  return (
    <p className="text-ink-soft max-w-prose">
      Нещо се обърка от наша страна. Опитайте отново след малко. Ако проблемът
      продължи, обадете се на{" "}
      <a
        href={OWNER_PHONE.href}
        className="text-brand-deep font-medium whitespace-nowrap underline underline-offset-4"
      >
        {OWNER_PHONE.display}
      </a>{" "}
      и ще ви помогнем по телефона.
    </p>
  );
}
