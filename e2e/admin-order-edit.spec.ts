import { randomUUID } from "node:crypto";

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import { CARRIER_ERROR } from "@/lib/checkout-messages";

import { TEST_ADMIN_EMAIL } from "./admin-env";
import { signInAs } from "./admin-session";
import {
  SMALL_CITY,
  SMALL_CITY_OFFICE_A,
  SPEEDY_CITY,
  SPEEDY_OFFICE_B,
} from "../tests/support/fixture-offices";
import {
  closeOrderOffice,
  editEvents,
  placeEcontOrder,
  placeLocalOrder,
  renameOrderContact,
} from "./e2e-db";

const PHONE_CHANGED = "Телефонът е сменен от +359888123456 на +359899111222.";

async function expectNoAxeViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  expect(
    violations.map((v) => `${v.id} on ${v.nodes.length}: ${v.help}`),
  ).toEqual([]);
}

async function openEdit(page: Page, reference: string) {
  await page.goto("/admin/orders?filter=new");
  const card = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: reference }) });
  await card.getByRole("button", { name: "Редакция" }).click();
  const form = card.getByRole("form", { name: `Редакция на ${reference}` });
  await expect(form.getByLabel("Име", { exact: true })).toBeFocused();
  await expect(form.getByText("Избран офис")).toBeVisible();
  return { card, form };
}

test.beforeEach(async ({ context }) => {
  await signInAs(context, TEST_ADMIN_EMAIL);
});

test("a corrected phone is confirmed from → to, saved, and listed in the history without an email when the box is unticked", async ({
  page,
}) => {
  const reference = placeEcontOrder(
    `edit-${randomUUID()}@example.com`,
    "0888123456",
  );
  const { card, form } = await openEdit(page, reference);
  await expectNoAxeViolations(page);

  await form.getByLabel("Телефон", { exact: true }).fill("0899 111 222");
  await form.getByRole("button", { name: "Запази промените" }).first().click();

  const dialog = page.getByRole("dialog", { name: "Сигурни ли сте?" });
  await expect(dialog.getByRole("button", { name: "Отказ" })).toBeFocused();
  await expect(dialog.getByRole("listitem")).toHaveText([PHONE_CHANGED]);
  await expectNoAxeViolations(page);
  const email = dialog.getByRole("checkbox", {
    name: "Изпрати обновен имейл на купувача",
  });
  await expect(email).toBeChecked();
  await email.uncheck();
  await dialog.getByRole("button", { name: "Да, запази" }).click();

  await expect(card.getByRole("button", { name: "Редакция" })).toBeFocused();
  await card.getByText("Детайли").click();
  await expect(
    card.getByRole("link", { name: "+359899111222", exact: true }),
  ).toBeVisible();
  await expect(card.getByText(PHONE_CHANGED, { exact: true })).toBeVisible();

  const second = await openEdit(page, reference);
  await second.form
    .getByLabel("Име", { exact: true })
    .fill("Отказ Тестов-Петров");
  await second.form
    .getByRole("button", { name: "Запази промените" })
    .first()
    .click();
  await dialog.getByRole("button", { name: "Да, запази" }).click();

  await expect
    .poll(() => editEvents(reference))
    .toEqual([{ emailStatus: null }, { emailStatus: "SKIPPED" }]);
});

test("an unsent order whose office Econt no longer lists says so on its card and in its edit form, and still saves a phone fix", async ({
  page,
}) => {
  const reference = placeEcontOrder(
    `edit-${randomUUID()}@example.com`,
    "0888123456",
  );
  closeOrderOffice(reference);

  await page.goto("/admin/orders?filter=new");
  const card = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: reference }) });
  const closed = card.getByText("Офисът е закрит — обадете се на купувача", {
    exact: true,
  });
  await expect(closed).toBeVisible();

  await card.getByRole("button", { name: "Редакция" }).click();
  const form = card.getByRole("form", { name: `Редакция на ${reference}` });
  const noteText = `Сегашният офис — ${SMALL_CITY}, офис ${SMALL_CITY}, ${SMALL_CITY_OFFICE_A.street} — вече не е в списъка на Еконт. Ако не изберете друг, поръчката остава с него.`;
  await expect(form.getByText(noteText, { exact: true })).toBeVisible();
  await expect(
    form.getByRole("button", { name: `Промени града ${SMALL_CITY}` }),
  ).toHaveAccessibleDescription(noteText);
  await expectNoAxeViolations(page);

  await form.getByLabel("Телефон", { exact: true }).fill("0899 111 222");
  await form.getByRole("button", { name: "Запази промените" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Сигурни ли сте?" });
  await expect(dialog.getByRole("listitem")).toHaveText([PHONE_CHANGED]);
  await dialog.getByRole("button", { name: "Да, запази" }).click();

  await expect(card.getByRole("button", { name: "Редакция" })).toBeFocused();
  await expect(closed).toBeVisible();
});

test("an order whose whole city is gone starts its office choice from the city, and choosing a listed office clears the warning", async ({
  page,
}) => {
  const reference = placeEcontOrder(
    `edit-${randomUUID()}@example.com`,
    "0888123456",
  );
  const goneCity = "Закрито село";
  closeOrderOffice(reference, goneCity);

  await page.goto("/admin/orders?filter=new");
  const card = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: reference }) });
  const closed = card.getByText("Офисът е закрит — обадете се на купувача", {
    exact: true,
  });
  await expect(closed).toBeVisible();

  await card.getByRole("button", { name: "Редакция" }).click();
  const form = card.getByRole("form", { name: `Редакция на ${reference}` });
  const noteText = `Сегашният офис — ${goneCity}, офис ${goneCity}, ${SMALL_CITY_OFFICE_A.street} — вече не е в списъка на Еконт. Ако не изберете друг, поръчката остава с него.`;
  const note = form.getByText(noteText, { exact: true });
  await expect(note).toBeVisible();
  const city = form.getByLabel("Град", { exact: true });
  await expect(city).toHaveValue("");
  await expect(city).toHaveAccessibleDescription(noteText);
  expect(await form.getByText("Няма офис с това име.").count()).toBe(0);

  await city.fill(SMALL_CITY);
  await form.getByRole("option", { name: SMALL_CITY, exact: true }).click();
  await form
    .getByRole("radiogroup", { name: "Офиси на Еконт" })
    .locator("label")
    .filter({ hasText: SMALL_CITY_OFFICE_A.street })
    .click();
  await expect(note).toHaveCount(0);
  await form.getByRole("button", { name: "Запази промените" }).first().click();
  await page
    .getByRole("dialog", { name: "Сигурни ли сте?" })
    .getByRole("button", { name: "Да, запази" })
    .click();

  await expect(closed).toHaveCount(0);
  await card.getByRole("button", { name: "Редакция" }).click();
  await expect(form.getByText("Избран офис", { exact: true })).toBeVisible();
  expect(await note.count()).toBe(0);
});

test("an Econt order is moved to a Speedy office: the switch clears the office and the card then names Speedy", async ({
  page,
}) => {
  const reference = placeEcontOrder(
    `edit-${randomUUID()}@example.com`,
    "0888123456",
  );
  const { card, form } = await openEdit(page, reference);

  const econt = form.getByRole("radio", { name: "Еконт", exact: true });
  await expect(econt).toBeChecked();

  await form.getByRole("radio", { name: "Спиди", exact: true }).check();
  await expect(form.getByText("Избран офис")).toHaveCount(0);
  const city = form.getByLabel("Град", { exact: true });
  await expect(city).toHaveValue("");

  await city.fill(SPEEDY_CITY);
  await form.getByRole("option", { name: SPEEDY_CITY, exact: true }).click();
  await form
    .getByRole("radiogroup", { name: "Офиси на Спиди" })
    .locator("label")
    .filter({ hasText: SPEEDY_OFFICE_B.street })
    .click();
  await form.getByRole("button", { name: "Запази промените" }).first().click();

  const dialog = page.getByRole("dialog", { name: "Сигурни ли сте?" });
  await expect(dialog.getByRole("listitem")).toHaveText([
    `Доставката е сменена от ${SMALL_CITY}, офис ${SMALL_CITY}, ${SMALL_CITY_OFFICE_A.street} на ${SPEEDY_CITY}, офис Гарата, ${SPEEDY_OFFICE_B.street}.`,
  ]);
  await dialog.getByRole("button", { name: "Да, запази" }).click();

  await expect(card.getByRole("button", { name: "Редакция" })).toBeFocused();
  await card.getByText("Детайли").click();
  const delivery = card
    .getByRole("heading", { name: "Доставка", exact: true })
    .locator("xpath=..");
  await expect(delivery).toContainText(`${SPEEDY_CITY}, офис Гарата`);
  await expect(delivery).toContainText(`Спиди, офис ${SPEEDY_OFFICE_B.code}`);
});

test("a Попово order moved to a courier must name the courier before its office", async ({
  page,
}) => {
  const reference = placeLocalOrder(
    `edit-${randomUUID()}@example.com`,
    "0888123456",
  );
  await page.goto("/admin/orders?filter=new");
  const card = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: reference }) });
  await card.getByRole("button", { name: "Редакция" }).click();
  const form = card.getByRole("form", { name: `Редакция на ${reference}` });

  await form.getByLabel(/Доставка на ръка/).uncheck();
  const econt = form.getByRole("radio", { name: "Еконт", exact: true });
  await expect(econt).not.toBeChecked();
  await expect(form.getByLabel("Град", { exact: true })).toHaveCount(0);

  await form.getByRole("button", { name: "Запази промените" }).first().click();

  await expect(econt).toHaveAttribute("aria-invalid", "true");
  await expect(econt).toHaveAccessibleDescription(CARRIER_ERROR);

  await form.getByRole("radio", { name: "Спиди", exact: true }).check();
  await expect(form.getByText(CARRIER_ERROR)).toHaveCount(0);
  await expect(form.getByLabel("Град", { exact: true })).toBeVisible();
});

test("switching a closed-office order to another courier and back brings its office and warning back", async ({
  page,
}) => {
  const reference = placeEcontOrder(
    `edit-${randomUUID()}@example.com`,
    "0888123456",
  );
  closeOrderOffice(reference);
  await page.goto("/admin/orders?filter=new");
  const card = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: reference }) });
  await card.getByRole("button", { name: "Редакция" }).click();
  const form = card.getByRole("form", { name: `Редакция на ${reference}` });
  const note = form.getByText(/вече не е в списъка на Еконт/);
  await expect(note).toBeVisible();

  await form.getByRole("radio", { name: "Спиди", exact: true }).check();
  await expect(note).toHaveCount(0);

  await form.getByRole("radio", { name: "Еконт", exact: true }).check();
  await expect(note).toBeVisible();
  await expect(
    form.getByRole("button", { name: `Промени града ${SMALL_CITY}` }),
  ).toBeVisible();

  await form.getByLabel("Телефон", { exact: true }).fill("0899 111 222");
  await form.getByRole("button", { name: "Запази промените" }).first().click();
  await expect(
    page.getByRole("dialog", { name: "Сигурни ли сте?" }).getByRole("listitem"),
  ).toHaveText([PHONE_CHANGED]);
});

test("a refused value is announced, focused and described by its error", async ({
  page,
}) => {
  const reference = placeEcontOrder(
    `edit-${randomUUID()}@example.com`,
    "0888123456",
  );
  const { form } = await openEdit(page, reference);
  const phone = form.getByLabel("Телефон", { exact: true });

  await phone.fill("12345");
  await form.getByRole("button", { name: "Запази промените" }).first().click();

  await expect(form.getByRole("status")).toHaveText(
    "Поправете отбелязаните полета.",
  );
  await expect(phone).toBeFocused();
  await expect(phone).toHaveAccessibleDescription(
    "Въведете български телефонен номер, например 0888 123 456.",
  );
  await expectNoAxeViolations(page);

  await phone.fill("0899111222");
  await expect(phone).not.toHaveAttribute("aria-invalid");
});

test("an order changed on another screen is refused as stale, and Обнови brings its current values", async ({
  page,
}) => {
  const reference = placeEcontOrder(
    `edit-${randomUUID()}@example.com`,
    "0888123456",
  );
  const other = placeEcontOrder(
    `edit-${randomUUID()}@example.com`,
    "0888123456",
  );
  const { card, form } = await openEdit(page, reference);
  renameOrderContact(reference, "Мария Иванова");
  const otherCard = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: other }) });
  await otherCard.getByRole("button", { name: "Откажи" }).click();
  await page
    .getByRole("dialog", { name: "Сигурни ли сте?" })
    .getByRole("button", { name: "Да, откажи" })
    .click();
  await expect(otherCard).toHaveCount(0);
  await expect(card.getByText("Мария Иванова").first()).toBeVisible();

  await form.getByLabel("Телефон", { exact: true }).fill("0899111222");
  await form.getByRole("button", { name: "Запази промените" }).first().click();

  await expect(form.getByRole("status")).toHaveText(
    "Поръчката вече е променена от друг екран.",
  );
  await form.getByRole("button", { name: "Обнови" }).click();
  await expect(card.getByRole("button", { name: "Редакция" })).toBeFocused();
  await expect(card.getByText("Мария Иванова").first()).toBeVisible();
  expect(editEvents(reference)).toEqual([]);
});

test("switching to Попово changes only the delivery, not the price or total, and unticking it again restores the order's office", async ({
  page,
}) => {
  const reference = placeEcontOrder(
    `edit-${randomUUID()}@example.com`,
    "0888123456",
  );
  const { card, form } = await openEdit(page, reference);
  const popovo = form.getByRole("checkbox", {
    name: "Доставка на ръка в гр. Попово",
  });

  await popovo.check();
  await popovo.uncheck();
  await expect(form.getByText("Избран офис")).toBeVisible();
  await form.getByRole("button", { name: "Запази промените" }).first().click();
  await expect(form.getByText("Няма промени за запазване.")).toBeVisible();

  await popovo.check();
  await form.getByRole("button", { name: "Запази промените" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Сигурни ли сте?" });
  await expect(dialog.getByText(/ на Попово — на ръка\.$/)).toBeVisible();
  await expect(dialog.getByRole("listitem")).toHaveCount(1);
  await dialog.getByRole("button", { name: "Да, запази" }).click();

  await expect(card.getByText(/Попово — на ръка/).first()).toBeVisible();
  await expect(
    card.getByRole("button", { name: "Предадена и платена" }),
  ).toBeVisible();
});

test("a sent order offers no edit", async ({ page }) => {
  const reference = placeEcontOrder(
    `edit-${randomUUID()}@example.com`,
    "0888123456",
  );
  await page.goto("/admin/orders?filter=new");
  const card = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: reference }) });
  await card.getByRole("button", { name: "Изпратена" }).click();
  await page
    .getByRole("dialog", { name: "Сигурни ли сте?" })
    .getByRole("button", { name: "Да, изпратена е" })
    .click();
  await expect(card).toHaveCount(0);

  await page.goto("/admin/orders?filter=sent");
  const sent = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: reference }) });
  await expect(sent.getByRole("button", { name: "Платена" })).toBeVisible();
  await expect(sent.getByRole("button", { name: "Редакция" })).toHaveCount(0);
});

test("a raised quantity and an added product are confirmed line by line and saved", async ({
  page,
}) => {
  const reference = placeEcontOrder(
    `edit-${randomUUID()}@example.com`,
    "0888123456",
  );
  const { card, form } = await openEdit(page, reference);

  await form.getByLabel("Брой за продукт 1").fill("2");
  await form.getByRole("button", { name: "Добави продукт" }).click();
  await expect(form.getByLabel("Продукт 2", { exact: true })).toBeFocused();
  await expect(
    form.getByRole("button", { name: "Добави продукт" }),
  ).toHaveCount(0);
  await expectNoAxeViolations(page);
  await form.getByRole("button", { name: "Запази промените" }).first().click();

  const dialog = page.getByRole("dialog", { name: "Сигурни ли сте?" });
  await expect(dialog.getByRole("listitem")).toHaveText([
    "Пчелен прашец 500 г: количеството е сменено от 1 на 2 бр.",
    "Добавен продукт: Пчелен прашец 1 кг, 1 бр.",
    /^Общата сума е сменена от /,
  ]);
  await dialog.getByRole("button", { name: "Да, запази" }).click();

  await expect(card.getByRole("button", { name: "Редакция" })).toBeFocused();
  await card.getByText("Детайли").click();
  await expect(
    card.getByText("Добавен продукт: Пчелен прашец 1 кг, 1 бр.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    card.getByText("Пчелен прашец 1 кг 1 бр. × 45,90 €", { exact: true }),
  ).toBeVisible();
});

test("removing a row hands focus to the row left, and the last row cannot be removed", async ({
  page,
}) => {
  const reference = placeEcontOrder(
    `edit-${randomUUID()}@example.com`,
    "0888123456",
  );
  const { form } = await openEdit(page, reference);

  await form.getByRole("button", { name: "Добави продукт" }).click();
  await form.getByRole("button", { name: "Махни продукт 2" }).click();
  await expect(form.getByLabel("Продукт 1", { exact: true })).toBeFocused();

  const last = form.getByRole("button", { name: "Махни продукт 1" });
  await expect(last).toHaveAttribute("aria-disabled", "true");
  await last.click({ force: true });
  await expect(form.getByLabel("Продукт 1", { exact: true })).toBeVisible();
});

test("a quantity outside 1–99 is refused and described by its error", async ({
  page,
}) => {
  const reference = placeEcontOrder(
    `edit-${randomUUID()}@example.com`,
    "0888123456",
  );
  const { form } = await openEdit(page, reference);
  const quantity = form.getByLabel("Брой за продукт 1");

  await quantity.fill("100");
  await form.getByRole("button", { name: "Запази промените" }).first().click();

  await expect(form.getByRole("status")).toHaveText(
    "Поправете отбелязаните полета.",
  );
  await expect(quantity).toHaveAccessibleDescription(
    "Въведете брой от 1 до 99 за всеки продукт.",
  );
  await quantity.fill("3");
  await expect(quantity).not.toHaveAttribute("aria-invalid");
});

test("only the row with a wrong quantity is marked, and editing another row leaves the mark", async ({
  page,
}) => {
  const reference = placeEcontOrder(
    `edit-${randomUUID()}@example.com`,
    "0888123456",
  );
  const { form } = await openEdit(page, reference);
  await form.getByRole("button", { name: "Добави продукт" }).click();
  const first = form.getByLabel("Брой за продукт 1");
  const second = form.getByLabel("Брой за продукт 2");

  await second.fill("100");
  await form.getByRole("button", { name: "Запази промените" }).first().click();

  await expect(second).toHaveAttribute("aria-invalid", "true");
  await expect(second).toBeFocused();
  await expect(first).not.toHaveAttribute("aria-invalid");
  await first.fill("2");
  await expect(second).toHaveAttribute("aria-invalid", "true");
});
