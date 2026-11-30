import { expect, test } from "@playwright/test";

import { ABOUT_TEXT, PRODUCERS } from "@/lib/producers";

test("the home page introduces the producers below the products, in the owner's words", async ({
  page,
}) => {
  await page.goto("/");

  const about = page.getByRole("region", { name: "За нас" });
  await expect(about.getByText(ABOUT_TEXT, { exact: true })).toBeVisible();

  const producers = about.getByRole("listitem");
  await expect(producers).toHaveCount(PRODUCERS.length);
  for (const [index, producer] of PRODUCERS.entries()) {
    const card = producers.nth(index);
    await expect(card.getByRole("heading", { level: 3 })).toHaveText(
      producer.name,
    );
    await expect(
      card.getByRole("img", { name: producer.photo.alt }),
    ).toBeVisible();
  }

  const productsBottom = await page
    .getByRole("main")
    .getByRole("list")
    .first()
    .evaluate((list) => list.getBoundingClientRect().bottom);
  const aboutTop = await about.evaluate(
    (section) => section.getBoundingClientRect().top,
  );
  expect(aboutTop).toBeGreaterThanOrEqual(productsBottom);
});

test("the producers sit side by side on a wide screen and stack on a phone", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");

  const tops = await page
    .getByRole("region", { name: "За нас" })
    .getByRole("listitem")
    .evaluateAll((items) =>
      items.map((item) => Math.round(item.getBoundingClientRect().top)),
    );

  expect(tops).toHaveLength(PRODUCERS.length);
  if (isMobile) expect(tops[1]).toBeGreaterThan(tops[0]);
  else expect(tops[1]).toBe(tops[0]);
});
