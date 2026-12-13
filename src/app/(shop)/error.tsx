"use client";

import Link from "next/link";

import { Container } from "@/components/container";
import { ErrorHelp } from "@/components/error-help";
import { RetryButton } from "@/components/retry-button";

export default function Error({ retry }: { retry: () => void }) {
  return (
    <Container>
      <div className="flex flex-col items-center gap-4 py-20 text-center sm:py-24">
        <h1 className="font-head text-2xl font-semibold sm:text-3xl">
          Възникна грешка
        </h1>
        <ErrorHelp />
        <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <RetryButton onClick={retry} />
          <Link
            href="/"
            className="border-ink-soft hover:bg-surface inline-flex min-h-14 items-center justify-center rounded-full border-2 px-8 text-lg font-semibold transition-colors"
          >
            Към началната страница
          </Link>
        </div>
      </div>
    </Container>
  );
}
