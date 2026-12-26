import type { Design } from "../model";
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
  count: number;
};
export function defaultRange(
  d: Design,
  axis: Axis = "speed",
  count = 9,
): RangeSettings {
  const center = d[axis],
    span = axis === "pitch" ? 4 : center * 0.4;
  const number = (v: number) => String(Number(v.toPrecision(10)));
  return {
    axis,
    lower: number(center - span),
    upper: number(center + span),
    count,
  };
}
export function rangeError({ axis, lower, upper }: RangeSettings) {
  if (!lower || !upper || !Number.isFinite(+upper - +lower))
    return "下限と上限を入力してください。";
  if (axis !== "pitch" && +lower <= 0)
    return axes[axis][0] + "は正の値にしてください。";
  if (+lower >= +upper) return "上限は下限より大きくしてください。";
  return "";
}

export const sampleCounts = [5, 9, 17, 33] as const;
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
