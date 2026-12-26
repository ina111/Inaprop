import { expect, test } from "@playwright/test";

// Headless Chromium normally hides scrollbars, masking width changes.
test.use({
  launchOptions: {
    ignoreDefaultArgs: ["--hide-scrollbars"],
    args: [
      "--enable-unsafe-swiftshader",
      "--disable-features=OverlayScrollbar",
    ],
  },
});

test("scrollable and short views keep the same content width", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1360, height: 810 });
  await page.goto("/");
  await expect(page.locator(".status")).toHaveText("計算済み");
  const width = (selector: string) =>
    page.locator(selector).evaluate((el) => el.clientWidth);
  const overflows = (selector: string) =>
    page.locator(selector).evaluate((el) => el.scrollHeight > el.clientHeight);

  const sidebar = await width(".caseRow");
  const content = await width(".mainInner");
  expect(await overflows("aside")).toBe(true);
  expect(await overflows("main")).toBe(true);
  await page.getByText("比較", { exact: true }).click();
  await page.locator(".check input").first().uncheck();
  expect(await overflows("aside")).toBe(false);
  expect(await overflows("main")).toBe(false);
  expect(await width(".caseRow")).toBe(sidebar);
  expect(await width(".mainInner")).toBe(content);

  await page.setViewportSize({ width: 600, height: 800 });
  expect(await overflows("html")).toBe(false);
  const mobile = await width(".mainInner");
  await page.getByText("設計", { exact: true }).click();
  expect(await overflows("html")).toBe(true);
  expect(await width(".mainInner")).toBe(mobile);
});
