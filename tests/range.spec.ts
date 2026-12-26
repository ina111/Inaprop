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
