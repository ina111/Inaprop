import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { openReference } from "./reference";

test("changing a running sweep preserves the final RPM grid in CSV", async ({
  page,
}) => {
  await openReference(page);
  await page.getByText("性能解析", { exact: true }).first().click();
  await expect(page.getByLabel("点数")).toHaveCount(0);
  await page.getByLabel("変化させる条件").selectOption("rpm");
  const plot = page.getByRole("slider", { name: "回転数の選択" });
  await expect(plot).toHaveAttribute("aria-valuenow", "120");
  await expect(plot.locator("b")).toHaveCount(1);
  await plot.press("ArrowRight");
  await expect(plot).toHaveAttribute("aria-valuenow", "120.75");
  const box = (await plot.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 25);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width, box.y + 25, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator(".sample strong")).toHaveText("168 rpm");
  await page.getByRole("button", { name: /最高効率/ }).click();
  await expect(plot).not.toHaveAttribute("aria-valuenow", "168");
  const download = page.waitForEvent("download");
  await page.getByText("曲線 CSV").click();
  const csv = await readFile(await (await download).path(), "utf8");
  const rows = csv
    .trim()
    .split("\r\n")
    .slice(1)
    .map((line) => line.split(","));
  expect(rows.map((row) => +row[1])).toEqual(
    Array.from({ length: 129 }, (_, i) => 72 + i * 0.75),
  );
  expect(+rows[64][6]).toBeCloseTo(250, 3);
  expect(rows[64].at(-1)).toBe("ok");
});

test("プロペラの負荷と全機の必要動力を区別し、負の推力と軸動力を別々に説明する", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByLabel("ハブ半径")).toHaveValue("0.1");
  await page.getByText("性能解析", { exact: true }).first().click();
  const guide = page.getByRole("region", { name: "性能の読み方" });
  await expect(guide).toContainText("全機抗力");
  await expect(guide).toContainText("最高効率でも");
  await page.getByLabel("表示指標").selectOption("power");
  await expect(guide).toContainText(
    "水平飛行に必要な動力が減ったとは限りません",
  );
  await expect(page.locator(".pairedLoad")).toContainText("25.621 N");
  await guide.getByText("水平飛行に必要な動力の求め方").click();
  await expect(guide.locator("details[open] ol")).toContainText(
    "全機抗力 [N] × 飛行速度",
  );
  const plot = page.getByRole("slider", { name: "飛行速度の選択" });
  await plot.press("End");
  await expect(guide).toContainText("推力が負");
  await expect(guide).not.toContainText("軸動力が負");
  await page.getByLabel("上限", { exact: true }).fill("11");
  await plot.press("End");
  await expect(guide).toContainText("軸動力が負");
});

test("人力特性の運転点からクランク負荷を求め、解析条件に合わせて説明を変える", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("性能解析", { exact: true }).first().click();
  const guide = page.getByRole("region", { name: "性能の読み方" });
  const load = guide.locator(".pedalLoad");
  await guide.getByText("人力飛行機で確認すること").click();
  await expect(guide.getByText(/離陸後に加速/)).toBeVisible();
  await expect(load).toHaveCount(0);
  await page.getByLabel("駆動条件").selectOption("human");
  await expect(load).toContainText("223.2 W");
  await expect(load).toContainText("90.0 rpm");
  await expect(load).toContainText("23.7 N·m");
  await page.getByLabel("変化させる条件").selectOption("pitch");
  await guide.getByText("人力飛行機で確認すること").click();
  await expect(guide.getByText(/固定ピッチ機/)).toBeVisible();
  await expect(load).toContainText("223.2 W");
  await page
    .getByRole("slider", { name: "取付角の増分の選択" })
    .press("PageUp");
  await expect(load).not.toContainText("90.0 rpm");
  await page.getByLabel("駆動条件").selectOption("motor");
  await expect(page.locator(".selectedTitle")).toContainText("モーター");
  await expect(guide).toBeVisible();
  await expect(guide.locator(".humanGuide")).toHaveCount(0);
  await expect(load).toHaveCount(0);
});

test("気温と相対湿度の曲線で物性値を更新し、選択した気象値を引き継ぐ", async ({
  page,
}) => {
  await openReference(page);
  await page.getByText("性能解析", { exact: true }).first().click();
  const axis = page.getByLabel("変化させる条件");
  await axis.selectOption("temperature");
  const temp = page.getByRole("slider", { name: "気温の選択" });
  await expect(temp).toHaveAttribute("aria-valuenow", "15");
  await page.getByRole("spinbutton", { name: "相対湿度" }).fill("50");
  await temp.press("End");
  await expect(page.locator(".sample strong")).toHaveText("30 °C");
  await axis.selectOption("humidity");
  await expect(page.getByRole("spinbutton", { name: "気温" })).toHaveValue(
    "30",
  );
  const humidity = page.getByRole("slider", { name: "相対湿度の選択" });
  await expect(humidity).toHaveAttribute("aria-valuenow", "50");
  await page.getByLabel("上限", { exact: true }).fill("101");
  await expect(page.locator("main .limit").first()).toContainText("0〜100");
  await page.getByLabel("上限", { exact: true }).fill("100");
  await humidity.press("End");
  const download = page.waitForEvent("download");
  await page.getByText("曲線 CSV").click();
  const lines = (await readFile(await (await download).path(), "utf8")).split(
    "\r\n",
  );
  const dry = lines[1].split(",").map(Number),
    wet = lines.at(-1)!.split(",").map(Number);
  expect(wet[3]).toBeLessThan(dry[3]);
  expect(wet[4]).toBeGreaterThan(dry[4]);
  expect(wet[5]).not.toEqual(dry[5]);
  expect(wet.slice(-4, -1)).toEqual([30, 100, 1013.25]);
  await axis.selectOption("speed");
  await expect(page.getByRole("spinbutton", { name: "相対湿度" })).toHaveValue(
    "100",
  );
});

test("HAPSは標準大気の20 kmを中心に高度を比較する", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "新規作成" }).click();
  await page.getByRole("button", { name: "HAPS 20 km" }).click();
  await expect(page.locator(".status")).toHaveText("計算済み");
  await page.getByText("性能解析", { exact: true }).first().click();
  await page.getByLabel("変化させる条件").selectOption("altitude");
  const height = page.getByRole("slider", { name: "飛行高度の選択" });
  await expect(height).toHaveAttribute("aria-valuenow", "20000");
  await expect(page.locator(".selectedAir")).toContainText("-56.5 °C");
  await page.setViewportSize({ width: 375, height: 812 });
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 1280, height: 800 });
  await height.press("Home");
  await expect(page.locator(".sample strong")).toHaveText("18000 m");
  await page.getByLabel("変化させる条件").selectOption("temperature");
  await expect(page.getByRole("spinbutton", { name: "現地気圧" })).toHaveValue(
    /^75\./,
  );
});
