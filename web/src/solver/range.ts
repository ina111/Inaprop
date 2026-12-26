import { haps, type Design } from "../model";
import { conditions, deriveAir, standard } from "../design/weather";
export const operatingAxes = ["speed", "rpm", "pitch"] as const;
export const environmentAxes = ["temperature", "humidity", "altitude"] as const;
export const axes = {
  speed: ["飛行速度", "m/s"],
  rpm: ["回転数", "rpm"],
  pitch: ["取付角の増分", "°"],
  temperature: ["気温", "°C"],
  humidity: ["相対湿度", "%"],
  altitude: ["飛行高度", "m"],
} as const;
export type Axis = keyof typeof axes;
export type EnvironmentAxis = Exclude<Axis, (typeof operatingAxes)[number]>;
export function environmental(axis: Axis): axis is EnvironmentAxis {
  return environmentAxes.some((k) => k === axis);
}
export function referenceWeather(d: Design) {
  return (
    d.weather ?? standard(d.rho === haps.rho && d.nu === haps.nu ? 20000 : 0)
  );
}
export function axisValue(d: Design, axis: Axis) {
  return environmental(axis) ? conditions(referenceWeather(d))[axis] : d[axis];
}
function weatherAt(d: Design, axis: EnvironmentAxis, value: number) {
  return axis === "altitude"
    ? standard(value)
    : { ...conditions(referenceWeather(d)), [axis]: value };
}
export function atValue(d: Design, axis: Axis, value: number): Design {
  if (!environmental(axis)) return { ...d, [axis]: value };
  const weather = weatherAt(d, axis, value);
  const air = deriveAir(weather);
  if ("message" in air) throw new Error(air.message);
  return { ...d, directAir: false, weather, ...air };
}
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
  const center = axisValue(d, axis);
  if (axis === "humidity") return { axis, lower: "0", upper: "100" };
  if (axis === "temperature")
    return {
      axis,
      lower: String(Math.max(-100, +(center - 15).toFixed(6))),
      upper: String(Math.min(200, +(center + 15).toFixed(6))),
    };
  if (axis === "altitude")
    return {
      axis,
      lower: String(Math.max(Math.min(0, center), center - 2000)),
      upper: String(Math.min(32000, center + 2000)),
    };
  const span = axis === "pitch" ? 4 : center * 0.4;
  const number = (v: number) => String(Number(v.toPrecision(10)));
  return {
    axis,
    lower: number(center - span),
    upper: number(center + span),
  };
}
export function rangeError({ axis, lower, upper }: RangeSettings, d: Design) {
  if (!lower || !upper || !Number.isFinite(+upper - +lower))
    return "下限と上限を入力してください。";
  if ((axis === "speed" || axis === "rpm") && +lower <= 0)
    return axes[axis][0] + "は正の値にしてください。";
  if (+lower >= +upper) return "上限は下限より大きくしてください。";
  if (environmental(axis)) {
    for (const v of [+lower, +upper]) {
      const air = deriveAir(weatherAt(d, axis, v));
      if ("message" in air) return air.message;
    }
  }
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
  return Array.from({ length: count }, (_, i) =>
    atValue(d, axis, i === count - 1 ? hi : lo + (hi - lo) * (i / (count - 1))),
  );
}
