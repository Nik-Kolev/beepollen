import { expect, test } from "@playwright/test";

import {
  CONTACT_EMAIL,
  SELLER,
  SHOP_DESCRIPTION,
  SHOP_NAME,
  SITE_URL,
} from "@/lib/site";

test("robots.txt keeps crawlers out of the admin only, and names the sitemap", async ({
  request,
}) => {
  const response = await request.get("/robots.txt");
  const body = await response.text();

  expect(response.status()).toBe(200);
  const disallowed = [...body.matchAll(/^Disallow: (.*)$/gm)].map(
    ([, path]) => path,
  );
  expect(disallowed).toEqual(["/admin"]);
  expect(body).toMatch(/^Allow: \/$/m);
  expect(body).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`);
});

test("the cart and the checkout, open to crawlers, tell them not to index the page", async ({
  page,
}) => {
  for (const path of ["/cart", "/checkout"]) {
    await page.goto(path);
    await expect(page.locator('meta[name="robots"]'), path).toHaveAttribute(
      "content",
      "noindex, follow",
    );
  }
});

test("the sitemap lists the home page, every published product and the legal pages, and nothing else", async ({
  request,
}) => {
  const response = await request.get("/sitemap.xml");
  const body = await response.text();
  const urls = [...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);

  expect(response.status()).toBe(200);
  expect(urls.sort()).toEqual(
    [
      "/",
      "/cookies",
      "/legal-guarantee",
      "/privacy",
      "/products/pchelen-prashets-1kg",
      "/products/pchelen-prashets-500g",
      "/terms",
    ]
      .map((path) => new URL(path, SITE_URL).href)
      .sort(),
  );
});

for (const path of [
  "/",
  "/terms",
  "/privacy",
  "/cookies",
  "/legal-guarantee",
]) {
  test(`${path} shares the shop's picture under its own title`, async ({
    page,
    request,
  }) => {
    await page.goto(path);

    const og = (property: string) =>
      page.locator(`meta[property="og:${property}"]`);

    await expect(og("image")).toHaveAttribute(
      "content",
      `${SITE_URL}/og-image.jpg`,
    );
    await expect(og("image:width")).toHaveAttribute("content", "1200");
    await expect(og("image:height")).toHaveAttribute("content", "630");
    await expect(og("site_name")).toHaveAttribute("content", SHOP_NAME);
    await expect(og("title")).toHaveAttribute("content", await page.title());

    const image = await request.get("/og-image.jpg");
    expect(image.status()).toBe(200);
    expect(image.headers()["content-type"]).toBe("image/jpeg");
  });
}

test("the head links the tab icons and the home-screen icon, and each one answers", async ({
  page,
  request,
}) => {
  await page.goto("/");

  for (const { rel, path, type } of [
    { rel: "icon", path: "/favicon.ico", type: "image/x-icon" },
    { rel: "icon", path: "/icon.svg", type: "image/svg+xml" },
    { rel: "apple-touch-icon", path: "/apple-icon.png", type: "image/png" },
  ]) {
    const link = page.locator(`link[rel="${rel}"][href^="${path}"]`);
    await expect(link, path).toHaveCount(1);

    const icon = await request.get((await link.getAttribute("href")) ?? "");
    expect(icon.status(), path).toBe(200);
    expect(icon.headers()["content-type"], path).toBe(type);
  }
});

test("the home page names itself as canonical", async ({ page }) => {
  await page.goto("/");

  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    SITE_URL,
  );
});

test("the home page describes the site and the shop with verified facts only", async ({
  page,
  request,
}) => {
  await page.goto("/");

  const raw = await page
    .locator('script[type="application/ld+json"]')
    .textContent();
  const graph: { "@type": string }[] = JSON.parse(raw ?? "")["@graph"];
  const node = (type: string) => graph.find((item) => item["@type"] === type);

  expect(node("WebSite")).toMatchObject({
    name: SHOP_NAME,
    alternateName: ["beepollen.bg", "Д & Н Димитрови"],
    url: `${SITE_URL}/`,
  });
  expect(node("OnlineStore")).toMatchObject({
    name: SHOP_NAME,
    logo: `${SITE_URL}/apple-icon.png`,
    email: CONTACT_EMAIL,
    telephone: "+359893868656",
    address: {
      streetAddress: SELLER.street,
      addressLocality: "Попово",
      addressCountry: "BG",
    },
    hasMerchantReturnPolicy: {
      "@type": "MerchantReturnPolicy",
      applicableCountry: "BG",
      returnPolicyCategory:
        "https://schema.org/MerchantReturnFiniteReturnWindow",
      merchantReturnDays: 14,
      returnMethod: "https://schema.org/ReturnByMail",
      returnFees: "https://schema.org/ReturnFeesCustomerResponsibility",
      itemCondition: "https://schema.org/NewCondition",
      merchantReturnLink: `${SITE_URL}/terms#withdrawal`,
    },
  });
  expect(raw).not.toContain("TODO");

  const logo = await request.get("/apple-icon.png");
  expect(logo.status()).toBe(200);
  expect(logo.headers()["content-type"]).toBe("image/png");
});

test("the home page tells search results and shared links what the shop sells", async ({
  page,
}) => {
  await page.goto("/");

  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    "content",
    SHOP_DESCRIPTION,
  );
  await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
    "content",
    SHOP_DESCRIPTION,
  );
});

test("no page in the sitemap carries placeholder text, in its description or anywhere else", async ({
  page,
  request,
}) => {
  const body = await (await request.get("/sitemap.xml")).text();
  const paths = [...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    ([, url]) => new URL(url).pathname,
  );
  expect(paths.length).toBeGreaterThan(0);

  for (const path of paths) {
    await page.goto(path);

    const description = await page
      .locator('meta[name="description"]')
      .getAttribute("content");
    expect(description, path).toBeTruthy();
    expect(await page.content(), path).not.toMatch(/lorem|ipsum/i);
  }
});
