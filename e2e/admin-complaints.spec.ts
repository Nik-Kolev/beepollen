import { randomUUID } from "node:crypto";

import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { TEST_ADMIN_EMAIL } from "./admin-env";
import { signInAs } from "./admin-session";

test.beforeEach(async ({ page }) => {
  const octet = () => Math.floor(Math.random() * 254) + 1;
  await page.setExtraHTTPHeaders({
    "x-real-ip": `198.18.${octet()}.${octet()}`,
  });
});

test("an anonymous visitor to the complaint register is sent to the login page", async ({
  page,
}) => {
  await page.goto("/admin/complaints");

  await expect(page).toHaveURL("/admin/login?next=%2Fadmin%2Fcomplaints");
});

test("a filed complaint reaches the register, and upholding it records the decision", async ({
  page,
  context,
}) => {
  await page.goto("/complaint");
  await page.getByRole("radio", { name: "Пчелен прашец 500 г" }).check();
  await page.getByLabel("Име и фамилия").fill("Иван Иванов");
  await page.getByLabel("Телефон", { exact: true }).fill("0888 123 456");
  await page
    .getByLabel("Имейл", { exact: true })
    .fill(`admin-complaint-${randomUUID()}@example.com`);
  await page.getByLabel("Адрес за връзка").fill("гр. Попово, ул. Липа 1");
  await page
    .getByLabel("Какво не е наред")
    .fill("Пакетът пристигна разкъсан и прашецът беше влажен.");
  await page.getByRole("radio", { name: "Замяна със същата стока" }).check();
  await page.getByRole("button", { name: "Подавам рекламацията" }).click();
  await expect(
    page.getByRole("heading", { name: "Рекламацията е приета" }),
  ).toBeVisible();

  const number = await page
    .getByRole("main")
    .locator("dl dd")
    .first()
    .textContent();
  expect(number).toMatch(/^№ \d+$/);

  await signInAs(context, TEST_ADMIN_EMAIL);
  await page.goto("/admin/complaints");

  const card = page.getByRole("article", { name: `Рекламация ${number}` });
  await expect(card).toContainText("Нова");
  await expect(card).toContainText("Замяна със същата стока");
  await expect(card).toContainText("Пакетът пристигна разкъсан");

  await card.getByRole("radio", { name: "Уважавам" }).check();
  await card
    .getByLabel("Как е решена или защо е отказана")
    .fill("Заменихме пакета с нов.");
  await card
    .getByRole("button", { name: "Запиши и прати на купувача" })
    .click();

  await expect(card).toContainText("Уважена");
  await expect(card).toContainText("Заменихме пакета с нов.");
  await expect(card).toContainText(TEST_ADMIN_EMAIL);
  await expect(card.getByRole("radio", { name: "Уважавам" })).toHaveCount(0);
  await expect(card.locator('[tabindex="-1"]')).toBeFocused();
});

test("a decision without a reason is refused and names the field", async ({
  page,
  context,
}) => {
  await page.goto("/complaint");
  await page.getByRole("radio", { name: "Пчелен прашец 500 г" }).check();
  await page.getByLabel("Име и фамилия").fill("Мария Петрова");
  await page.getByLabel("Телефон", { exact: true }).fill("0899 765 432");
  await page
    .getByLabel("Имейл", { exact: true })
    .fill(`admin-complaint-${randomUUID()}@example.com`);
  await page.getByLabel("Адрес за връзка").fill("гр. Попово, ул. Липа 2");
  await page
    .getByLabel("Какво не е наред")
    .fill("Прашецът има странна миризма.");
  await page.getByRole("radio", { name: "Връщане на стоката" }).check();
  await page.getByRole("button", { name: "Подавам рекламацията" }).click();
  await expect(
    page.getByRole("heading", { name: "Рекламацията е приета" }),
  ).toBeVisible();
  const number = await page
    .getByRole("main")
    .locator("dl dd")
    .first()
    .textContent();

  await signInAs(context, TEST_ADMIN_EMAIL);
  await page.goto("/admin/complaints");
  const card = page.getByRole("article", { name: `Рекламация ${number}` });
  await card.getByRole("radio", { name: "Отказвам" }).check();
  await card
    .getByRole("button", { name: "Запиши и прати на купувача" })
    .click();

  const resolution = card.getByLabel("Как е решена или защо е отказана");
  await expect(resolution).toHaveAttribute("aria-invalid", "true");
  await expect(resolution).toBeFocused();
  await expect(card).toContainText("Нова");
});

test("a complaint taken by phone is entered by the admin and joins the register under its channel", async ({
  page,
  context,
}) => {
  await signInAs(context, TEST_ADMIN_EMAIL);
  await page.goto("/admin/complaints");

  await page
    .getByText("Впишете рекламация, подадена по телефона или по имейл")
    .click();
  await page.getByRole("radio", { name: "По телефона" }).check();
  await page
    .getByLabel("Стока", { exact: true })
    .selectOption({ label: "Пчелен прашец 500 г" });
  const name = `Петър ${randomUUID().slice(0, 6)}`;
  await page.getByLabel("Име и фамилия").fill(name);
  await page.getByLabel("Телефон", { exact: true }).fill("0877 123 456");
  await page.getByLabel("Адрес за връзка").fill("с. Ковачевец");
  await page
    .getByLabel("Какво не е наред")
    .fill("Обади се, пакетът бил отворен.");
  await page.getByRole("radio", { name: "Връщане на стоката" }).check();
  await page.getByRole("button", { name: "Впиши в регистъра" }).click();

  const notice = page.getByRole("status").filter({ hasText: "Вписана под" });
  await expect(notice).toBeFocused();
  await expect(notice).toContainText("Разпечатайте документа");
  const number = (await notice.textContent())?.match(/№ \d+/)?.[0];

  const card = page.getByRole("article", { name: `Рекламация ${number}` });
  await expect(card).toContainText(name);
  await expect(card).toContainText(
    `по телефона, вписана от ${TEST_ADMIN_EMAIL}`,
  );
  await expect(page.getByLabel("Име и фамилия")).toHaveValue("");

  await card.getByRole("link", { name: "Документ за печат" }).click();
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: `Документ за приета рекламация ${number}`,
    }),
  ).toBeVisible();
  await expect(page.getByRole("main")).toContainText(/Приел.+, по телефона/);
  await expect(page.getByRole("button", { name: "Принтирай" })).toBeVisible();
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations).toEqual([]);
});

test("an anonymous visitor to a complaint's print view is sent to the login page", async ({
  page,
}) => {
  await page.goto("/admin/complaints/1");

  await expect(page).toHaveURL("/admin/login?next=%2Fadmin%2Fcomplaints%2F1");
});
