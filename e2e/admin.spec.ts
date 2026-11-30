import { expect, test } from "@playwright/test";

import { TEST_ADMIN_EMAIL } from "./admin-env";
import { signInAs } from "./admin-session";

const loginFor = (path: string) =>
  `/admin/login?next=${encodeURIComponent(path)}`;

test("an anonymous visitor to /admin is sent to the login page", async ({
  page,
}) => {
  await page.goto("/admin");

  await expect(page).toHaveURL(loginFor("/admin/orders"));
  await expect(
    page.getByRole("button", { name: "Вход с Google" }),
  ).toBeVisible();
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
});

for (const [name, path] of [
  ["the order list", "/admin/orders"],
  ["the statistics page", "/admin/analytics"],
] as const) {
  test(`an anonymous visitor to ${name} is sent to the login page, which will return there`, async ({
    page,
  }) => {
    await page.goto(path);

    await expect(page).toHaveURL(loginFor(path));
    await expect(page.locator('input[name="next"]')).toHaveValue(path);
  });
}

test("signing in from a login link asks Auth.js to return to the page it names", async ({
  page,
  context,
}) => {
  await page.route("https://accounts.google.com/**", (route) => route.abort());
  await page.goto("/admin/products");

  await page.getByRole("button", { name: "Вход с Google" }).click();

  await expect
    .poll(async () => {
      const cookies = await context.cookies();
      const value = cookies.find(({ name }) =>
        name.endsWith("authjs.callback-url"),
      )?.value;
      return value && decodeURIComponent(value);
    })
    .toMatch(/\/admin\/products$/);
});

test("a signed-in admin following a login link is sent on to the page it names", async ({
  page,
  context,
}) => {
  await signInAs(context, TEST_ADMIN_EMAIL);

  await page.goto(loginFor("/admin/products"));

  await expect(page).toHaveURL("/admin/products");
});

test("a login link naming a page outside the admin returns to the admin instead", async ({
  page,
  context,
}) => {
  await page.goto("/admin/login?next=https%3A%2F%2Fevil.example%2Fadmin");
  await expect(page.locator('input[name="next"]')).toHaveValue("/admin");

  await signInAs(context, TEST_ADMIN_EMAIL);
  await page.goto("/admin/login?next=%2F%2Fevil.example%2Fadmin");

  await expect(page).toHaveURL("/admin/orders");
});

test("a session cookie signed with another secret is treated as no session", async ({
  page,
  context,
}) => {
  await signInAs(context, TEST_ADMIN_EMAIL, "a-secret-this-server-never-had");

  await page.goto("/admin");

  await expect(page).toHaveURL(loginFor("/admin/orders"));
  await expect(
    page.getByRole("button", { name: "Вход с Google" }),
  ).toBeVisible();
});

test("an allowed admin opening /admin lands on the order list", async ({
  page,
  context,
}) => {
  await signInAs(context, TEST_ADMIN_EMAIL);

  await page.goto("/admin");

  await expect(page).toHaveURL("/admin/orders");
  await expect(
    page.getByRole("heading", { level: 1, name: "Поръчки" }),
  ).toBeVisible();
  await expect(page.getByText(TEST_ADMIN_EMAIL, { exact: true })).toBeVisible();
});

test("the admin pages render without the shop's header and footer", async ({
  page,
  context,
}) => {
  await page.goto("/admin/login");
  await expect(page.getByRole("main")).toHaveCount(1);
  await expect(page.getByRole("banner")).toHaveCount(0);
  await expect(page.getByRole("contentinfo")).toHaveCount(0);

  await signInAs(context, TEST_ADMIN_EMAIL);
  await page.goto("/admin/orders");
  await expect(
    page.getByRole("heading", { level: 1, name: "Поръчки" }),
  ).toBeVisible();
  await expect(page.getByRole("banner")).toHaveCount(0);
  await expect(page.getByRole("contentinfo")).toHaveCount(0);
});

test("the allowlist match ignores the address's case", async ({
  page,
  context,
}) => {
  await signInAs(context, TEST_ADMIN_EMAIL.toUpperCase());

  await page.goto("/admin/orders");

  await expect(
    page.getByRole("heading", { level: 1, name: "Поръчки" }),
  ).toBeVisible();
});

test("an allowed admin opening the login page is sent on to the order list", async ({
  page,
  context,
}) => {
  await signInAs(context, TEST_ADMIN_EMAIL);

  await page.goto("/admin/login");

  await expect(page).toHaveURL("/admin/orders");
});

test("the shop shows a signed-in admin a bar linking to the admin, and the admin links back to the shop", async ({
  page,
  context,
}) => {
  await signInAs(context, TEST_ADMIN_EMAIL);
  await page.goto("/");

  const bar = page.getByRole("navigation", { name: "Админ" });
  await bar.getByRole("link", { name: "Админ панел", exact: true }).click();
  await expect(page).toHaveURL("/admin/orders");

  await page.getByRole("link", { name: "Към сайта", exact: true }).click();
  await expect(page).toHaveURL("/");

  await bar.getByRole("button", { name: "Изход", exact: true }).click();
  await expect(page).toHaveURL("/admin/login");
  await page.goto("/admin/orders");
  await expect(page).toHaveURL(loginFor("/admin/orders"));
});

for (const [who, email] of [
  ["an anonymous visitor", null],
  ["a signed-in address no longer on the list", "removed@example.com"],
] as const) {
  test(`the shop shows ${who} no admin bar`, async ({ page, context }) => {
    if (email) await signInAs(context, email);
    const status = page.waitForResponse("**/api/admin-status");

    await page.goto("/");
    const response = await status;
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(await response.json()).toEqual({ admin: false });
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );

    await expect(page.getByRole("navigation", { name: "Админ" })).toHaveCount(
      0,
    );
  });
}

test("a valid session for an address no longer on the list is refused", async ({
  page,
  context,
}) => {
  await signInAs(context, "removed@example.com");

  await page.goto("/admin");

  await expect(page).toHaveURL(loginFor("/admin/orders"));
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Този Google акаунт няма достъп.",
  );
});

test("a session the server issues lasts 12 hours, not Auth.js's default 30 days", async ({
  context,
}) => {
  await signInAs(context, TEST_ADMIN_EMAIL);
  const before = Date.now();

  const response = await context.request.get("/api/auth/session");

  expect((await response.json()).user?.email).toBe(TEST_ADMIN_EMAIL);
  const issued = response
    .headersArray()
    .filter(({ name }) => name.toLowerCase() === "set-cookie")
    .map(({ value }) => value)
    .find((value) => value.startsWith("authjs.session-token="));
  const expires = issued?.match(/Expires=([^;]+)/i)?.[1];
  expect(expires).toBeDefined();
  const hours = (Date.parse(expires!) - before) / 3_600_000;
  expect(hours).toBeGreaterThan(11.9);
  expect(hours).toBeLessThan(12.1);
});

test("a sign-in Google refused shows the no-access message", async ({
  page,
}) => {
  await page.goto("/admin/login?error=AccessDenied");

  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Този Google акаунт няма достъп.",
  );
});

test("a repeated error parameter is read by its first value", async ({
  page,
}) => {
  await page.goto("/admin/login?error=AccessDenied&error=Configuration");

  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Този Google акаунт няма достъп.",
  );
});

test("any other sign-in error asks to try again", async ({ page }) => {
  await page.goto("/admin/login?error=Configuration");

  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Входът не успя. Опитайте отново.",
  );
});

test("signing out ends the session", async ({ page, context }) => {
  await signInAs(context, TEST_ADMIN_EMAIL);
  await page.goto("/admin/orders");

  await page.getByRole("button", { name: "Изход", exact: true }).click();

  await expect(page).toHaveURL("/admin/login");
  await page.goto("/admin");
  await expect(page).toHaveURL(loginFor("/admin/orders"));
});

test("both admin pages ask search engines not to index them", async ({
  page,
  context,
}) => {
  const robots = page.locator('meta[name="robots"]');

  await page.goto("/admin/login");
  await expect(robots).toHaveAttribute("content", "noindex, nofollow");

  await signInAs(context, TEST_ADMIN_EMAIL);
  await page.goto("/admin/orders");
  await expect(page).toHaveURL("/admin/orders");
  await expect(robots).toHaveAttribute("content", "noindex, nofollow");
});

test("the admin header fits a 320px screen without scrolling sideways", async ({
  page,
  context,
  isMobile,
}) => {
  test.skip(
    isMobile,
    "Mobile emulation zooms out to fit wide content, so overflow never shows.",
  );
  await signInAs(context, TEST_ADMIN_EMAIL);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/admin/orders");

  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
});
