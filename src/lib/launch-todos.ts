type LaunchTodo = {
  text: string;
  files: string[];
  markers: string[];
};

const TERMS = "src/app/(shop)/terms/page.tsx";
const PRIVACY = "src/app/(shop)/privacy/page.tsx";
const COOKIES = "src/app/(shop)/cookies/page.tsx";

export const LAUNCH_TODOS: LaunchTodo[] = [
  {
    text: "The publication date of the terms, privacy and cookie pages.",
    files: [TERMS, PRIVACY, COOKIES],
    markers: ["TODO: дата на публикуване"],
  },
  {
    text: "The invented product prices, deleted at launch rather than corrected.",
    files: ["prisma/seed.ts"],
    markers: ["TODO_PRICE"],
  },
  {
    text: "The invented Econt tariff, replaced by calculated Econt prices.",
    files: ["src/lib/offices.ts", "src/lib/delivery.ts"],
    markers: ["TODO_ECONT_TARIFF_CENTS"],
  },
  {
    text: "The price label shown wherever a product has no price.",
    files: [
      "src/components/product-price.tsx",
      "src/components/cart-contents.tsx",
      "src/components/checkout-form.tsx",
    ],
    markers: ["TODO: цена"],
  },
];
