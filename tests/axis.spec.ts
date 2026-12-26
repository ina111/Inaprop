import { expect, test } from "@playwright/test";
import { horizontalTicks, verticalAxis } from "../web/src/results/axis";

test("目盛り間隔に合わせた桁数と工学表記", () => {
  const labels = (values: number[]) =>
    verticalAxis(values).ticks.map((t) => t.label);
  expect(labels([42.516, 90.19])).toEqual(["90", "80", "70", "60", "50", "40"]);
  expect(labels([2, 3])).toEqual(["3.00", "2.75", "2.50", "2.25", "2.00"]);
  expect(labels([-0.1, 0.1])).toEqual([
    "0.10",
    "0.05",
    "0.00",
    "-0.05",
    "-0.10",
  ]);
  expect(verticalAxis([0.000223, 0.000234]).exp).toBe(-6);
  expect(verticalAxis([100000, 120000]).exp).toBe(3);
  for (const values of [
    [0, 0],
    [45, 45],
    [1, 1.0000000001],
    [-9, 5],
    [0.0024, 0.0026],
    [-1e-8, 1e-8],
  ]) {
    for (const zero of [true, false]) {
      const { ticks, y } = verticalAxis(values, zero);
      expect(ticks.length).toBeGreaterThan(1);
      expect(new Set(ticks.map((t) => t.label)).size).toBe(ticks.length);
      for (const v of values) {
        expect(y(v)).toBeGreaterThanOrEqual(0);
        expect(y(v)).toBeLessThanOrEqual(100);
      }
    }
  }
});

test("横軸は解析範囲を変えずに読みやすい間隔で目盛りを置く", () => {
  const ticks = horizontalTicks(4.47, 10.43, 780);
  expect(ticks.map((t) => t.label)).toEqual(["5", "6", "7", "8", "9", "10"]);
  expect(ticks[0].left).toBeCloseTo((100 * (5 - 4.47)) / (10.43 - 4.47));
  expect(horizontalTicks(4.47, 10.43, 240).map((t) => t.label)).toEqual([
    "6",
    "8",
    "10",
  ]);
  expect(horizontalTicks(-4, 4, 780)[4]).toEqual({ label: "0", left: 50 });
  expect(horizontalTicks(100, 140, 780).map((t) => +t.label)).toEqual([
    100, 105, 110, 115, 120, 125, 130, 135, 140,
  ]);
  for (const [lo, hi] of [
    [0.1, 0.9],
    [-0.005, 0.001],
    [120.0001, 120.0009],
  ]) {
    const narrow = horizontalTicks(lo, hi, 240);
    expect(narrow.length).toBeGreaterThan(1);
    expect(new Set(narrow.map((t) => t.label)).size).toBe(narrow.length);
    for (const tick of narrow)
      expect(+tick.label).toBeCloseTo(lo + ((hi - lo) * tick.left) / 100, 12);
  }
});
