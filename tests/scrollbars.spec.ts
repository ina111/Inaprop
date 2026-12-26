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

test("drive controls keep their spacing in a narrow panel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1140, height: 770 });
  await page.goto("/");
  await expect(page.locator(".status")).toHaveText("計算済み");
  const footer = page.locator(".action");
  expect(await footer.evaluate((el) => el.clientHeight)).toBeLessThan(65);
  await page.getByText("性能解析", { exact: true }).first().click();
  await page.getByLabel("駆動条件").selectOption("power");
  for (const width of [1140, 375]) {
    await page.setViewportSize({ width, height: 812 });
    if (width === 375) await page.getByText("解析条件を編集").click();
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

test("翼型の輪郭と入力欄が狭いパネルにも収まる", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 820 });
  await page.goto("/");
  await page.getByRole("button", { name: "翼型", exact: true }).click();
  const select = page.getByLabel("翼型特性");
  const names = await select
    .locator("optgroup option")
    .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("value")!));
  for (const name of names) {
    await select.selectOption(name);
    const outline = page.getByRole("img", {
      name: name + " の翼型",
      exact: true,
    });
    expect(
      await outline.evaluate((el) => {
        const v = (el as SVGSVGElement).viewBox.baseVal;
        const b = el.querySelector("polygon")!.getBBox();
        return (
          b.x >= v.x + 1 &&
          b.y >= v.y + 1 &&
          b.x + b.width <= v.x + v.width - 1 &&
          b.y + b.height <= v.y + v.height - 1
        );
      }),
      name,
    ).toBe(true);
  }
  await select.selectOption("S1223");
  await page.locator(".polarSettings summary").click();
  await page.getByLabel("表の迎角範囲外").selectOption("viterna");
  for (const width of [1024, 320]) {
    await page.setViewportSize({ width, height: 820 });
    if (width === 320) await page.getByText("設計条件を編集").click();
    await expect(select).toBeVisible();
    expect(
      await page
        .locator("aside")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
});

test("設計案名と設計条件の注記を折り返して表示する", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 820 });
  await page.goto("/");
  const name = "人力飛行機_" + "A".repeat(42);
  await page.getByTitle("名前を変更").click();
  await page.getByLabel("設計名").fill(name);
  await page.getByTitle("名前を確定").click();
  const display = page.locator(".caseRow .wrappedSelect > span");
  for (const width of [1024, 320]) {
    await page.setViewportSize({ width, height: 820 });
    if (width === 320) await page.getByText("設計条件を編集").click();
    await expect(display).toHaveText(name);
    expect(await display.evaluate((el) => el.clientHeight)).toBeGreaterThan(38);
    await expect(page.locator(".designNotes p")).toHaveCount(2);
    expect(
      await page
        .locator("aside")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
});
