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

  const sidebar = await width("aside");
  const content = await width(".mainInner");
  expect(await overflows("aside")).toBe(true);
  expect(await overflows("main")).toBe(true);
  await page.getByText("比較", { exact: true }).click();
  await page.locator(".check input").first().uncheck();
  expect(await overflows("aside")).toBe(false);
  expect(await overflows("main")).toBe(false);
  expect(await width("aside")).toBe(sidebar);
  await expect(page.locator(".caseRow")).toHaveCount(0);
  expect(await width(".mainInner")).toBe(content);

  await page.setViewportSize({ width: 600, height: 800 });
  expect(await overflows("html")).toBe(false);
  const mobile = await width(".mainInner");
  await page.getByText("設計", { exact: true }).click();
  expect(await overflows("html")).toBe(true);
  expect(await width(".mainInner")).toBe(mobile);
});

test("spar and drive controls keep their spacing in a narrow panel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1140, height: 770 });
  await page.goto("/");
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.getByRole("button", { name: "翼型・断面" }).click();
  await page.getByLabel("循環に応じた設計 Cl").selectOption("smooth");
  await page.getByLabel("桁に必要な厚みを確保").check();
  await page.getByLabel("別の飛行速度も評価").check();
  await expect(page.locator(".status")).toHaveText("計算済み");
  const fields = await page
    .locator(".dimensionRows .field")
    .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().left));
  expect(fields).toHaveLength(4);
  expect(new Set(fields).size).toBe(1);
  const footer = page.locator(".action");
  expect(await footer.evaluate((el) => el.clientHeight)).toBeLessThan(65);
  await page.getByText("性能解析", { exact: true }).first().click();
  await page.getByLabel("駆動条件").selectOption("power");
  await page.getByRole("button", { name: "範囲解析", exact: true }).click();
  for (const width of [1140, 375]) {
    await page.setViewportSize({ width, height: 812 });
    if (width === 375) await page.getByText("範囲・固定条件を編集").click();
    const range = await page.locator(".sweepFields").boundingBox();
    const drive = await page.locator(".driveFields").boundingBox();
    expect(drive!.y - range!.y - range!.height).toBeGreaterThanOrEqual(12);
    expect(
      await page
        .locator("aside")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
});
