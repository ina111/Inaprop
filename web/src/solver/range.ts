import type { Design } from "../model";
export const operatingAxes = ["speed", "rpm", "pitch"] as const;
export const axes = {
  speed: ["飛行速度", "m/s"],
  rpm: ["回転数", "rpm"],
  pitch: ["取付角の増分", "°"],
} as const;
export type Axis = keyof typeof axes;
export type RangeSettings = {
  axis: Axis;
  lower: string;
  upper: string;
};
// Solving for shaft speed requires multiple wake calculations per condition.
export function curveSize(d: Pick<Design, "drive">) {
  return d.drive ? 33 : 129;
}
export function defaultRange(d: Design, axis: Axis = "speed"): RangeSettings {
  const center = d[axis];
  const span = axis === "pitch" ? 4 : center * 0.4;
  const number = (v: number) => String(Number(v.toPrecision(10)));
  return {
    axis,
    lower: number(center - span),
    upper: number(center + span),
  };
}
export function rangeError({ axis, lower, upper }: RangeSettings) {
  if (!lower || !upper || !Number.isFinite(+upper - +lower))
    return "下限と上限を入力してください。";
  if ((axis === "speed" || axis === "rpm") && +lower <= 0)
    return axes[axis][0] + "は正の値にしてください。";
  if (+lower >= +upper) return "上限は下限より大きくしてください。";
  return "";
}

export function selectedIndex(
  range: RangeSettings,
  value: number,
  count: number,
) {
  const lo = +range.lower,
    hi = +range.upper;
  return Math.max(
    0,
    Math.min(count - 1, Math.round(((value - lo) / (hi - lo)) * (count - 1))),
  );
}
export const sampleCounts = [5, 9, 17, 33, 65, 129] as const;
export function rangeDesigns(
  d: Design,
  axis: Axis,
  lo: number,
  hi: number,
  count: number,
) {
  return Array.from({ length: count }, (_, i) => ({
    ...d,
    [axis]: lo + (hi - lo) * (i / (count - 1)),
  }));
}
