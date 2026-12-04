import { randomUUID } from "node:crypto";

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import { OWNER_PHONE } from "@/lib/site";

const SUBMIT = "Подавам рекламацията";

test.beforeEach(async ({ page }) => {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  await page.setExtraHTTPHeaders({
    "x-real-ip": `198.51.${octet()}.${octet()}`,
  });
});

async function fillComplaint(page: Page, email: string) {
  await page.getByRole("radio", { name: "Пчелен прашец 500 г" }).check();
  await page.getByLabel("Номер на поръчката (ако го имате)").fill("BP2911261");
  await page.getByLabel("Име и фамилия").fill("Иван Иванов");
  await page.getByLabel("Телефон", { exact: true }).fill("0888 123 456");
  await page.getByLabel("Имейл", { exact: true }).fill(email);
  await page.getByLabel("Адрес за връзка").fill("гр. Попово, ул. Липа 1");
  await page
    .getByLabel("Какво не е наред")
    .fill("Пакетът пристигна разкъсан и прашецът беше влажен.");
  await page
    .getByRole("radio", { name: "Връщане на стоката и на парите" })
    .check();
}

test("the footer's complaint link opens the complaint form", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Правна информация" })
    .getByRole("link", { name: "Рекламация", exact: true })
    .click();

  await expect(page).toHaveURL("/complaint");
  await expect(
    page.getByRole("heading", { level: 1, name: "Рекламация" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: SUBMIT })).toBeEnabled();
});

test("the terms' complaints section links to the complaint form", async ({
  page,
}) => {
  await page.goto("/terms");
  await page
    .getByRole("region", { name: "Рекламации" })
    .getByRole("link", { name: "през формата за рекламация" })
    .click();

  await expect(page).toHaveURL("/complaint");
});

test("a filled complaint is accepted and the page shows its register document", async ({
  page,
}) => {
  await page.goto("/complaint");
  await fillComplaint(page, `complaint-${randomUUID()}@example.com`);
  await page.getByRole("button", { name: SUBMIT }).click();

  const heading = page.getByRole("heading", {
    name: "Рекламацията е приета",
  });
  await expect(heading).toBeVisible();
  await expect(heading).toBeFocused();

  const document = page.getByRole("main").locator("dl");
  await expect(document).toContainText(/Номер в регистъра\s*№ \d+/);
  await expect(document).toContainText(/Стока\s*Пчелен прашец 500 г/);
  await expect(document).toContainText(/Приел\s*.+по електронен път/);
  await expect(document.locator("time")).toHaveAttribute(
    "datetime",
    /^\d{4}-\d{2}-\d{2}T/,
  );
  await expect(
    page.getByRole("main").getByRole("link", { name: OWNER_PHONE.display }),
  ).toHaveCount(1);
});

test("an empty submission marks every required field, focuses the first, and editing one clears its error", async ({
  page,
}) => {
  await page.goto("/complaint");
  await page.getByRole("button", { name: SUBMIT }).click();

  const product = page.getByRole("group", { name: "Стока" });
  await expect(product).toHaveAttribute("aria-invalid", "true");
  await expect(
    page.getByRole("radio", { name: "Пчелен прашец 500 г" }),
  ).toBeFocused();

  for (const label of [
    "Име и фамилия",
    "Телефон",
    "Имейл",
    "Адрес за връзка",
    "Какво не е наред",
  ]) {
    await expect(page.getByLabel(label, { exact: true })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  }
  await expect(
    page.getByRole("group", { name: "Как искате да бъде решена" }),
  ).toHaveAttribute("aria-invalid", "true");
  await expect(
    page.getByLabel("Номер на поръчката (ако го имате)"),
  ).not.toHaveAttribute("aria-invalid", "true");

  await page.getByLabel("Име и фамилия").fill("Иван Иванов");
  await expect(page.getByLabel("Име и фамилия")).not.toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(page.getByLabel("Телефон", { exact: true })).toHaveAttribute(
    "aria-invalid",
    "true",
  );
});

test("a refused submission keeps every answer, the choices included", async ({
  page,
}) => {
  await page.goto("/complaint");
  await fillComplaint(page, "not-an-email");
  await page.getByRole("button", { name: SUBMIT }).click();

  await expect(page.getByLabel("Имейл", { exact: true })).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await expect(page.getByLabel("Имейл", { exact: true })).toBeFocused();
  await expect(
    page.getByRole("radio", { name: "Пчелен прашец 500 г" }),
  ).toBeChecked();
  await expect(
    page.getByRole("radio", { name: "Връщане на стоката и на парите" }),
  ).toBeChecked();
  await expect(
    page
      .getByRole("group", { name: "Как искате да бъде решена" })
      .getByRole("radio"),
  ).toHaveCount(2);
  await expect(page.getByLabel("Какво не е наред")).toHaveValue(
    "Пакетът пристигна разкъсан и прашецът беше влажен.",
  );
});

test("the register document passes the accessibility scan", async ({
  page,
}) => {
  await page.goto("/complaint");
  await fillComplaint(page, `complaint-${randomUUID()}@example.com`);
  await page.getByRole("button", { name: SUBMIT }).click();
  await expect(
    page.getByRole("heading", { name: "Рекламацията е приета" }),
  ).toBeVisible();

  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(results.violations).toEqual([]);
});
