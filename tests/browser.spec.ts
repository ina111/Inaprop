import { openReference } from "./reference";
import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
// A stable root gutter can occupy part of the 390px viewport.
async function expectNoHorizontalOverflow(page: Page) {
  const widths = await page.evaluate(() => ({
    available: document.documentElement.getBoundingClientRect().width,
    body: document.body.scrollWidth,
    page: document.documentElement.scrollWidth,
  }));
  expect(widths.body).toBe(widths.available);
  expect(widths.page).toBe(widths.available);
}
test("Wasm design, export, compare and analysis", async ({ page }) => {
  await openReference(page);
  await expect(page.locator(".metric strong")).toHaveText([
    "28.08",
    "250.00",
    "89.84",
  ]);
  await expect(page.locator("canvas")).toBeVisible();
  await page.getByTitle("複製して編集").click();
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.getByLabel("設計手法").selectOption("Larrabee");
  await expect(page.locator(".status")).toHaveText("計算済み");
  await expect(page.locator(".metric strong")).toHaveText([
    "28.30",
    "250.00",
    "90.58",
  ]);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "ファイル", exact: true }).click();
  await page.getByRole("button", { name: "CSV 出力", exact: true }).click();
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
  await expect(page.locator(".status")).toHaveText("固定形状の解析値");
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await page.reload();
  await expect(page.locator(".caseRow option")).toHaveCount(2);
});
test("small screen, validation and BEM", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openReference(page);
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.getByText("設計条件を編集").click();
  await page.getByLabel("設計手法").selectOption("BEM");
  await page.getByLabel("ハブ半径").fill("2");
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByLabel("ハブ半径").fill("0");
  await expect(page.locator(".autoState")).toContainText("自動計算・保存済み");
  await page.locator(".backResults").click();
  await expect(page.locator(".metric strong")).toHaveText([
    "28.36",
    "250.00",
    "90.75",
  ]);
  await page.getByText("表", { exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(50);
  await expectNoHorizontalOverflow(page);
});
test("custom sections and multi-blade momentum design", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await openReference(page);
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.getByLabel("設計手法").selectOption("BEM");
  await page.getByLabel("ハブ半径").fill("0.15");
  await page.getByLabel("回転数").fill("180");
  await page.getByLabel("翼枚数").fill("3");
  await page.getByRole("button", { name: "翼型・断面" }).click();
  await page.getByText("位置ごと", { exact: true }).click();
  await page.getByTitle("断面を追加").click();
  await page.getByLabel("中間 1 の位置 (%)").fill("40");
  await page.getByLabel("中間 1 の設計 Cl").fill("0.8");
  await page.locator(".modelDetails summary").click();
  await page.getByLabel("最小 Cd", { exact: true }).fill("0.01");
  await expect(page.locator(".metric strong")).toHaveText([
    "28.41",
    "250.00",
    "90.92",
  ]);
  await page.getByText("詳細グラフを表示", { exact: false }).click();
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
  await page.getByLabel("回転数").fill("");
  await expect(page.getByText("前回の結果を表示中")).toBeVisible();
  await page.getByRole("button", { name: "変更を戻す" }).click();
  await expect(page.getByLabel("回転数")).toHaveValue("120");
  await page.getByTitle("名前を変更").click();
  await page.getByLabel("設計名").fill("保存確認");
  await page.getByLabel("回転数").fill("-1");
  await page.reload();
  await expect(page.getByRole("heading", { name: "保存確認" })).toBeVisible();
  await expect(page.getByLabel("回転数")).toHaveValue("120");
});
test("measured polar input, pitch response and CSV validation", async ({
  page,
}) => {
  await openReference(page);
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.getByLabel("設計手法").selectOption("BEM");
  await page.getByRole("button", { name: "翼型・断面" }).click();
  await page.locator(".polarSettings summary").click();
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
  await expect(page.locator(".metric strong")).toHaveText([
    "26.72",
    "250.00",
    "85.51",
  ]);
  await expect(page.locator(".limit")).toContainText("8 断面");
  await page.getByText("性能解析", { exact: true }).first().click();
  await page.getByLabel("取付角の増分").fill("2");
  await expect(page.locator(".status")).toHaveText("固定形状の解析値");
  await expect(page.locator("tbody tr")).toHaveCount(2);
  expect(
    Number(await page.locator(".metric strong").first().textContent()),
  ).toBeGreaterThan(26.72);
});

test("Harada lift search with the NAL polar", async ({ page }) => {
  await openReference(page);
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.getByRole("button", { name: "翼型・断面" }).click();
  await page.getByLabel("翼型特性").selectOption("nal");
  await page.getByLabel("循環に応じた設計 Cl").selectOption("search");
  await expect(page.locator(".metric strong")).toHaveText([
    "26.74",
    "250.00",
    "85.58",
  ]);
  await expect(page.locator(".limit")).toContainText("4 断面");
});

test("Viterna is opt-in and flags extrapolated sections", async ({ page }) => {
  await openReference(page);
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.getByLabel("設計手法").selectOption("BEM");
  await page.getByRole("button", { name: "翼型・断面" }).click();
  await page.getByLabel("翼型特性").selectOption("nal");
  await page.locator(".polarSettings summary").click();
  await page.getByLabel("表の迎角範囲外").selectOption("viterna");
  await page.getByLabel("90°の抗力係数").fill("1.85");
  await expect(page.locator(".metric strong").first()).toHaveText("26.72");
  await page.getByText("性能解析", { exact: true }).first().click();
  await page.getByLabel("取付角の増分").fill("30");
  await expect(page.locator(".status")).toHaveText("固定形状の解析値");
  await expect(page.locator(".limit")).toContainText("Viterna 式で外挿");
});

test("NAL Appendix B design and fixed blade replay", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.getByLabel("設計手法").selectOption("NAL");
  await page.getByText("付録Bの標準条件を読込").click();
  await expect(page.locator(".metric strong")).toHaveText([
    "50.87",
    "1200.00",
    "89.86",
  ]);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "ファイル", exact: true }).click();
  await page.getByRole("button", { name: "CSV 出力", exact: true }).click();
  const csv = await readFile(await (await download).path(), "utf8");
  expect(
    csv.trim().split("theta(deg),alpha(deg)")[1].trim().split("\n"),
  ).toHaveLength(41);
  await page.getByText("性能解析", { exact: true }).first().click();
  await expect(page.locator(".status")).toHaveText("固定形状の解析値");
  await expect(page.locator(".metric strong")).toHaveText([
    "50.83",
    "1199.04",
    "89.86",
  ]);

  await page.getByLabel("飛行速度").fill("17");
  await page.getByLabel("回転数").fill(String((60 * 17) / (2 * 1.287 * 1.52)));
  await expect(page.locator(".status")).toHaveText("固定形状の解析値");
  await expect(page.locator(".metric strong").last()).toHaveText("89.20");
  await page.getByLabel("抗力曲線").selectOption("reduced");
  await expect(page.locator(".status")).toHaveText("固定形状の解析値");
  await expect(page.locator(".metric strong").last()).toHaveText("87.89");
});

test("HAPS preset, linked station, and comparison reference", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "新規作成" }).click();
  await page.getByRole("button", { name: "HAPS 20 km" }).click();
  await expect(page.locator(".metric strong")).toHaveText([
    "136.00",
    "9000.00",
    "84.62",
  ]);
  await expect(page.locator(".caseRow option")).toHaveCount(2);
  const station = page.getByLabel("翼断面の半径位置");
  await station.press("End");
  await expect(page.locator(".viewerInfo")).toContainText("1.000");
  await page.getByTitle("根元側へ").click();
  await expect(station).toHaveValue("39");
  await page
    .locator(".chart .plot")
    .first()
    .click({ position: { x: 1, y: 35 } });
  await expect(station).toHaveValue("0");
  await expect(page.locator(".inspector h3")).toContainText("0.200");
  await page.getByText("比較", { exact: true }).click();
  await expect(page.locator(".limit")).toContainText("条件の影響");
  await page.getByLabel("差分の基準").selectOption({ index: 1 });
  await expect(page.locator("tbody tr").first()).toContainText("-8788.00");
  await expect(page.locator("tbody tr").last()).toContainText("基準");
  await expect(page.locator(".seriesKey span").last()).toContainText("基準");
  const first = page.locator(".comparison tbody tr").first();
  await expect(first.getByText(/120 rpm/)).toHaveCount(1);
  await page.getByText("条件を表示", { exact: true }).click();
  await expect(page.locator(".comparison")).toContainText("動粘度");
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoHorizontalOverflow(page);
  await page.getByRole("button", { name: "人力飛行機 01", exact: true }).click();
  await expect(page.locator("h1")).toHaveText("人力飛行機 01");
});

test("mobile operating curve, CSV and fixed-blade replay", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openReference(page);
  await page.getByText("性能解析", { exact: true }).first().click();
  await page.getByText("解析条件を編集").click();
  await page.getByRole("button", { name: "範囲解析", exact: true }).click();
  await page.getByLabel("変化させる条件").selectOption("rpm");
  await expect(page.getByRole("spinbutton", { name: "回転数" })).toHaveCount(0);
  await expect(
    page.getByRole("spinbutton", { name: "飛行速度" }),
  ).toBeVisible();

  await page.getByLabel("下限", { exact: true }).fill("200");
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByLabel("下限", { exact: true }).fill("100");
  await page.getByLabel("上限", { exact: true }).fill("140");
  await page.getByLabel("点数", { exact: true }).selectOption("5");
  await page.locator(".backResults").click();
  await page.getByLabel("表示指標").selectOption("power");
  await page.getByLabel("性能曲線の評価点").press("ArrowRight");
  await expect(page.locator(".sample strong")).toHaveText("130 rpm");
  const download = page.waitForEvent("download");
  await page.getByText("曲線 CSV").click();
  const lines = (await readFile(await (await download).path(), "utf8")).split(
    "\r\n",
  );
  expect(lines).toHaveLength(6);
  const point = lines[4].split(",");
  expect(point[1]).toBe("130");
  await expect(page.locator(".metric strong").nth(1)).toHaveText(
    Number(point[6]).toFixed(2),
  );
  await page.getByText("この点を単点解析へ").click();
  await expect(page.locator(".conditions")).toContainText("130 rpm");
  await expect(page.locator(".metric strong").nth(1)).toHaveText(
    Number(point[6]).toFixed(2),
  );
  await expect(page.locator(".comparison tbody tr")).toHaveCount(2);
  await expectNoHorizontalOverflow(page);
  await page.getByText("設計", { exact: true }).first().click();
  await expect(page.locator(".conditions")).toContainText("120 rpm");
});
test("automatic edits validate, keep focus and save only the latest successful design", async ({
  page,
}) => {
  await openReference(page);
  const rpm = page.getByLabel("回転数");
  const status = page.locator(".status");
  await expect(status).toHaveText("計算済み");
  const blades = page.getByLabel("翼枚数");
  await blades.fill("2.5");
  await expect(blades).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator(".export")).toBeDisabled();
  await blades.fill("2");
  await rpm.fill("140");
  await rpm.fill("150");
  await expect(status).toHaveText("計算済み");
  await expect(rpm).toBeFocused();
  await expect(page.locator(".conditions")).toContainText("150 rpm");
  await page.getByText("前の条件に戻す").click();
  await expect(page.locator(".conditions")).toContainText("120 rpm");
  await rpm.fill("130");
  await expect(status).toHaveText("計算済み");
  await page.reload();
  await expect(rpm).toHaveValue("130");
  await page.getByText("性能解析", { exact: true }).first().click();
  await expect(status).toHaveText("固定形状の解析値");
  await rpm.fill("0");
  await expect(page.getByRole("alert")).toContainText("回転数");
  await expect(page.locator(".export")).toBeDisabled();
  await rpm.fill("135");
  await expect(page.locator(".conditions")).toContainText("135 rpm");
  await page.getByText("設計", { exact: true }).first().click();
  await expect(rpm).toHaveValue("130");
});

test("weather, altitude, saved properties and manual override", async ({
  page,
}) => {
  await page.goto("/");
  const status = page.locator(".status");
  await expect(status).toHaveText("計算済み");
  await expect(page.getByLabel("空気密度")).toBeHidden();
  await expect(page.getByLabel("気温")).toBeHidden();
  await page.getByText("気象値から", { exact: true }).click();
  await expect(page.getByLabel("飛行高度")).toBeHidden();
  await page.getByLabel("気温").fill("20");
  await page.getByLabel("相対湿度").fill("50");
  await expect(status).toHaveText("計算済み");
  await expect(page.locator(".airReadout")).toContainText("1.198");
  await page.getByLabel("相対湿度").fill("101");
  await expect(page.getByRole("alert")).toContainText("相対湿度");
  await expect(page.locator(".export")).toBeDisabled();
  await page.reload();
  await expect(page.getByLabel("相対湿度")).toHaveValue("50");
  await page.getByText("物性値を直接", { exact: true }).click();
  await page.getByLabel("空気密度").fill("1.15");
  await page.getByLabel("動粘性係数").fill("0.000016");
  await expect(status).toHaveText("計算済み");
  await page.reload();
  await expect(page.getByLabel("空気密度")).toHaveValue("1.15");
  await expect(page.getByLabel("動粘性係数")).toHaveValue("0.000016");
  await page.getByText("気象値から", { exact: true }).click();
  await expect(page.getByLabel("気温")).toHaveValue("20");
  await expect(status).toHaveText("計算済み");
  await page.getByRole("button", { name: "新規作成" }).click();
  await page.getByRole("button", { name: "HAPS 20 km" }).click();
  await expect(page.getByLabel("飛行高度")).toHaveValue("20000");
  await expect(page.locator(".metric strong").first()).toHaveText("136.00");
  await page.getByText("性能解析", { exact: true }).first().click();
  await page.getByLabel("飛行高度").fill("10000");
  await expect(page.locator(".airReadout")).toContainText("-49.9 °C");
  await expect(page.locator(".airReadout")).toContainText("264.998 hPa");
  await expect(page.getByLabel("気温")).toBeHidden();
  await page.getByRole("button", { name: "気象値から" }).click();
  await expect(page.getByLabel("気温")).toHaveValue("-49.9");
  await expect(page.getByLabel("現地気圧")).toHaveValue("264.998");
  await expect(status).toHaveText("固定形状の解析値");
});

test("catalog drives polar, section shape, CSV and saved design", async ({
  page,
}) => {
  await openReference(page);
  await page.getByRole("button", { name: "翼型・断面" }).click();
  const select = page.getByLabel("翼型特性");
  await expect(select.locator("optgroup option")).toHaveCount(23);
  await select.selectOption("DAE51");
  await expect(page.locator(".metric strong").last()).toHaveText("89.34");
  await expect(page.locator(".foilCard")).toContainText("NeuralFoil");
  const outline = page.locator(".foilPlot polygon");
  const before = await outline.getAttribute("points");
  await select.selectOption("AG24");
  await expect(page.locator(".metric strong").last()).toHaveText("90.19");
  await expect(outline).not.toHaveAttribute("points", before!);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "ファイル", exact: true }).click();
  await page.getByRole("button", { name: "CSV 出力", exact: true }).click();
  const csv = await readFile(await (await download).path(), "utf8");
  expect(csv).toContain("NeuralFoil 0.4.3 AG24");
  const row = csv
    .split("theta(deg),alpha(deg)")[1]
    .trim()
    .split("\n")[25]
    .split(",")
    .map(Number);
  expect(row[7] / row[1]).toBeCloseTo(0.0841, 3);
  await page.reload();
  await page.getByRole("button", { name: "翼型・断面" }).click();
  await expect(select).toHaveValue("AG24");
  await select.selectOption("model");
  await expect(page.locator(".metric strong").last()).toHaveText("89.84");
});

test("range and single-point inputs never compete, metric and range survive edits", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("性能解析", { exact: true }).first().click();
  await expect(page.locator(".sweep")).toHaveCount(0);
  await page.getByRole("button", { name: "範囲解析", exact: true }).click();
  await expect(page.getByRole("spinbutton", { name: "飛行速度" })).toHaveCount(
    0,
  );
  await page.getByLabel("表示指標").selectOption("thrust");
  await page.getByLabel("変化させる条件").selectOption("pitch");
  await page.getByLabel("下限", { exact: true }).fill("-2");
  await page.getByLabel("上限", { exact: true }).fill("2");
  await page.getByRole("spinbutton", { name: "回転数" }).fill("125");
  await expect(page.locator(".sweepSummary")).toContainText("125 rpm");
  await expect(page.getByLabel("表示指標")).toHaveValue("thrust");
  await page.getByLabel("性能曲線の評価点").press("ArrowRight");
  await expect(page.locator(".selectedTitle")).toContainText("0.5 °");
  await page.getByText("この点を単点解析へ").click();
  await expect(page.getByLabel("取付角の増分")).toHaveValue("0.5");
  await expect(page.getByRole("spinbutton", { name: "回転数" })).toHaveValue(
    "125",
  );
  await page.getByRole("button", { name: "範囲解析", exact: true }).click();
  await expect(page.getByLabel("下限", { exact: true })).toHaveValue("-2");
  await expect(page.locator(".sample strong")).toHaveText("0.5 °");
});

test("inspect flight direction, optional metrics and CAD downloads", async ({
  page,
}) => {
  await openReference(page);
  await expect(page.locator(".status")).toHaveText("計算済み");
  await expect(page.locator(".chart")).toHaveCount(2);
  await expect(page.locator(".subMetric")).toHaveCount(0);
  await page.getByText("詳細指標", { exact: true }).click();
  await expect(page.locator(".subMetric")).toHaveCount(4);
  await page.getByText("正面", { exact: true }).click();
  await expect(page.locator(".flightLabel")).toContainText("手前");
  await page.getByText("側面", { exact: true }).click();
  await expect(page.locator(".flightLabel")).toHaveText("進行方向");
  await page.getByRole("button", { name: "CAD 出力" }).click();
  const modal = page.getByRole("dialog");
  await expect(modal).toBeVisible();
  await modal.getByLabel("翼弦の基準位置").fill("110");
  await expect(modal.getByText("STEP を保存")).toBeDisabled();
  await modal.getByLabel("翼弦の基準位置").fill("45");
  const download = async (name: string) => {
    const got = page.waitForEvent("download");
    await modal.getByText(name + " を保存", { exact: true }).click();
    return readFile(await (await got).path());
  };
  const step = (await download("STEP")).toString();
  expect(step).toContain("ISO-10303-21");
  expect(step).toContain("MANIFOLD_SOLID_BREP");
  await modal.getByText("STL", { exact: true }).click();
  const binary = await download("STL");
  expect(binary.length).toBe(84 + binary.readUInt32LE(80) * 50);
  await modal.getByText("DXF", { exact: true }).click();
  const dxf = (await download("DXF")).toString();
  expect(dxf).toContain("B1_LE");
  expect(dxf).toContain("B1_TE");
  await modal.getByText("XYZ CSV", { exact: true }).click();
  await modal.getByLabel("出力する翼").selectOption("all");
  await modal.getByLabel("正面（+Z 側）から見た回転方向").selectOption("cw");
  await modal.getByText("詳細 · 翼型座標の差し替え").click();
  const load = (text: string) =>
    modal
      .getByLabel("翼型座標（任意）")
      .setInputFiles({
        name: "example.dat",
        mimeType: "text/plain",
        buffer: Buffer.from(text),
      });
  await load("invalid");
  await expect(modal.getByRole("alert")).toBeVisible();
  await load("Sample\n1 0\n.75 .05\n.25 .07\n0 0\n.25 -.03\n.75 -.02\n1 0");
  await expect(modal.getByText(/適用中 · example.dat/)).toBeVisible();
  const csv = (await download("XYZ CSV")).toString().trim().split("\r\n");
  expect(csv).toHaveLength(9509);
  await modal.getByLabel("閉じる").click();
  await expect(page.locator(".metric strong").first()).toHaveText("28.08");
});

test("翼端軌跡の前進量と通常回転の切り替え", async ({ page }) => {
  await openReference(page);
  const preview = page.locator(".preview");
  await preview.getByRole("button", { name: "翼端軌跡" }).click();
  await expect(preview).toContainText("J 1.250");
  await expect(preview).toContainText("4.00 m / 回転");
  await preview.getByTitle("一時停止").click();
  await preview.getByRole("button", { name: "側面" }).click();
  await preview.getByTitle("軌跡を再生").click();
  await page.getByLabel("回転数").fill("150");
  await expect(preview).toContainText("J 1.000");
  await expect(preview).toContainText("3.20 m / 回転");
  await preview.getByRole("button", { name: "3D 形状" }).click();
  await preview.getByTitle("回転", { exact: true }).click();
  await expect(preview.getByTitle("一時停止")).toBeVisible();
  await expect(preview).toContainText("r/R");
});

test("固定形状の解析で空力分布を読み、設計点へ戻す", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("aside")).toBeVisible();
  await expect(page.getByTitle(/条件パネルを/)).toHaveCount(0);
  await page.getByText("性能解析", { exact: true }).first().click();
  await page.getByLabel("回転数").fill("145");
  await expect(page.locator(".conditions")).toContainText("145 rpm");
  await expect(page.locator(".chart h3")).toHaveText(["迎角 °", "揚力係数 Cl"]);
  await page.locator(".chart .plot").first().hover();
  await expect(page.locator(".cursorLine")).toHaveCount(2);
  const tooltip = await page.locator(".cursorLine > div").first().boundingBox();
  expect(tooltip!.width).toBeGreaterThan(95);
  expect(tooltip!.height).toBeLessThan(140);
  await expect(page.locator(".comparison")).toBeHidden();
  await page.getByText("設計点と解析点を表で比較").click();
  await expect(page.locator(".comparison")).toBeVisible();
  await page.getByText("設計点に戻す").click();
  await expect(page.getByLabel("回転数")).toHaveValue("120");
  await expect(page.locator(".conditions")).toContainText("120 rpm");
});

test("削除と未計算の変更破棄はアプリ内で確認する", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".status")).toHaveText("計算済み");
  const modal = page.getByRole("alertdialog");
  const rpm = page.getByLabel("回転数");
  await rpm.fill("-1");
  await page.getByText("比較", { exact: true }).click();
  await expect(modal).toContainText("未計算の変更");
  await expect(modal.getByText("キャンセル")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
  await expect(rpm).toHaveValue("-1");
  await page.getByText("比較", { exact: true }).click();
  await modal.getByText("破棄する").click();
  await expect(page.locator("h1")).toHaveText("設計案の比較");
  await page.getByText("設計", { exact: true }).click();
  await expect(rpm).toHaveValue("120");
  await page.getByTitle("複製して編集").click();
  await expect(page.locator(".status")).toHaveText("計算済み");
  const remove = page.getByTitle("削除", { exact: true });
  await remove.click();
  await expect(modal).toContainText("人力飛行機 01 複製 1");
  await modal.getByText("キャンセル").click();
  await expect(remove).toBeFocused();
  await expect(page.locator(".caseRow option")).toHaveCount(2);
  await page.setViewportSize({ width: 320, height: 740 });
  await page.getByText("設計条件を編集").click();
  await remove.click();
  await expect(modal.getByText("キャンセル")).toBeFocused();
  await modal.getByText("削除する").click();
  await expect(modal).toHaveCount(0);
  await expect(page.locator(".caseRow option")).toHaveCount(1);
  await page.reload();
  await expect(page.locator("h1")).toHaveText("人力飛行機 01");
});

test("回転方向は設計案ごとに保存し、3DとCADで共有する", async ({ page }) => {
  await openReference(page);
  const rotation = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const cw = rotation("時計回り");
  const ccw = rotation("反時計回り");
  await expect(ccw).toHaveAttribute("aria-pressed", "true");
  await rotation("正面").click();
  await cw.click();
  await expect(rotation("正面")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".flightLabel")).toContainText("手前");
  await expect(page.locator(".inspector g")).toHaveAttribute("transform", /scale\(-1 1\)/);
  await page.reload();
  await expect(cw).toHaveAttribute("aria-pressed", "true");
  await page.getByTitle("複製して編集").click();
  await expect(cw).toHaveAttribute("aria-pressed", "true");
  await rotation("CAD 出力").click();
  const modal = page.getByRole("dialog");
  const select = modal.getByLabel("正面（+Z 側）から見た回転方向");
  await expect(select).toHaveValue("cw");
  await select.selectOption("ccw");
  await modal.getByLabel("閉じる").click();
  await expect(ccw).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("設計案", { exact: true }).selectOption({ index: 0 });
  await expect(cw).toHaveAttribute("aria-pressed", "true");
  await page.setViewportSize({ width: 320, height: 740 });
  await rotation("翼端軌跡").click();
  await ccw.click();
  await expect(ccw).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTitle("一時停止")).toBeVisible();
  await expect(page.locator(".metric strong")).toHaveText([
    "28.08", "250.00", "89.84",
  ]);
});

test("翼型・断面で一括編集、補間、位置の検証、保存を行う", async ({ page }) => {
  await openReference(page);
  await page.getByLabel("ハブ半径").fill("0.2");
  await page.getByRole("button", { name: "翼型・断面" }).click();
  await page.getByLabel("設計 Cl", { exact: true }).fill("0.7");
  await page.getByLabel("翼厚比", { exact: true }).fill("10");
  await page.getByText("位置ごと", { exact: true }).click();
  const cl = (name: string) =>
    page.getByLabel(name + " の設計 Cl", { exact: true });
  await expect(cl("ハブ端")).toHaveValue("0.7");
  await expect(cl("翼端")).toHaveValue("0.7");
  await cl("翼端").fill("0.9");
  await expect(page.locator(".status")).toHaveText("計算済み");
  const before = await page.locator(".metric strong").allTextContents();
  await page.getByTitle("断面を追加").click();
  const pos = page.getByLabel("中間 1 の位置 (%)");
  await expect(pos).toHaveValue("50");
  await expect(cl("中間 1")).toHaveValue("0.8");
  await expect(page.locator(".stationPicker [data-active=true]")).toContainText(
    "0.900",
  );
  await expect(page.locator(".status")).toHaveText("計算済み");
  await expect(page.locator(".metric strong")).toHaveText(before);
  await pos.fill("100");
  await expect(page.getByRole("alert")).toContainText("昇順");
  await pos.fill("40");
  await expect(page.locator(".stationPicker [data-active=true]")).toContainText(
    "0.760",
  );
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.reload();
  await page.getByRole("button", { name: "翼型・断面" }).click();
  await expect(pos).toHaveValue("40");
  await cl("中間 1").focus();
  await page.getByText("全体を一括", { exact: true }).click();
  await page.getByText("キャンセル", { exact: true }).click();
  await expect(cl("翼端")).toHaveValue("0.9");
  await page.getByTitle("断面を削除").click();
  await expect(pos).toHaveCount(0);
  await page.getByText("全体を一括", { exact: true }).click();
  await page.getByText("全体に適用", { exact: true }).click();
  await expect(page.getByLabel("設計 Cl", { exact: true })).toHaveValue("0.7");
  await page.setViewportSize({ width: 360, height: 740 });
  await page.getByText("設計条件を編集").click();
  await page.getByText("位置ごと", { exact: true }).click();
  await page.getByTitle("断面を追加").click();
  await expect(cl("中間 1")).toHaveValue("0.7");
  await expectNoHorizontalOverflow(page);
});

test("smooth design respects the spar and replays the geometry", async ({
  page,
}) => {
  await openReference(page);
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.getByRole("button", { name: "翼型・断面" }).click();
  await page.getByLabel("翼型特性").selectOption("nal");
  await page.getByLabel("循環に応じた設計 Cl").selectOption("smooth");
  await page.getByLabel("桁に必要な厚みを確保").check();
  await page.getByLabel("必要な翼厚").fill("24");
  await page.getByLabel("別の飛行速度も評価").check();
  await expect(page.locator(".status")).toHaveText("計算済み", {
    timeout: 15000,
  });
  await expect(page.locator(".conditions").last()).toContainText("第2速度");
  await expect(page.locator(".inspector")).toContainText("桁位置の翼厚");
  await page.getByLabel("翼断面の半径位置").press("Home");
  const depth = page
    .locator(".inspector dl div")
    .filter({ hasText: "桁位置の翼厚" })
    .locator("dd");
  expect(parseFloat(await depth.innerText())).toBeGreaterThanOrEqual(24);
  const readings = await page.locator(".metric strong").allTextContents();
  await page.getByText("性能解析", { exact: true }).first().click();
  await expect(page.locator(".status")).toHaveText("固定形状の解析値");
  await expect(page.locator(".metric strong")).toHaveText(readings);
});
test("shaft speed is a result for driven operating points", async ({
  page,
}) => {
  await openReference(page);
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.getByText("性能解析", { exact: true }).first().click();
  await page.getByLabel("駆動条件").selectOption("power");
  await page.getByLabel("飛行速度", { exact: true }).fill("9");
  await expect(page.locator(".conditions")).toContainText("126.89 rpm", {
    timeout: 12000,
  });
  await page.getByText("詳細指標", { exact: true }).click();
  await expect(
    page.getByRole("img", { name: "負荷と供給の交点 126.89 rpm" }),
  ).toBeVisible({ timeout: 12000 });
  await page.getByLabel("駆動条件").selectOption("human");
  await expect(page.locator(".conditions")).toContainText("ケイデンス", {
    timeout: 12000,
  });
  await page.getByLabel("駆動条件").selectOption("motor");
  await expect(page.locator(".conditions")).toContainText("モーター", {
    timeout: 12000,
  });
  await page.getByRole("button", { name: "範囲解析", exact: true }).click();
  await expect(
    page.getByLabel("変化させる条件").locator('option[value="rpm"]'),
  ).toHaveCount(0);
  await page.getByLabel("表示指標").selectOption("rpm");
  await expect(page.locator(".curveTitle").first()).toContainText(
    "飛行速度と回転数",
  );
  await page.getByLabel("点数", { exact: true }).selectOption("5");
  await page.getByLabel("下限", { exact: true }).fill("7");
  await page.getByLabel("上限", { exact: true }).fill("9");
  await expect(page.locator(".selectedTitle")).toContainText("運転点", {
    timeout: 15000,
  });
  await page.getByText("この点を単点解析へ").click();
  await expect(page.locator(".conditions")).toContainText("モーター");
});

test("人力飛行機の巡航点とペダル出力が整合する", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".metric strong")).toHaveText([
    "25.63", "212.00", "90.05",
  ]);
  await page.getByText("性能解析", { exact: true }).first().click();
  await page.getByLabel("駆動条件").selectOption("human");
  for (const [i, power] of ["238.18", "223.16", "218.15"].entries()) {
    await expect(page.getByLabel("出力" + (i + 1), { exact: true })).toHaveValue(power);
  }
  await expect(page.locator(".conditions")).toContainText("120.00 rpm");
  await expect(page.locator(".conditions")).toContainText("ケイデンス 90.0 rpm");
});
