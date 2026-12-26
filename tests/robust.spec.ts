import { openReference } from "./reference";
import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function openStudy(page: Page) {
  await openReference(page);
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.getByRole("button", { name: "ロバスト設計", exact: true }).click();
  await expect(page.locator(".studyStatus")).toContainText("評価完了");
}

test("frozen-blade study, margins, independent sensitivity, interval and drive replay", async ({
  page,
}) => {
  await openStudy(page);
  await page.locator(".studyDetails > summary").click();
  const rows = page
    .getByRole("table", { name: "区間別の結果" })
    .locator("tbody tr");
  await expect(rows).toHaveCount(3);
  await page.getByLabel("区間を削除 3").click();
  await page.getByText("区間を追加").click();
  await page.getByLabel("対気速度 3").fill("10");
  await page.getByLabel("必要推力 3").fill("20");
  await expect(rows.last()).toContainText("推力不足");
  await page.getByLabel("駆動条件").selectOption("power");
  await page.getByLabel("必要推力 1").fill("20");
  await page.getByLabel("必要推力 2").fill("20");
  await expect(rows.last()).toContainText("134.6", { timeout: 12000 });
  await expect(page.locator(".metrics")).toContainText("最小推力余裕");
  await expect(page.locator(".metrics strong").nth(1)).toHaveText("2.58");
  await page.getByText(/製作誤差・性能低下/).click();
  await page.getByLabel("抗力係数 +").fill("10");
  await page.getByLabel("隣接区間の中間点も検証").check();
  await expect(page.locator(".studyStatus")).toContainText("10 / 10", {
    timeout: 18000,
  });
  await page.getByText("変動要因ごとの感度").click();
  await expect(page.locator(".sensitivity[open]")).toContainText("Cd +10%");
  await page.getByLabel("全変動を表示").check();
  await expect(rows).toHaveCount(10);
  await rows.nth(4).getByText("単点解析").click();
  await expect(page.locator(".conditions")).toContainText("134.59 rpm", {
    timeout: 12000,
  });
});

test("pareto selection, CSV, case replay and comparison", async ({ page }) => {
  await openStudy(page);
  await page.getByLabel("探索の細かさ").selectOption("3");
  for (let i = 1; i <= 3; i++)
    await page.getByLabel("必要推力 " + i).fill("10");
  await page.getByRole("button", { name: "候補を探索", exact: true }).click();
  await expect(page.locator(".studyStatus")).toContainText("探索完了", {
    timeout: 18000,
  });
  await expect(page.locator(".selection h2").first()).toHaveText("候補 4");
  await page.getByLabel("比較軸").selectOption("floor");
  await expect(page.locator(".selection h2").first()).toHaveText("候補 8");
  await expect(
    page.getByRole("button", { name: "パレート図", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".dot")).toHaveCount(9);
  await page.getByLabel("比較軸").selectOption("work");
  await expect(page.locator(".dot[data-front=true]").first()).toBeVisible();
  await page.getByRole("button", { name: "表", exact: true }).click();
  await page.getByRole("button", { name: "候補 2", exact: true }).click();
  await page.getByText("飛行条件に戻る").click();
  await page.getByText("比較結果を見る").click();
  await expect(page.locator(".selection h2").first()).toHaveText("候補 2");
  const eta = await page.locator(".metrics strong").first().textContent();
  const download = page.waitForEvent("download");
  await page.getByText("評価 CSV").click();
  const csv = await readFile(await (await download).path(), "utf8");
  expect(csv.trim().split("\n")).toHaveLength(28);
  expect(csv.split("\n")[0]).toContain("eligible,pareto_x,pareto");
  expect(csv).toContain("shaft_work_Wh,true");
  await page.getByText("別案として保存").click();
  await expect(page.locator(".status")).toHaveText("計算済み");
  await expect(page.locator("h1")).toContainText("探索案 1");
  await openStudy(page);
  await page
    .getByLabel("基準案", { exact: true })
    .selectOption({ label: "人力飛行機 01 探索案 1" });
  await expect(page.locator(".metrics strong").first()).toHaveText(eta!);
  await expect(page.getByLabel("必要推力 1")).toHaveValue("10");
  await page.getByText(/同じ条件で比較/).click();
  const other = page.locator(".studyPanel details").first().locator("input");
  await other.check();
  await page.getByText(/比較する案を表示/).click();
  await page.getByRole("button", { name: "表", exact: true }).click();
  await expect(
    page.getByRole("table", { name: "探索候補" }).locator("tbody tr"),
  ).toHaveCount(2);
  await page.getByText("飛行条件に戻る").click();
  await page.getByText(/同じ条件で比較/).click();
  await other.uncheck();
  await expect(page.getByRole("table", { name: "探索候補" })).toHaveCount(0);
  await expect(page.locator(".studyStatus")).toContainText("評価完了");
});
test("study mobile navigation, constraints and HAPS", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "新規作成" }).click();
  await page.getByText("HAPS 20 km", { exact: true }).click();
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByText("ロバスト設計", { exact: true }).click();
  await page.getByText(/高度・必須区分/).click();
  await page.getByLabel("高度 1").fill("20000");
  await page.getByText("探索条件を編集").click();
  await page.getByText(/動力・回転数の上限/).click();
  await page.getByLabel("回転数上限").fill("500");
  await page.getByRole("button", { name: "結果に戻る", exact: true }).click();
  await page.locator(".studyDetails > summary").click();
  await expect(page.getByText("回転数超過").first()).toBeVisible();
  expect(
    await page.evaluate(
      () => document.body.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
});

test("source rpm, switched settings, cancellation and missing equilibria", async ({
  page,
}) => {
  await openStudy(page);
  await page.getByLabel("回転数 1", { exact: true }).fill("115");
  const mode = page.getByLabel("駆動条件");
  await mode.selectOption("human");
  await page.locator(".studyDetails > summary").click();
  await expect(
    page.getByRole("columnheader", { name: "ケイデンス rpm" }),
  ).toBeVisible({ timeout: 12000 });
  await page.getByLabel("変速比 ±").fill("5");
  await page.getByRole("button", { name: "候補を探索", exact: true }).click();
  await page.getByRole("button", { name: "停止", exact: true }).click();
  await expect(page.locator(".studyStatus")).toContainText("停止しました");
  await page.getByLabel("変速比", { exact: true }).fill("5");
  await expect(page.locator(".studyStatus")).toContainText("評価完了", {
    timeout: 14000,
  });
  await page.locator(".studyDetails > summary").click();
  await expect(page.getByRole("table", { name: "区間別の結果" })).toContainText(
    "運転点が見つかりません",
  );
  await mode.selectOption("rpm");
  await expect(page.getByLabel("回転数 1", { exact: true })).toHaveValue("115");
});

test("no feasible design is recommended when thrust is insufficient", async ({
  page,
}) => {
  await openStudy(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByLabel("必要推力 1").fill("100");
  await expect(page.locator(".stageEditor")).toContainText("不足");
  await page.getByRole("button", { name: "候補を探索", exact: true }).click();
  await expect(page.locator(".choiceInfo")).toContainText(
    "評価できた案がありません",
    { timeout: 18000 },
  );
  await expect(page.getByText("別案として保存")).toHaveCount(0);
  await page.getByRole("button", { name: "表", exact: true }).click();
  await page.getByRole("button", { name: "候補 6", exact: true }).click();
  await expect(page.locator(".selection h2").first()).toHaveText("候補 6");
  expect(
    await page
      .locator(".candidateList")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
});

test("ロバスト設計を含む全タブが小さい画面でも一行に収まる", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".status")).toHaveText("計算済み");
  for (const width of [320, 375, 391, 761, 841, 1151]) {
    await page.setViewportSize({ width, height: 800 });
    const fits = await page.locator("nav button").evaluateAll((buttons) =>
      buttons.every((button) => {
        const range = document.createRange();
        range.selectNodeContents(button.lastChild!);
        return (
          range.getClientRects().length === 1 &&
          button.scrollWidth <= button.clientWidth &&
          button.getBoundingClientRect().right <=
            document.documentElement.clientWidth
        );
      }),
    );
    expect(fits, String(width)).toBe(true);
  }
});

test("探索格子とパレート前線を照合し、優位な案を開く", async ({ page }) => {
  test.setTimeout(60000);
  await page.goto("/");
  await page.getByRole("button", { name: "ロバスト設計", exact: true }).click();
  const levels = page.getByLabel("探索の細かさ");
  await expect(levels).toHaveValue("5");
  await levels.selectOption("9");
  await page.getByText("探索点を確認").click();
  await expect(page.locator(".gridPreview circle")).toHaveCount(81);
  await levels.selectOption("5");
  for (let i = 1; i <= 3; i++)
    await page.getByLabel("必要推力 " + i).fill("16");
  await page.getByText(/製作誤差・性能低下/).click();
  await page.getByLabel("抗力係数 +").fill("10");
  await page.getByRole("button", { name: "候補を探索", exact: true }).click();
  await expect(page.locator(".dot")).toHaveCount(25, { timeout: 40000 });
  await expect(page.locator(".dot[data-front=true]")).toHaveCount(9);
  await page.locator(".dot[data-front=false]").first().click();
  await page.locator(".frontDetail button").click();
  await expect(page.locator(".dot[aria-pressed=true]")).toHaveAttribute(
    "data-front",
    "true",
  );
  await page.getByRole("button", { name: "飛行条件に戻る" }).click();
  await levels.selectOption("9");
  await page.reload();
  await page.getByRole("button", { name: "ロバスト設計", exact: true }).click();
  await expect(levels).toHaveValue("9");
});

test("必要推力で再設計して出力余裕と直径を比較し、候補を再現する", async ({
  page,
}) => {
  test.setTimeout(100000);
  await page.goto("/");
  await page.getByRole("button", { name: "ロバスト設計", exact: true }).click();
  await page.getByRole("button", { name: "必要推力から再設計" }).click();
  await expect(page.getByLabel("半径 ±", { exact: true })).toHaveValue("3");
  await expect(page.getByLabel("必要推力 1")).toHaveValue("21");
  await expect(page.locator(".metrics")).toContainText("60.92", {
    timeout: 30000,
  });
  await page.getByRole("button", { name: "候補を探索", exact: true }).click();
  await expect(page.locator(".trade")).toContainText("3.51 W", {
    timeout: 60000,
  });
  await expect(page.locator(".dot[data-front=true]")).toHaveCount(3);
  await page.getByLabel("比較軸").selectOption("floor");
  await expect(page.locator(".metrics")).toContainText("20.77");
  await page.locator(".studyDetails > summary").click();
  await expect(page.getByRole("table", { name: "区間別の結果" })).toContainText(
    "ペダル W",
  );
  await page.setViewportSize({ width: 375, height: 820 });
  await page.getByRole("button", { name: "代表案" }).click();
  expect(
    await page
      .locator(".tradeTable")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await expect(page.locator(".tradeTable tr").nth(1)).toContainText("最小仕事");
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await page.setViewportSize({ width: 1366, height: 850 });
  await page.getByRole("button", { name: "別案として保存" }).click();
  await expect(page.getByLabel("回転数", { exact: true })).toHaveValue("114");
  await page.getByRole("button", { name: "ロバスト設計", exact: true }).click();
  await expect(page.locator(".metrics")).toContainText("20.77", {
    timeout: 30000,
  });
});

test("HAPSの必要推力で比較し、直径制限を反映する", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "新規作成" }).click();
  await page.getByText("HAPS 20 km", { exact: true }).click();
  await page.getByRole("button", { name: "ロバスト設計", exact: true }).click();
  await page.getByRole("button", { name: "必要推力から再設計" }).click();
  await expect(page.getByLabel("軸動力上限 1")).toHaveValue("9000");
  const search = page.getByRole("button", { name: "候補を探索", exact: true });
  await search.click();
  await page.getByRole("button", { name: "代表案" }).click();
  await expect(page.locator(".trade")).toContainText("8715.017", {
    timeout: 10000,
  });
  await expect(page.locator(".trade")).toContainText("出力余裕も最大");
  await page.getByRole("button", { name: "飛行条件に戻る" }).click();
  await page.getByLabel("搭載直径の上限").fill("3.4");
  await search.click();
  await expect(page.locator(".dot")).toHaveCount(6, { timeout: 10000 });
  await page.getByRole("button", { name: "代表案" }).click();
  await expect(page.locator(".trade")).not.toContainText("3.502");
});
