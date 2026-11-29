import { expect, type Locator, type Page, test } from "@playwright/test";

function textCentre(locator: Locator) {
  return locator.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const { left, width } = range.getBoundingClientRect();
    return left + width / 2;
  });
}

for (const width of [768, 1280]) {
  test(`at ${width} px both footer columns centre their contents on one axis`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");

    const footer = page.getByRole("contentinfo");
    const contact = footer.getByRole("heading", {
      name: "Желаете ли да се свържете с нас?",
    });
    const delivery = footer.getByRole("heading", {
      name: "Доставка и плащане",
    });
    const deliveryItems = await delivery
      .locator("xpath=following-sibling::ul[1]")
      .getByRole("listitem")
      .all();

    expect(deliveryItems.length).toBeGreaterThan(0);

    const columns = [
      [contact, footer.getByRole("link", { name: /^0\d/ })],
      [delivery, ...deliveryItems],
    ];

    for (const [heading, ...contents] of columns) {
      const axis = await textCentre(heading);

      for (const content of contents) {
        expect(
          Math.abs((await textCentre(content)) - axis),
        ).toBeLessThanOrEqual(1);
      }
    }
  });
}

test.describe("back to the top", () => {
  const floating = (page: Page) =>
    page.getByRole("link", { name: "Към началото на страницата" });
  const atEnd = (page: Page) =>
    page.getByRole("link", { name: "Към началото", exact: true });

  test("the floating button appears only after a screen of scrolling", async ({
    page,
  }) => {
    await page.goto("/privacy");

    const height = await page.evaluate(() => window.innerHeight);
    await page.evaluate((y) => window.scrollTo(0, y), height + 50);

    await expect(floating(page)).toBeVisible();

    await page.evaluate((y) => window.scrollTo(0, y), height - 50);

    await expect(floating(page)).toHaveCount(0);
  });

  test("a control focused at the bottom of the screen is not hidden under the floating button", async ({
    page,
  }) => {
    await page.goto("/privacy");
    await atEnd(page).evaluate((element) => {
      const { bottom } = element.getBoundingClientRect();
      window.scrollTo(0, window.scrollY + bottom - window.innerHeight + 2);
    });
    await expect(floating(page)).toBeVisible();

    await atEnd(page).focus();

    const control = await atEnd(page).boundingBox();
    const button = await floating(page).boundingBox();
    if (!control || !button) throw new Error("An element has no box.");

    expect(control.y + control.height).toBeLessThanOrEqual(button.y);
  });

  for (const [name, link] of [
    ["the floating button", floating],
    ["the link above the footer", atEnd],
  ] as const) {
    test(`${name} returns to the top and moves focus there`, async ({
      page,
    }) => {
      await page.goto("/privacy");
      await page.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
      );

      await link(page).click();

      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      await expect(page.locator("#top")).toBeFocused();
      expect(new URL(page.url()).hash).toBe("");
    });

    test(`after ${name}, Back from the next page shows this page again`, async ({
      page,
    }) => {
      await page.goto("/privacy");
      await page.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
      );

      await link(page).click();
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);

      await page.getByRole("link", { name: /Количка/ }).click();
      await expect(page).toHaveURL(/\/cart$/);

      await page.goBack();

      await expect(page).toHaveURL(/\/privacy$/);
      await expect(
        page.getByRole("heading", { level: 1, name: /поверителност/i }),
      ).toBeVisible();
    });
  }
});
