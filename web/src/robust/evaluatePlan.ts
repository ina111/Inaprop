import { deriveAir, standard } from "../design/weather";
import type { CalculatedCase, Design } from "../model";
import { adjust, evaluate } from "../solver/evaluate";
import {
  adjusted,
  transmission,
  stages,
  stresses,
  hasDemand,
  type Plan,
  type Stage,
  type Stress,
  type Variant,
} from "./plan";

export type Job = { item: CalculatedCase; plan: Plan; variant: Variant };
export type Reading = {
  rpm: number;
  sourceRpm?: number;
  power: number;
  thrust: number;
  eta: number | null;
  limited: number;
  reserve: number | null;
  availablePower?: number;
  margin?: number;
  issues: string[];
};
export type Sample = {
  stage: number;
  stress: Stress;
  reading?: Reading;
  error?: string;
};
export type Report = {
  id: number;
  variant: Variant;
  samples: Sample[];
  mean: number | null;
  worst: number | null;
  energy: number | null;
  failures: number;
  unknown: number;
  limited: number;
  blocked?: string;
  designRpm?: number;
  radius?: number;
};
export type Update = { report: Report } | { tick: number } | { error: string };
export function operating(
  d: Design,
  p: Plan,
  s: Stage,
  v: Variant,
  loss = 0,
): Design {
  const drive = transmission(p.drive, v);
  const scale = 1 - loss / 100;
  const result = { ...d, speed: s.speed, pitch: 0, drive };
  if (s.altitude != null) {
    const weather = standard(s.altitude);
    const air = deriveAir(weather);
    if ("message" in air) throw new Error(air.message);
    Object.assign(result, { weather, directAir: false, ...air });
  }
  if (!drive) result.rpm = s.setting;
  else if ("value" in drive)
    result.drive = { ...drive, value: s.setting * scale };
  else
    result.drive = {
      ...drive,
      curve: drive.curve.map(([n, y]) => [n, ((y * s.setting) / 100) * scale]),
    };
  return result;
}
export function evaluatePlan(
  { item, plan: p, variant: v }: Job,
  tick = () => {},
): Report {
  const all = stages(p),
    tests = stresses(p);
  const r: Report = {
    id: item.id,
    variant: v,
    samples: [],
    mean: null,
    worst: null,
    energy: null,
    failures: 0,
    unknown: 0,
    limited: 0,
  };
  const withDemand = hasDemand(p);
  let work = 0,
    energy = 0,
    complete = true,
    worst = Infinity;
  const d = p.mission ? adjusted(item.design, v) : item.design;
  r.designRpm = d.rpm;
  r.radius = d.radius;
  if (
    p.mission?.diameterLimit != null &&
    2 * d.radius > p.mission.diameterLimit + 1e-9
  )
    return { ...r, blocked: "搭載直径の上限を超えています" };
  let geometry;
  try {
    const blade = d === item.design ? item.result : evaluate(d);
    geometry = adjust(d, blade.points, v);
  } catch (e) {
    return { ...r, blocked: String(e) };
  }
  for (const [stage, s] of all.entries()) {
    for (const [j, stress] of tests.entries()) {
      const sample: Sample = { stage, stress };
      r.samples.push(sample);
      try {
        const point = operating(d, p, s, v, stress.loss);
        const analysis = stress.angle
          ? adjust(d, geometry, { chord: 0, twist: stress.angle })
          : geometry;
        const {
          availablePower: supply,
          rpm,
          thrust,
          power,
          efficiency: eta,
          limited,
        } = evaluate(
          {
            ...point,
            analysis,
            targetThrust: p.mission ? s.demand! : undefined,
          },
          1 + stress.drag / 100,
        );
        const issues: string[] = [];
        const reserve =
          p.mission || s.demand == null ? null : thrust - s.demand;
        const availablePower =
          supply == null ? undefined : Math.min(supply, p.maxPower ?? Infinity);
        const margin =
          availablePower == null ? undefined : availablePower - power;
        if (margin != null && margin < 0) issues.push("軸動力不足");
        if (reserve != null && reserve < 0) issues.push("推力不足");
        if (!p.mission && p.maxPower != null && power > p.maxPower * (1 + 1e-7))
          issues.push("動力超過");
        if (p.maxRpm != null && rpm > p.maxRpm * (1 + 1e-7))
          issues.push("回転数超過");
        if (eta == null || eta > 100) issues.push("効率範囲外");
        if (limited) {
          r.limited++;
          if (p.strict) issues.push("翼型範囲外");
        }
        sample.reading = {
          rpm,
          sourceRpm:
            point.drive && "ratio" in point.drive
              ? rpm / point.drive.ratio
              : undefined,
          thrust,
          power,
          eta,
          limited,
          reserve,
          availablePower,
          margin,
          issues,
        };
        if (s.required) {
          if (issues.length) r.failures++;
          const value = p.mission ? margin : withDemand ? reserve : eta;
          if (value != null) worst = Math.min(worst, value);
          else r.unknown++;
        }
        if (!j && s.min > 0) {
          if (eta == null || eta > 100) complete = false;
          energy += (power * s.min) / 60;
          work += (thrust * s.speed * s.min) / 60;
        }
      } catch (e) {
        sample.error = String(e);
        if (s.required) r.unknown++;
        if (!j && s.min > 0) complete = false;
      }
      tick();
    }
  }
  if (complete && energy > 0) {
    r.energy = energy;
    r.mean = (100 * work) / energy;
  }
  if (!r.unknown && Number.isFinite(worst)) r.worst = worst;
  return r;
}
export function eligible(r: Report) {
  return (
    !r.blocked && !r.unknown && !r.failures && r.mean != null && r.worst != null
  );
}
// Both coordinates increase toward better performance.
export const objective = (r: Report, energy: boolean) =>
  energy ? -r.energy! : r.mean!;

export function dominates(a: Report, b: Report, energy: boolean) {
  const x = objective(a, energy),
    y = objective(b, energy);
  return (
    eligible(a) &&
    eligible(b) &&
    x >= y &&
    a.worst! >= b.worst! &&
    (x > y || a.worst! > b.worst!)
  );
}

export function frontier(reports: Report[], energy = false) {
  // Best horizontal value first. At equal x the largest y comes first.
  // Keep every exact tie, including distinct designs at the same point.
  const sorted = reports
    .filter(eligible)
    .sort(
      (a, b) =>
        objective(b, energy) - objective(a, energy) || b.worst! - a.worst!,
    );
  const front: Report[] = [];
  for (const r of sorted) {
    const previous = front.at(-1);
    if (!previous || !dominates(previous, r, energy)) front.push(r);
  }
  return front.reverse();
}
