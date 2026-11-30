"use client";

import { type MouseEvent, useEffect, useSyncExternalStore } from "react";

function returnToTop(event: MouseEvent<HTMLAnchorElement>) {
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }

  event.preventDefault();
  window.scrollTo({ top: 0 });
  document.getElementById("top")?.focus({ preventScroll: true });
}

function subscribe(onChange: () => void) {
  window.addEventListener("scroll", onChange, { passive: true });
  window.addEventListener("resize", onChange);

  return () => {
    window.removeEventListener("scroll", onChange);
    window.removeEventListener("resize", onChange);
  };
}

function scrolledPastOneScreen() {
  return window.scrollY > window.innerHeight;
}

export function BackToTop() {
  const shown = useSyncExternalStore(
    subscribe,
    scrolledPastOneScreen,
    () => false,
  );

  useEffect(() => {
    if (!shown) return;

    const root = document.documentElement.style;
    root.scrollPaddingBottom = "5rem";

    return () => {
      root.removeProperty("scroll-padding-bottom");
    };
  }, [shown]);

  if (!shown) return null;

  return (
    <a
      href="#top"
      onClick={returnToTop}
      className="bg-nav text-nav-ink fixed right-4 bottom-4 z-40 grid size-12 place-items-center rounded-full shadow-[0_2px_8px_rgb(0_0_0/0.2)]"
    >
      <svg
        viewBox="0 0 24 24"
        className="size-6"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 19V5M5 12l7-7 7 7" />
      </svg>
      <span className="sr-only">Към началото на страницата</span>
    </a>
  );
}

export function BackToTopLink() {
  return (
    <div className="flex justify-end">
      <a
        href="#top"
        onClick={returnToTop}
        className="inline-flex min-h-11 items-center gap-1 underline underline-offset-4 hover:no-underline"
      >
        Към началото <span aria-hidden="true">↑</span>
      </a>
    </div>
  );
}
