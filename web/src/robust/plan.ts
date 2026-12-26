import { humanDrive, humanAircraft, haps } from "../model";
import type { Result, Design, Drive } from "../model";
import { inputError } from "../design/validate";

export type Stage = {
  name: string;
  speed: number;
  min: number;
  altitude: number | null;
  demand: number | null;
  required: boolean;
  setting: number;
  prior?: Partial<Record<Drive["kind"], number>>;
};
export const resolutions = [3, 5, 9] as const;
export const axisNames = {
  speed: "設計速度",
  power: "設計軸動力",
  radius: "半径",
  rpm: "設計回転数",
  ratio: "変速比",
};
export type Axis = keyof typeof axisNames;
export const axes = Object.keys(axisNames) as Axis[];
export type Variant = Record<Axis, number>;
export type Plan = Variant & {
  diameterLimit?: number | null;
  levels: (typeof resolutions)[number];
  stages: Stage[];
  drive: Drive;
  maxPower: number | null;
  maxRpm: number | null;
  strict: boolean;
  drag: number;
  angle: number;
  loss: number;
  midpoints: boolean;
};
export type Stress = { angle: number; drag: number; loss: number };
// Example loads are illustrative, independent of the propeller calculation.
export function exampleName(d: Design) {
  const matches = (a: Design) =>
    d.speed === a.speed &&
    d.power === a.power &&
    d.rpm === a.rpm &&
    d.rho === a.rho;
  return matches(humanAircraft) ? "人力飛行機" : matches(haps) ? "HAPS" : null;
}
export function defaultPlan(d: Design, result: Pick<Result, "thrust">): Plan {
  const example = exampleName(d);
  const high = example === "HAPS";
  const drive: Drive =
    example === "人力飛行機" ? humanDrive() : { kind: "power", value: d.power };
  const stages: [string, number, number, number, number][] = !example
    ? [
        [
          "設計点",
          d.speed,
          +result.thrust.toFixed(4) || result.thrust,
          60,
          d.power,
        ],
      ]
    : high
      ? [
          ["巡航", 56, 110, 60, d.power],
          ["高速", 60, 123, 10, d.power],
        ]
      : [
          ["巡航", 7.45, 21, 20, 100],
          ["加速", 7, 25, 1, 100],
        ];
  return {
    drive,
    levels: 3,
    speed: 5,
    power: 10,
    radius: 0,
    rpm: 0,
    ratio: 0,
    drag: example ? 5 : 0,
    angle: 0,
    loss: 0,
    midpoints: false,
    strict: false,
    maxPower: null,
    maxRpm: null,
    stages: stages.map(([name, speed, demand, min, setting]) => ({
      name,
      speed,
      demand,
      min,
      setting,
      required: true,
      altitude: null,
    })),
  };
}
export const worstMetric = {
  label: "最小軸動力余裕",
  unit: "W",
  key: "power_margin_W",
};
export function planError(plan: Plan, d: Design) {
  const error = inputError({ ...d, drive: plan.drive });
  if (error) return error.message;

  if (plan.diameterLimit != null && !(plan.diameterLimit > 0))
    return "直径上限は正の値か空欄にしてください。";
  if (!plan.drive)
    return "必要推力を指定した比較では駆動側の上限を選択してください。";
  if (plan.stages.some((s) => !(s.demand != null && s.demand > 0)))
    return "全区間に正の必要推力を指定してください。";
  if (
    axes
      .map((k) => plan[k])
      .some((x) => !Number.isFinite(x) || x < 0 || x >= 100)
  )
    return "再設計の変更幅は 0 以上 100% 未満にしてください。";
  if (candidateCount(plan) > 729)
    return "729 案を超えます。探索点を減らすか、変更幅を 0 にして固定してください。";
  if (d.radius * (1 - plan.radius / 100) <= d.hub)
    return "探索する最小半径がハブ半径以下です。";
  if (!plan.stages.some((s) => s.required))
    return "必須区間を1つ以上指定してください。";
  for (const [i, s] of plan.stages.entries()) {
    if (
      !s.name.trim() ||
      !(s.speed > 0 && s.min > 0 && s.setting > 0) ||
      !(s.demand == null || s.demand >= 0) ||
      !(s.altitude == null || (s.altitude >= -500 && s.altitude <= 32000))
    )
      return (
        i +
        1 +
        "行目の区間名、正の速度・時間・駆動値、必要推力、高度を確認してください。"
      );
  }
  if ([plan.maxPower, plan.maxRpm].some((x) => x != null && !(x > 0)))
    return "上限は正の数か空欄にしてください。";
  if (
    [plan.drag, plan.angle, plan.loss, plan.ratio].some(
      (x) => !Number.isFinite(x) || x < 0,
    ) ||
    Math.max(plan.loss, plan.ratio) >= 100
  )
    return "変動幅は0以上、出力低下・変速比は100%未満にしてください。";
  if (
    plan.midpoints &&
    plan.stages.some((s) => s.altitude === null) &&
    plan.stages.some((s) => s.altitude !== null)
  )
    return "中間点の検証には高度を全行で指定するか、全行空欄にしてください。";
}
const both = (v: number) => (v ? [0, -v, v] : [0]);
export function activeAxes(p: Plan) {
  return axes.filter((k) => p[k] > 0 && (k !== "ratio" || "ratio" in p.drive));
}
export function candidateCount(p: Plan) {
  return p.levels ** activeAxes(p).length;
}
export function grid(p: Plan) {
  return activeAxes(p).map((key) => {
    const span = p[key],
      values = both(span);
    if (p.levels >= 5) values.push(-span / 2, span / 2);
    if (p.levels === 9)
      values.push(-span * 0.75, -span / 4, span / 4, span * 0.75);
    return { key, values, span };
  });
}
export function variants(p: Plan) {
  const zero: Variant = { radius: 0, rpm: 0, ratio: 0, speed: 0, power: 0 };
  return grid(p).reduce<Variant[]>(
    (pool, { key, values }) =>
      pool.flatMap((v) => values.map((value) => ({ ...v, [key]: value }))),
    [zero],
  );
}
export function stresses(p: Plan) {
  const all: Stress[] = [];
  for (const angle of both(p.angle))
    for (const drag of p.drag ? [0, p.drag] : [0])
      for (const loss of p.loss && p.drive ? [0, p.loss] : [0])
        all.push({ angle, drag, loss });
  return all;
}
export function stages(p: Plan): Stage[] {
  if (!p.midpoints) return p.stages;
  return [
    ...p.stages,
    ...p.stages.slice(1).map((s, i) => {
      const a = p.stages[i];
      return {
        name: a.name + " → " + s.name,
        speed: (s.speed + a.speed) / 2,
        min: 0,
        required: s.required && a.required,
        altitude:
          a.altitude == null || s.altitude == null
            ? null
            : (a.altitude + s.altitude) / 2,
        demand:
          a.demand == null || s.demand == null
            ? null
            : (a.demand + s.demand) / 2,
        setting: (s.setting + a.setting) / 2,
      };
    }),
  ];
}
export function transmission(d: Drive, v: Variant) {
  return "ratio" in d ? { ...d, ratio: d.ratio * (1 + v.ratio / 100) } : d;
}
export function adjusted(d: Design, v: Variant): Design {
  if (v.radius || v.rpm || v.speed || v.power)
    return {
      ...d,
      speed: d.speed * (1 + v.speed / 100),
      power: d.power * (1 + v.power / 100),
      radius: d.radius * (1 + v.radius / 100),
      rpm: d.rpm * (1 + v.rpm / 100),
    };
  return d;
}
export function candidate(base: Design, plan: Plan, variant: Variant) {
  return {
    design: adjusted(base, variant),
    study: { ...plan, drive: transmission(plan.drive, variant) },
  };
}
