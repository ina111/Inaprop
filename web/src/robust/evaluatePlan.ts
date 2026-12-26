import { sparDepth } from "../design/spar";
import { deriveAir, standard } from "../design/weather";
import type { CalculatedCase, Design } from "../model";
import { adjust, evaluate } from "../solver/evaluate";
import {
  adjusted,
  transmission,
  stages,
  stresses,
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
  designSpeed?: number;
  designPower?: number;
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
  if ("value" in drive) result.drive = { ...drive, value: s.setting * scale };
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
  let work = 0,
    energy = 0,
    complete = true,
    worst = Infinity;
  const d = adjusted(item.design, v);
  r.designSpeed = d.speed;
  r.designPower = d.power;
  r.designRpm = d.rpm;
  r.radius = d.radius;
  if (p.diameterLimit != null && 2 * d.radius > p.diameterLimit + 1e-9)
    return { ...r, blocked: "搭載直径の上限を超えています" };
  let geometry;
  try {
    const blade = d === item.design ? item.result : evaluate(d);
    geometry = blade.points;
    const spar = d.smooth?.spar;
    if (
      spar &&
      geometry.some(
        (point) =>
          (point.r - d.hub) / (d.radius - d.hub) <= spar.end / 100 &&
          point.chord *
            1000 *
            sparDepth(d, point.thickness, spar.position).depth +
            1e-8 <
            spar.height,
      )
    )
      return { ...r, blocked: "桁位置の翼厚不足" };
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
          ? adjust(d, geometry, stress.angle)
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
            targetThrust: s.demand!,
          },
          1 + stress.drag / 100,
        );
        const issues: string[] = [];
        const availablePower =
          supply == null ? undefined : Math.min(supply, p.maxPower ?? Infinity);
        const margin =
          availablePower == null ? undefined : availablePower - power;
        if (margin != null && margin < 0) issues.push("軸動力不足");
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
          availablePower,
          margin,
          issues,
        };
        if (s.required) {
          if (issues.length) r.failures++;
          const value = margin;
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
    !r.blocked &&
    !r.unknown &&
    !r.failures &&
    r.mean != null &&
    r.energy != null &&
    r.worst != null
  );
}
export function dominates(a: Report, b: Report) {
  const x = a.energy!,
    y = b.energy!;
  return (
    eligible(a) &&
    eligible(b) &&
    x <= y &&
    a.worst! >= b.worst! &&
    (x < y || a.worst! > b.worst!)
  );
}

export function frontier(reports: Report[]) {
  // Best horizontal value first. At equal x the largest y comes first.
  // Keep every exact tie, including distinct designs at the same point.
  const sorted = reports
    .filter(eligible)
    .sort((a, b) => a.energy! - b.energy! || b.worst! - a.worst!);
  const front: Report[] = [];
  for (const r of sorted) {
    const previous = front.at(-1);
    if (!previous || !dominates(previous, r)) front.push(r);
  }
  return front.reverse();
}
