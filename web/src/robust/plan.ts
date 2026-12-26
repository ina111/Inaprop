import { humanDrive } from "../model";
import type { Adjustment, Design, Drive } from "../model";
import { inputError } from "../design/validate";

export type Stage = {
  name: string;
  speed: number;
  min: number;
  altitude: number | null;
  demand: number | null;
  required: boolean;
  setting: number;
  prior?: Partial<Record<Drive["kind"] | "rpm", number>>;
};
export const resolutions = [3, 5, 9] as const;
export type Plan = {
  mission?: { radius: number; rpm: number; diameterLimit?: number | null };
  levels?: (typeof resolutions)[number];
  stages: Stage[];
  drive?: Drive;
  maxPower: number | null;
  maxRpm: number | null;
  strict: boolean;
  drag: number;
  angle: number;
  loss: number;
  chord: number;
  twist: number;
  ratio: number;
  midpoints: boolean;
};
export type Variant = Adjustment & {
  ratio: number;
  radius?: number;
  rpm?: number;
};
export type Stress = { angle: number; drag: number; loss: number };
export function defaultPlan(d: Design): Plan {
  return {
    stages: [0.9, 1, 1.1].map((x, i) => ({
      name: ["低速", "設計点", "高速"][i],
      speed: +(x * d.speed).toPrecision(6),
      min: 1,
      altitude: null,
      demand: null,
      required: true,
      setting: d.rpm,
    })),
    maxPower: null,
    maxRpm: null,
    strict: false,
    drag: 0,
    angle: 0,
    loss: 0,
    levels: 5,
    chord: 5,
    twist: 1,
    ratio: 0,
    midpoints: false,
  };
}
// Illustrative flight requirements, editable independently of the blade.
export function flightExample(d: Design, high: boolean): MissionPlan {
  const drive: Drive = high ? { kind: "power", value: d.power } : humanDrive();
  const stages: [string, number, number, number, number][] = high
    ? [
        ["巡航", 56, 110, 60, d.power],
        ["強風時", 60, 123, 10, d.power],
      ]
    : [
        ["巡航", 7.45, 21, 20, 100],
        ["加速", 7, 25, 1, 100],
      ];
  return {
    ...defaultPlan(d),
    drive,
    levels: 3,
    chord: 0,
    twist: 0,
    mission: { radius: 3, rpm: 5 },
    drag: 5,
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
export type MissionPlan = Plan & { mission: NonNullable<Plan["mission"]> };

// Preserve legacy flight segments. Missing thrust must be supplied by the user.
export function browserPlan({
  design: d,
  study: current,
  alternateStudy,
}: {
  design: Design;
  study?: Plan;
  alternateStudy?: Plan;
}): MissionPlan {
  if (current?.mission) return { ...current, mission: current.mission };
  if (alternateStudy?.mission)
    return { ...alternateStudy, mission: alternateStudy.mission };
  if (!current) return flightExample(d, d.rho < 0.5);
  return {
    ...current,
    mission: { radius: 3, rpm: 5 },
    chord: 0,
    twist: 0,
    drive: current.drive ?? { kind: "power", value: d.power },
    stages: current.stages.map((s) =>
      current.drive ? s : { ...s, setting: d.power },
    ),
  };
}

export const worstMetric = (p: Plan) =>
  p.mission
    ? { label: "最小軸動力余裕", unit: "W", key: "power_margin_W" }
    : hasDemand(p)
      ? { label: "最小推力余裕", unit: "N", key: "reserve_N" }
      : { label: "最低効率", unit: "%", key: "efficiency_pct" };
export function hasDemand(plan: Plan) {
  return plan.stages.every((s) => !s.required || s.demand != null);
}
export function planError(plan: Plan, d: Design) {
  const error = inputError({ ...d, drive: plan.drive });
  if (error) return error.message;
  if (plan.mission) {
    if (plan.mission.diameterLimit != null && !(plan.mission.diameterLimit > 0))
      return "直径上限は正の値か空欄にしてください。";
    if (!plan.drive)
      return "必要推力を指定した比較では駆動側の上限を選択してください。";
    if (plan.stages.some((s) => !(s.demand != null && s.demand > 0)))
      return "全区間に正の必要推力を指定してください。";
    if (
      [plan.mission.radius, plan.mission.rpm].some(
        (x) => !Number.isFinite(x) || x < 0 || x >= 100,
      )
    )
      return "再設計の変更幅は 0 以上 100% 未満にしてください。";
    if (d.radius * (1 - plan.mission.radius / 100) <= d.hub)
      return "探索する最小半径がハブ半径以下です。";
  }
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
    [plan.drag, plan.angle, plan.loss, plan.chord, plan.twist, plan.ratio].some(
      (x) => !Number.isFinite(x) || x < 0,
    ) ||
    Math.max(plan.loss, plan.chord, plan.ratio) >= 100
  )
    return "変動幅は0以上、出力低下・翼弦・変速比は100%未満にしてください。";
  if (
    plan.midpoints &&
    plan.stages.some((s) => s.altitude === null) &&
    plan.stages.some((s) => s.altitude !== null)
  )
    return "中間点の検証には高度を全行で指定するか、全行空欄にしてください。";
}
const both = (v: number) => (v ? [0, -v, v] : [0]);
// Missing levels means the original three-point project format.
export function grid(p: Plan) {
  function axis(span: number) {
    const values = both(span);
    if (span && (p.levels ?? 3) >= 5) values.push(-span / 2, span / 2);
    if (span && p.levels === 9)
      values.push(-span * 0.75, -span / 4, span / 4, span * 0.75);
    return values;
  }
  return {
    horizontal: axis(p.mission?.radius ?? p.chord),
    vertical: axis(p.mission?.rpm ?? p.twist),
    ratios: axis(p.drive && "ratio" in p.drive ? p.ratio : 0),
  };
}
export function variants(p: Plan) {
  const { horizontal, vertical, ratios } = grid(p);
  const all: Variant[] = [];
  for (const x of horizontal)
    for (const y of vertical)
      for (const ratio of ratios)
        all.push(
          p.mission
            ? { chord: 0, twist: 0, ratio, radius: x, rpm: y }
            : { chord: x, twist: y, ratio },
        );
  return all;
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
export function transmission(d: Drive | undefined, v: Variant) {
  return d && "ratio" in d ? { ...d, ratio: d.ratio * (1 + v.ratio / 100) } : d;
}
export function adjusted(d: Design, v: Variant): Design {
  if (v.radius || v.rpm)
    return {
      ...d,
      radius: d.radius * (1 + (v.radius ?? 0) / 100),
      rpm: d.rpm * (1 + (v.rpm ?? 0) / 100),
    };
  if (!v.chord && !v.twist) return d;
  const a = d.adjustment ?? { chord: 0, twist: 0 };
  return {
    ...d,
    adjustment: {
      chord: (100 + a.chord) * (1 + v.chord / 100) - 100,
      twist: a.twist + v.twist,
    },
  };
}

export function candidate(base: Design, plan: Plan, variant: Variant) {
  return {
    design: adjusted(base, variant),
    study: { ...plan, drive: transmission(plan.drive, variant) },
  };
}
