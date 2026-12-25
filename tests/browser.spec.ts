import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("Wasm design, export, compare and analysis", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".metric strong")).toHaveText([
    "28.08",
    "250.00",
    "89.84",
  ]);
  await expect(page.locator("canvas")).toBeVisible();
  await page.getByTitle("複製して編集").click();
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.getByLabel("設計手法").selectOption("Larrabee");
  await expect(page.locator(".export")).toBeDisabled();
  await page.getByText("設計を計算").click();
  await expect(page.locator(".metric strong")).toHaveText([
    "28.30",
    "250.00",
    "90.58",
  ]);
  const download = page.waitForEvent("download");
  await page.locator(".export").click();
  const csv = await readFile(await (await download).path(), "utf8");
  expect(csv).toContain("design METHOD,Larrabee");
  expect(
    csv.trim().split("theta(deg),alpha(deg)")[1].trim().split("\n"),
  ).toHaveLength(50);
  await page.getByText("比較", { exact: true }).click();
  await expect(page.locator(".chart").first().locator("polyline")).toHaveCount(
    2,
  );
  await page.getByText("性能解析", { exact: true }).click();
  await page.getByLabel("回転数").fill("130");
  await page.getByText("解析を実行").click();
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await page.reload();
  await expect(page.locator(".caseRow option")).toHaveCount(2);
});
test("small screen, validation and BEM", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.getByText("設計条件を編集").click();
  await page.getByLabel("設計手法").selectOption("BEM");
  await page.getByLabel("ハブ半径").fill("2");
  await page.getByText("設計を計算").click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByLabel("ハブ半径").fill("0");
  await page.getByText("設計を計算").click();
  await expect(page.locator(".metric strong")).toHaveText([
    "28.36",
    "250.00",
    "90.75",
  ]);
  await page.getByText("表", { exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(50);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390);
});
test("custom sections and multi-blade momentum design", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto("/");
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.getByLabel("設計手法").selectOption("BEM");
  await page.getByLabel("ハブ半径").fill("0.15");
  await page.getByLabel("回転数").fill("180");
  await page.getByLabel("翼枚数").fill("3");
  await page.locator("summary").last().click();
  await page.getByTitle("断面を追加").click();
  await page.getByLabel("翼幅比 (0〜1)").fill("0.4");
  await page.getByLabel("設計 Cl").fill("0.8");
  await page.getByLabel("最小 Cd", { exact: true }).fill("0.01");
  await page.getByText("設計を計算").click();
  await expect(page.locator(".metric strong")).toHaveText([
    "28.41",
    "250.00",
    "90.92",
  ]);
  await expect(
    page.locator(".chart").filter({ hasText: "循環" }).locator("polyline"),
  ).toBeVisible();
});

test("restores v1 designs and keeps drafts separate from saved results", async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("inaprop.designs.v1") === null) {
      localStorage.setItem(
        "inaprop.designs.v1",
        JSON.stringify([
          {
            id: 45,
            name: "既存の設計",
            design: { method: "BEM", rpm: 120 },
            result: { thrust: 999, power: 999, efficiency: 999, points: [] },
          },
        ]),
      );
    }
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "既存の設計" })).toBeVisible();
  await expect(page.locator(".metric strong")).toHaveText([
    "28.36",
    "250.00",
    "90.75",
  ]);
  await page.getByLabel("回転数").fill("150");
  await expect(page.getByText("変更前の結果")).toBeVisible();
  await page.getByRole("button", { name: "変更を戻す" }).click();
  await expect(page.getByLabel("回転数")).toHaveValue("120");
  await page.getByLabel("設計名").fill("保存確認");
  await page.getByLabel("回転数").fill("160");
  await page.reload();
  await expect(page.getByRole("heading", { name: "保存確認" })).toBeVisible();
  await expect(page.getByLabel("回転数")).toHaveValue("120");
});
test("measured polar input, pitch response and CSV validation", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.getByLabel("設計手法").selectOption("BEM");
  await page.locator("summary").last().click();
  const upload = page.getByLabel("ポーラ CSV");
  const csv = (text: string) =>
    upload.setInputFiles({
      name: "example.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(text),
    });
  await csv("bad");
  await expect(page.getByRole("alert")).toContainText("Re,alpha_deg");
  await csv("Re,alpha_deg,Cl,Cd\n100000,-8,-0.4,0.02\n100000,10,1,0.04");
  await expect(page.getByLabel("翼型特性")).toHaveValue("file");
  await page.getByLabel("翼型特性").selectOption("nal");
  await page.getByText("設計を計算").click();
  await expect(page.locator(".metric strong")).toHaveText([
    "26.72",
    "250.00",
    "85.51",
  ]);
  await expect(page.locator(".limit")).toContainText("8 断面");
  await page.getByText("性能解析", { exact: true }).first().click();
  await page.getByLabel("取付角の増分").fill("2");
  await page.getByText("解析を実行").click();
  await expect(page.locator("tbody tr")).toHaveCount(2);
  expect(
    Number(await page.locator(".metric strong").first().textContent()),
  ).toBeGreaterThan(26.72);
});

test("Harada lift search with the NAL polar", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.locator("summary").last().click();
  await page.getByLabel("翼型特性").selectOption("nal");
  await page.getByLabel("循環に応じた設計 Cl").selectOption("search");
  await page.getByText("設計を計算").click();
  await expect(page.locator(".metric strong")).toHaveText([
    "26.74",
    "250.00",
    "85.58",
  ]);
  await expect(page.locator(".limit")).toContainText("4 断面");
});

test("Viterna is opt-in and flags extrapolated sections", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.getByLabel("設計手法").selectOption("BEM");
  await page.locator("summary").last().click();
  await page.getByLabel("翼型特性").selectOption("nal");
  await page.getByLabel("表の迎角範囲外").selectOption("viterna");
  await page.getByLabel("90°の抗力係数").fill("1.85");
  await page.getByText("設計を計算").click();
  await expect(page.locator(".metric strong").first()).toHaveText("26.72");
  await page.getByText("性能解析", { exact: true }).first().click();
  await page.getByLabel("取付角の増分").fill("30");
  await page.getByText("解析を実行").click();
  await expect(page.locator(".limit")).toContainText("Viterna 式で外挿");
});

test("NAL Appendix B design and fixed blade replay", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.getByLabel("設計手法").selectOption("NAL");
  await page.getByText("付録Bの標準条件を読込").click();
  await page.getByText("設計を計算").click();
  await expect(page.locator(".metric strong")).toHaveText([
    "50.87",
    "1200.00",
    "89.86",
  ]);
  const download = page.waitForEvent("download");
  await page.locator(".export").click();
  const csv = await readFile(await (await download).path(), "utf8");
  expect(
    csv.trim().split("theta(deg),alpha(deg)")[1].trim().split("\n"),
  ).toHaveLength(41);
  await page.getByText("性能解析", { exact: true }).first().click();
  await page.getByText("解析を実行").click();
  await expect(page.locator(".metric strong")).toHaveText([
    "50.83",
    "1199.04",
    "89.86",
  ]);

  await page.getByLabel("飛行速度").fill("17");
  await page.getByLabel("回転数").fill(String((60 * 17) / (2 * 1.287 * 1.52)));
  await page.getByText("解析を実行").click();
  await expect(page.locator(".metric strong").last()).toHaveText("89.20");
  await page.getByLabel("抗力曲線").selectOption("reduced");
  await page.getByText("解析を実行").click();
  await expect(page.locator(".metric strong").last()).toHaveText("87.89");
});
