import { expect, type Locator, test } from "@playwright/test";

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
