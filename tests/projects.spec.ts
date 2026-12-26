import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";

const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function save(p: Page) {
  await button(p, "ファイル").click();
  const pending = p.waitForEvent("download", { timeout: 6000 });
  await button(p, "ファイルに保存").click();
  const file = await pending;
  expect(file.suggestedFilename()).toMatch(/\.inaprop\.json$/);
  return await readFile(await file.path(), "utf8");
}
async function load(p: Page, text: string) {
  await button(p, "ファイル").click();
  const file = p.waitForEvent("filechooser");
  await button(p, "ファイルを開く").click();
  await (
    await file
  ).setFiles({
    name: "data.inaprop.json",
    mimeType: "application/json",
    buffer: Buffer.from(text),
  });
}
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".status")).toHaveText("計算済み");
});
test("range settings survive reload and a file round-trip through the CLI", async ({
  page,
}) => {
  await button(page, "性能解析").click();
  await button(page, "範囲解析").click();
  await page.getByLabel("変化させる条件").selectOption("pitch");
  await page.getByLabel("下限", { exact: true }).fill("-2");
  await page.getByRole("spinbutton", { name: "回転数" }).fill("125");
  const text = await save(page);
  const run = JSON.parse(
    execFileSync("bun", ["cli/inaprop.mjs", "run", "-"], {
      input: text,
      encoding: "utf8",
    }),
  );
  expect(run.design.rpm).toBe(120);
  expect(run.range.values[0]).toMatchObject({ rpm: 125, pitch: -2 });
  await page.reload();
  await button(page, "性能解析").click();
  await expect(page.getByLabel("下限", { exact: true })).toHaveValue("-2");
  await button(page, "設計").click();
  await load(page, text);
  await expect(
    page.getByLabel("設計案", { exact: true }).locator("option"),
  ).toHaveCount(2);
  await expect(page.getByLabel("変化させる条件")).toHaveValue("pitch");
  await expect(page.locator(".sweepSummary")).toContainText("125 rpm");
  await expect(page.locator(".sample strong")).toBeVisible();
  const download = page.waitForEvent("download");
  await button(page, "曲線 CSV").click();
  const csv = await readFile(await (await download).path(), "utf8");
  const rows = csv.trim().split(/\r?\n/).slice(1);
  expect(rows).toHaveLength(run.range.values.length);
  for (const [index, row] of rows.entries()) {
    const v = run.range.values[index];
    const columns = row.split(",");
    expect(columns.at(-1)).toBe("ok");
    expect(columns.slice(0, 3).map(Number)).toEqual([v.speed, v.rpm, v.pitch]);
    expect(columns.slice(5, 8).map(Number)).toEqual([
      v.thrust,
      v.power,
      v.efficiency,
    ]);
    // JS engines can round the powers in CT and CP differently.
    for (const [i, expected] of [v.torque, v.J, v.CT, v.CP].entries()) {
      expect(Math.abs(Number(columns[8 + i]) - expected)).toBeLessThanOrEqual(
        8 * Number.EPSILON * Math.abs(expected),
      );
    }
  }
});
test("CLI project, single point and study persist without replacing the design", async ({
  page,
}) => {
  const data = JSON.parse(
    execFileSync("bun", ["cli/inaprop.mjs", "init"], { encoding: "utf8" }),
  );
  data.view = "analysis";
  data.analysis.rpm = 130;
  data.study.stages[0].demand = 12;
  await load(page, JSON.stringify(data));
  await expect(page.getByRole("spinbutton", { name: "回転数" })).toHaveValue(
    "130",
  );
  const saved = JSON.parse(await save(page));
  expect(saved.design.rpm).toBe(120);
  expect(saved.analysis.rpm).toBe(130);
  await button(page, "ロバスト設計").click();
  await expect(page.getByLabel("必要推力 1")).toHaveValue("12");
  await page.getByLabel("必要推力 1").fill("16");
  const updated = await save(page);
  await load(page, updated);
  await expect(
    page.getByLabel("基準案", { exact: true }).locator("option"),
  ).toHaveCount(3);
  await expect(page.getByLabel("必要推力 1")).toHaveValue("16");
});
test("invalid projects leave the active case intact on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const data = JSON.parse(await save(page));
  await load(page, JSON.stringify({ ...data, version: 99 }));
  await expect(page.getByRole("alert")).toContainText("version");
  await button(page, "閉じる").click();
  expect(JSON.parse(await save(page))).toEqual(data);
  expect(
    await page.evaluate(
      () => document.body.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
});

test("catalog polar and orientation round-trip as a new design", async ({
  page,
}) => {
  await button(page, "翼型・断面").click();
  await page.getByLabel("翼型特性").selectOption("AG24");
  await expect(page.locator(".metric strong").last()).toHaveText("89.90");
  const text = await save(page);
  const data = JSON.parse(text);
  expect(data.design.polar.length).toBeGreaterThan(0);
  await load(page, JSON.stringify({ ...data, clockwise: true }));
  await expect(
    page.getByLabel("設計案", { exact: true }).locator("option"),
  ).toHaveCount(2);
  await expect(page.locator(".metric strong").last()).toHaveText("89.90");
  const copy = JSON.parse(await save(page));
  expect(copy.clockwise).toBe(true);
  expect(copy.design).toEqual(data.design);
});

test("one file entry separates saved conditions and CSV results", async ({
  page,
}) => {
  const source = page.getByRole("link", { name: "GitHub でソースを見る" });
  await expect(source).toBeVisible();
  await expect(source).toHaveAttribute(
    "href",
    "https://github.com/ina111/Inaprop",
  );
  await expect(source).toHaveAttribute("target", "_blank");
  await expect(page.locator("header button.projectTrigger")).toHaveCount(1);
  await expect(button(page, "CSV 出力")).toHaveCount(0);
  await button(page, "ファイル").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("ブラウザに自動保存済み");
  await expect(button(page, "CSV 出力")).toBeVisible();
  await page.keyboard.press("Escape");
  await button(page, "性能解析").click();
  await button(page, "範囲解析").click();
  await button(page, "ファイル").click();
  await expect(dialog).toContainText("範囲解析");
  await expect(button(page, "CSV 出力")).toHaveCount(0);
});

test("ロバスト設計の2つの比較方法は同じ案の中で独立して保存される", async ({
  page,
}) => {
  await button(page, "ロバスト設計").click();
  const redesign = button(page, "必要推力から再設計");
  const adjust = button(page, "形状を微調整");
  await page.getByLabel("翼弦長 ±", { exact: true }).fill("8");
  await redesign.click();
  await page.getByLabel("必要推力 1").fill("19");
  await adjust.click();
  await expect(page.getByLabel("翼弦長 ±", { exact: true })).toHaveValue("8");
  await expect(
    page.getByLabel("基準案", { exact: true }).locator("option"),
  ).toHaveCount(1);
  const project = await save(page);
  expect(JSON.parse(project).alternateStudy.stages[0].demand).toBe(19);
  await load(page, project);
  await expect(
    page.getByLabel("基準案", { exact: true }).locator("option"),
  ).toHaveCount(2);
  await redesign.click();
  await expect(page.getByLabel("必要推力 1")).toHaveValue("19");
  await page.reload();
  await button(page, "ロバスト設計").click();
  await page.getByLabel("基準案", { exact: true }).selectOption({ index: 1 });
  await expect(redesign).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("必要推力 1")).toHaveValue("19");
});
