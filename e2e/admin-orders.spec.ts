import { randomInt, randomUUID } from "node:crypto";

import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";

import { CONSENT_WORDING } from "@/lib/consent";

import {
  SMALL_CITY,
  SMALL_CITY_OFFICE_A,
} from "../tests/support/fixture-offices";
import { TEST_ADMIN_EMAIL } from "./admin-env";
import { backdateOrderSteps, placeEcontOrder } from "./e2e-db";
import { signInAs } from "./admin-session";
import { seedCart } from "./seed-cart";

async function expectNoAxeViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();

  expect(
    violations.map((v) => `${v.id} on ${v.nodes.length}: ${v.help}`),
  ).toEqual([]);
}

async function markSent(page: Page, card: Locator, notify = true) {
  await card.getByRole("button", { name: "Изпратена" }).click();
  const dialog = page.getByRole("dialog", { name: "Сигурни ли сте?" });
  const email = dialog.getByRole("checkbox", {
    name: "Изпрати имейл на купувача",
  });
  await expect(email).toBeChecked();
  if (!notify) await email.uncheck();
  await dialog.getByRole("button", { name: "Да, изпратена е" }).click();
}

const NOT_SENT = "имейл не е пратен — изпращането не е настроено";

function badge(card: Locator, label: string) {
  return card.getByText(label, { exact: true });
}

async function placeOrder(
  page: Page,
  email: string,
  phone = `0899${randomInt(100_000, 1_000_000)}`,
) {
  await seedCart(page, {
    version: 2,
    items: [
      {
        slug: "pchelen-prashets-500g",
        name: "Пчелен прашец 500 г",
        quantity: 2,
      },
      { slug: "pchelen-prashets-1kg", name: "Пчелен прашец 1 кг", quantity: 1 },
    ],
  });
  await page.goto("/checkout");
  await page.getByLabel("Име и фамилия").fill("Админ Тестов");
  await page.getByLabel("Имейл", { exact: true }).fill(email);
  await page.getByLabel("Телефон", { exact: true }).fill(phone);
  await page
    .getByRole("checkbox", { name: CONSENT_WORDING.TERMS, exact: true })
    .check();
  await page.getByRole("radio", { name: "Еконт", exact: true }).check();
  await page.getByLabel("Град", { exact: true }).fill(SMALL_CITY);
  await page.getByRole("option", { name: SMALL_CITY, exact: true }).click();
  await page
    .getByRole("radiogroup", { name: "Офиси на Еконт" })
    .locator("label")
    .filter({ hasText: SMALL_CITY_OFFICE_A.street })
    .click();
  await page
    .getByRole("button", { name: "Поръчай с плащане при доставка" })
    .click();

  const reference = page.getByText(/^BP\d{7,}$/);
  await expect(reference).toBeVisible();
  return (await reference.textContent())!;
}

test("an order placed through checkout appears in the order list and expands in place", async ({
  page,
  context,
  isMobile,
}) => {
  test.skip(
    !isMobile,
    "Ordering is rate limited, so it is exercised in the mobile project only.",
  );

  const orderReference = await placeOrder(
    page,
    "admin.list@example.com",
    "0899555444",
  );

  await signInAs(context, TEST_ADMIN_EMAIL);
  await page.goto("/admin/orders?filter=new");

  const card = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: orderReference }) });
  await expect(card).toContainText("Админ Тестов");
  await expect(card).toContainText(SMALL_CITY);
  await expect(badge(card, "Нова")).toBeVisible();
  await expect(card.getByRole("button", { name: "Платена" })).toHaveCount(0);
  await expectNoAxeViolations(page);

  const step = page.waitForRequest(
    (request) =>
      request.method() === "POST" && request.url().includes("/admin/orders"),
  );
  await markSent(page, card);
  expect((await step).postData()).toContain('"notify":true');
  await expect(card).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Поръчки" })).toBeFocused();

  const filters = page.getByRole("navigation", {
    name: "Филтър на поръчките",
  });
  await filters.getByRole("link", { name: /^Чакат плащане/ }).click();
  await expect(page).toHaveURL("/admin/orders?filter=sent");
  await expect(badge(card, "Чака плащане")).toBeVisible();
  await expect(card).toContainText("Изпратена днес");
  await expect(card.getByRole("button", { name: "Платена" })).toBeVisible();
  await expect(card.getByRole("button", { name: "Върната" })).toBeVisible();
  await page.reload();
  await expect(badge(card, "Чака плащане")).toBeVisible();

  const details = card.locator("details");
  await expect(
    details.getByRole("link", { name: "+359899555444" }),
  ).toBeHidden();

  await card.getByText("Детайли").click();

  await expect(page).toHaveURL("/admin/orders?filter=sent");
  await expect(
    details.getByRole("listitem").filter({ hasText: " × " }),
  ).toHaveCount(2);
  await expect(details).toContainText("Пчелен прашец 500 г");
  await expect(details).toContainText("Пчелен прашец 1 кг");
  await expect(
    details.getByRole("link", { name: "+359899555444" }),
  ).toHaveAttribute("href", "tel:+359899555444");
  await expect(
    details.getByRole("link", { name: "Пиши във Viber" }),
  ).toHaveAttribute("href", "viber://chat?number=%2B359899555444");
  await expect(
    details.getByRole("link", { name: "admin.list@example.com" }),
  ).toBeVisible();
  await expect(details).toContainText(SMALL_CITY_OFFICE_A.street);
  await expect(details).toContainText("Еконт");
  await expect(details).toContainText(CONSENT_WORDING.TERMS);
  await expect(details).toContainText("Без съгласие за оферти по имейл.");

  const history = details
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "История" }) })
    .getByRole("listitem");
  await expect(history).toHaveCount(2);
  await expect(history.nth(0)).toContainText(`Получена · ${NOT_SENT}`);
  await expect(history.nth(1)).toContainText(
    `Изпратена · ${TEST_ADMIN_EMAIL} · ${NOT_SENT}`,
  );

  await expectNoAxeViolations(page);
});

test("a step the server fails to save says so, a returned parcel shows in the error colour and stays among the open orders, a stale screen is told the order changed, and a lost session goes to the login page", async ({
  page,
  context,
  isMobile,
}) => {
  test.skip(
    !isMobile,
    "Ordering is rate limited, so it is exercised in the mobile project only.",
  );

  const orderReference = await placeOrder(page, "admin.mark@example.com");
  await signInAs(context, TEST_ADMIN_EMAIL);
  await page.goto("/admin/orders");

  const cardOn = (target: Page) =>
    target
      .getByRole("article")
      .filter({ has: target.getByRole("heading", { name: orderReference }) });
  const card = cardOn(page);
  const notSaved = card
    .getByRole("status")
    .filter({ hasText: "Не е запазено. Опитайте отново." });

  await page.route("**/admin/orders*", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 500 })
      : route.continue(),
  );
  await markSent(page, card);

  await expect(notSaved).toBeVisible();
  await expect(badge(card, "Нова")).toBeVisible();

  await page.unrouteAll();
  await markSent(page, card);
  await expect(badge(card, "Чака плащане")).toBeVisible();
  await expect(notSaved).toHaveCount(0);

  await card.getByRole("button", { name: "Върната" }).click();
  await page
    .getByRole("dialog", { name: "Сигурни ли сте?" })
    .getByRole("button", { name: "Да, върната е" })
    .click();
  const returnedBadge = badge(card, "Върната — за прибиране");
  await expect(returnedBadge).toBeVisible();
  await expect
    .poll(() =>
      returnedBadge.evaluate((element) => {
        const probe = document.createElement("span");
        probe.style.color = "var(--color-error)";
        document.body.append(probe);
        const error = getComputedStyle(probe).color;
        probe.remove();
        return getComputedStyle(element).backgroundColor === error;
      }),
    )
    .toBe(true);

  await page.goto("/admin/orders?open=1");
  await expect(badge(card, "Върната — за прибиране")).toBeVisible();

  await page.goto("/admin/orders");
  const other = await context.newPage();
  await other.goto("/admin/orders");
  await cardOn(other).getByRole("button", { name: "Прибрана" }).click();
  await expect(badge(cardOn(other), "Отказана")).toBeVisible();

  await card.getByRole("button", { name: "Прибрана" }).click();
  await expect(card.getByRole("status")).toHaveText(
    "Поръчката вече е променена от друг екран.",
  );
  await expect(badge(card, "Върната — за прибиране")).toBeVisible();
  await other.close();

  await card.getByRole("button", { name: "Обнови" }).click();
  await expect(badge(card, "Отказана")).toBeVisible();

  const hideClosed = page.getByRole("checkbox", {
    name: /^Скрий приключените/,
  });
  await hideClosed.check();
  await expect(page).toHaveURL("/admin/orders?open=1");
  await expect(card).toHaveCount(0);
  await hideClosed.uncheck();
  await expect(page).toHaveURL("/admin/orders");
  await expect(badge(card, "Отказана")).toBeVisible();

  await card.getByRole("button", { name: "Върни назад" }).click();
  await page
    .getByRole("dialog", { name: "Сигурни ли сте?" })
    .getByRole("button", { name: "Да, върни" })
    .click();
  await expect(badge(card, "Върната — за прибиране")).toBeVisible();

  await context.clearCookies();
  await card.getByRole("button", { name: "Прибрана" }).click();

  await expect(page).toHaveURL("/admin/login");
  await signInAs(context, TEST_ADMIN_EMAIL);
  await page.goto("/admin/orders");
  await expect(badge(card, "Върната — за прибиране")).toBeVisible();
});

test("a step that asks first does not open its dialog while another step is still saving", async ({
  page,
  context,
}) => {
  const orderReference = placeEcontOrder(
    `admin.busy-${randomUUID()}@example.com`,
    "0888123456",
  );
  await signInAs(context, TEST_ADMIN_EMAIL);
  await page.goto("/admin/orders");

  const card = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: orderReference }) });
  await markSent(page, card);
  await expect(badge(card, "Чака плащане")).toBeVisible();

  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/admin/orders*", async (route) => {
    if (route.request().method() === "POST") await held;
    await route.continue();
  });

  const saving = page.waitForRequest(
    (request) =>
      request.method() === "POST" && request.url().includes("/admin/orders"),
  );
  await card.getByRole("button", { name: "Платена" }).click();
  await saving;

  await card.getByRole("button", { name: "Върната" }).click({ force: true });
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );
  expect(await page.getByRole("dialog").isVisible()).toBe(false);

  release();
  await expect(badge(card, "Платена")).toBeVisible();
});

test("the list shows five orders, loads five more on request, and filters always start from five", async ({
  page,
  context,
  isMobile,
}) => {
  test.skip(
    !isMobile,
    "Ordering is rate limited, so it is exercised in the mobile project only.",
  );

  await placeOrder(page, "admin.more@example.com");
  await signInAs(context, TEST_ADMIN_EMAIL);
  const references = () =>
    page.getByRole("article").getByRole("heading").allTextContents();
  const filters = page.getByRole("navigation", {
    name: "Филтър на поръчките",
  });
  const loadMore = page.getByRole("link", { name: /^Зареди още/ });
  const listed = async (shown: number) => {
    let seen = { total: -1, shown: [] as string[] };
    await expect(async () => {
      const total = Number(
        (await filters
          .getByRole("link", { name: /^Всички/ })
          .textContent())!.replace(/\D/g, ""),
      );
      seen = { total, shown: await references() };
      expect(seen.shown).toHaveLength(Math.min(total, shown));
    }).toPass();
    return seen;
  };

  await page.goto("/admin/orders");
  const first = await listed(5);

  if (first.total > 5) {
    await loadMore.click();
    await expect(page).toHaveURL("/admin/orders?shown=10");
    const more = await listed(10);
    const offset = more.shown.indexOf(first.shown[0]);
    expect(offset).toBeGreaterThanOrEqual(0);
    expect(offset).toBeLessThanOrEqual(5);
    expect(more.shown.slice(offset, offset + 5)).toEqual(first.shown);
  } else {
    await expect(loadMore).toHaveCount(0);
  }

  await page.goto("/admin/orders?shown=9999");
  await listed(100);
  await expect(loadMore).toHaveCount(0);

  for (const href of await filters
    .getByRole("link")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")))) {
    expect(href).not.toContain("shown=");
  }
});

test("undo and cancel ask first, naming the order and what will change, and undo still works a month later", async ({
  page,
  context,
  isMobile,
}) => {
  test.skip(
    !isMobile,
    "Ordering is rate limited, so it is exercised in the mobile project only.",
  );

  const orderReference = await placeOrder(page, "admin.undo@example.com");
  await signInAs(context, TEST_ADMIN_EMAIL);
  await page.goto("/admin/orders");
  const card = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: orderReference }) });

  const step = page.waitForRequest(
    (request) =>
      request.method() === "POST" && request.url().includes("/admin/orders"),
  );
  await markSent(page, card, false);
  expect((await step).postData()).toContain('"notify":false');
  await card.getByRole("button", { name: "Платена" }).click();
  await expect(badge(card, "Платена")).toBeVisible();
  const undo = card.getByRole("button", { name: "Върни назад" });
  await expect(undo).toBeVisible();

  backdateOrderSteps(orderReference, 30 * 24);
  await page.reload();

  const dialog = page.getByRole("dialog", { name: "Сигурни ли сте?" });
  await undo.click();
  await expect(dialog).toContainText(
    `Поръчка ${orderReference} на Админ Тестов ще се върне от „Платена“ на „Чака плащане“.`,
  );
  await expect(dialog.getByRole("button", { name: "Отказ" })).toBeFocused();

  await dialog.getByRole("button", { name: "Отказ" }).click();
  await expect(dialog).toBeHidden();
  await expect(undo).toBeFocused();
  await expect(badge(card, "Платена")).toBeVisible();

  await undo.click();
  await dialog.getByRole("button", { name: "Да, върни" }).click();
  await expect(badge(card, "Чака плащане")).toBeVisible();
  await expect(card).toContainText(/Изпратена преди \d+ дни/);

  await undo.click();
  await dialog.getByRole("button", { name: "Да, върни" }).click();
  await expect(badge(card, "Нова")).toBeVisible();

  await card.getByRole("button", { name: "Откажи" }).click();
  await expect(dialog).toContainText(
    `Поръчка ${orderReference} на Админ Тестов ще бъде отказана и няма да се изпраща.`,
  );
  await expect(
    dialog.getByRole("checkbox", { name: "Изпрати имейл на купувача" }),
  ).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(badge(card, "Нова")).toBeVisible();

  await page.reload();
  await card.getByText("Детайли").click();
  const sentLine = card
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "История" }) })
    .getByRole("listitem")
    .filter({ hasText: /^.* · Изпратена/ });
  await expect(sentLine).toHaveCount(1);
  expect(await sentLine.textContent()).not.toContain("имейл");
});

test("the dialog focuses Отказ on a card that arrived through a filter rather than with the page", async ({
  page,
  context,
}) => {
  const reference = placeEcontOrder(
    `focus-${randomUUID()}@example.com`,
    "0888123456",
  );

  await signInAs(context, TEST_ADMIN_EMAIL);
  await page.goto("/admin/orders?filter=sent");
  await page
    .getByRole("navigation", { name: "Филтър на поръчките" })
    .getByRole("link", { name: /^Нови/ })
    .click();
  await expect(page).toHaveURL("/admin/orders?filter=new");

  const card = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: reference }) });
  await card.getByRole("button", { name: "Откажи" }).click();

  const dialog = page.getByRole("dialog", { name: "Сигурни ли сте?" });
  await expect(dialog.getByRole("button", { name: "Отказ" })).toBeFocused();
  await page.keyboard.press("Escape");
});

test("an order has no page of its own any more, so its old address is the 404 page", async ({
  page,
  context,
}) => {
  await signInAs(context, TEST_ADMIN_EMAIL);

  const response = await page.goto("/admin/orders/BP000000");

  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole("heading", { level: 1, name: "Страницата не е намерена" }),
  ).toBeVisible();
});

test("two orders from one email within a day each name the other as a possible duplicate", async ({
  page,
  context,
}) => {
  const email = `dup-${randomUUID()}@example.com`;
  const first = placeEcontOrder(email, "0888123456");
  const second = placeEcontOrder(email, "0888123456");
  const alone = placeEcontOrder(
    `alone-${randomUUID()}@example.com`,
    "0888123456",
  );

  await signInAs(context, TEST_ADMIN_EMAIL);
  await page.goto("/admin/orders?filter=new&shown=100");

  const card = (reference: string) =>
    page
      .getByRole("article")
      .filter({ has: page.getByRole("heading", { name: reference }) });
  const flag = (reference: string) =>
    card(reference).getByText(/^Възможен дубликат на/);

  await expect(flag(first)).toHaveText(`Възможен дубликат на ${second}`);
  await expect(flag(second)).toHaveText(`Възможен дубликат на ${first}`);
  await expect(card(alone)).toBeVisible();
  await expect(flag(alone)).toHaveCount(0);
  await expectNoAxeViolations(page);
});

test("a search by phone finds the order, survives a reload, and clearing it brings back the list", async ({
  page,
  context,
}) => {
  const phone = `0899${randomInt(100_000, 1_000_000)}`;
  const reference = placeEcontOrder(
    `admin.search-${randomUUID()}@example.com`,
    phone,
  );
  await signInAs(context, TEST_ADMIN_EMAIL);
  await page.goto("/admin/orders");

  const search = page.getByRole("searchbox", {
    name: "Търсене по номер, телефон или имейл",
  });
  const cards = page
    .getByRole("region", { name: "Поръчки" })
    .getByRole("article");
  const found = page.getByText("Намерени: 1.", { exact: false });

  await search.fill(`+359 ${phone.slice(1, 4)} ${phone.slice(4)}`);
  await search.press("Enter");

  await expect(page).toHaveURL(/[?&]q=/);
  await expect(found).toBeVisible();
  await expect(cards).toHaveCount(1);
  await expect(
    cards.getByRole("heading", { name: reference, exact: true }),
  ).toBeVisible();
  await expectNoAxeViolations(page);

  await page.reload();
  await expect(cards).toHaveCount(1);
  await expect(search).toHaveValue(`+359${phone.slice(1)}`);

  await page.getByRole("link", { name: "Изчисти търсенето" }).click();
  await expect(page).toHaveURL("/admin/orders");
  await expect(search).toHaveValue("");
  await expect(found).toHaveCount(0);

  await search.fill("Иван");
  await search.press("Enter");
  await expect(
    page.getByText("Въведете номер на поръчка (BP…), телефон или имейл."),
  ).toBeVisible();
  await expect(cards).toHaveCount(0);
  await expect(page.getByText("Няма поръчки за това търсене.")).toHaveCount(0);
  await expectNoAxeViolations(page);

  await search.fill(`0899${randomInt(100_000, 1_000_000)}`);
  await search.press("Enter");
  await expect(
    page.getByText("Няма поръчки за това търсене.", { exact: true }),
  ).toBeVisible();
  await expectNoAxeViolations(page);
});

test("an edit that takes an order out of the search results leaves focus on the list", async ({
  page,
  context,
}) => {
  const phone = `0899${randomInt(100_000, 1_000_000)}`;
  const reference = placeEcontOrder(
    `admin.search-edit-${randomUUID()}@example.com`,
    phone,
  );
  await signInAs(context, TEST_ADMIN_EMAIL);
  await page.goto(`/admin/orders?q=${phone}`);

  const card = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: reference }) });
  await card.getByRole("button", { name: "Редакция" }).click();
  const form = card.getByRole("form", { name: `Редакция на ${reference}` });
  await form
    .getByLabel("Телефон", { exact: true })
    .fill(`0898${randomInt(100_000, 1_000_000)}`);
  await form.getByRole("button", { name: "Запази промените" }).first().click();
  await page
    .getByRole("dialog", { name: "Сигурни ли сте?" })
    .getByRole("button", { name: "Да, запази" })
    .click();

  await expect(card).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Поръчки" })).toBeFocused();
});
