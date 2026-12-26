import { initial } from "./model";
import { z } from "zod";
import type { Case, Design } from "./model";
import { inputError } from "./design/validate";
import { deriveAir } from "./design/weather";
import { rangeError, sampleCounts, type RangeSettings } from "./solver/range";
import { planError, resolutions } from "./robust/plan";

const num = z.number(),
  nullable = num.nullable(),
  flag = z.boolean(),
  str = z.string();
const drive = z
  .union([
    z.strictObject({ kind: z.enum(["power", "torque"]), value: num }),
    z.strictObject({
      kind: z.enum(["motor", "human"]),
      ratio: num,
      efficiency: num,
      curve: z.array(z.tuple([num, num])).min(2),
    }),
  ])
  .optional();
const air = {
  rho: num,
  nu: num,
  directAir: flag,
  weather: z
    .strictObject({
      altitude: num,
      humidity: num,
      temperature: nullable,
      pressure: nullable,
    })
    .optional(),
};
const operating = {
  speed: num,
  rpm: num,
  pitch: num,
  narrowBucket: flag,
  cd90: nullable,
  drive,
  ...air,
};
const section = z.strictObject({
  name: str,
  pos: num,
  cl: num,
  zero: num,
  slope: num,
  min: num,
  max: num,
  cdmin: num,
  at: num,
  k: num,
  reference: num,
  exponent: num,
  thickness: num,
  cm: num,
  mcrit: num,
});
const design = z.strictObject({
  ...operating,
  method: z.enum(["Harada", "Larrabee", "NAL", "BEM"]),
  blades: num,
  radius: num,
  hub: num,
  power: num,
  optimizeCl: flag,
  sections: z.array(section).min(2),
  polarName: str,
  polar: z
    .array(
      z.strictObject({
        re: num,
        rows: z.array(z.tuple([num, num, num])).min(2),
      }),
    )
    .min(1)
    .nullable(),
  catalogThickness: num.optional(),
  adjustment: z.strictObject({ chord: num.gt(-100), twist: num }).optional(),
  smooth: z
    .strictObject({
      spar: z.strictObject({ height: num, position: num, end: num }).optional(),
      secondary: num.optional(),
    })
    .optional(),
});
const stage = z.strictObject({
  name: str,
  speed: num,
  min: num,
  altitude: nullable,
  demand: nullable,
  required: flag,
  setting: num,
  prior: z
    .partialRecord(z.enum(["rpm", "power", "torque", "human", "motor"]), num)
    .optional(),
});
const study = z.strictObject({
  mission: z
    .strictObject({ radius: num, rpm: num, diameterLimit: nullable.optional() })
    .optional(),
  levels: z.literal(resolutions).optional(),
  drive,
  stages: z.array(stage).min(1),
  maxPower: nullable,
  maxRpm: nullable,
  strict: flag,
  drag: num,
  angle: num,
  loss: num,
  chord: num,
  twist: num,
  ratio: num,
  midpoints: flag,
});
const range = z.strictObject({
  axis: z.enum(["rpm", "speed", "pitch"]),
  lower: str,
  upper: str,
  count: z.literal(sampleCounts),
});
export const schema = z.strictObject({
  format: z.literal("inaprop"),
  version: z.literal(1),
  name: str,
  view: z.enum(["design", "analysis", "robust"]),
  clockwise: flag,
  design,
  analysis: z
    .strictObject({ ...operating, range: range.optional() })
    .optional(),
  study: study.optional(),
  alternateStudy: study.optional(),
});
export type AnalysisSettings = Pick<Design, keyof typeof operating> & {
  range?: RangeSettings;
};
export type Project = Pick<
  Case,
  "name" | "design" | "study" | "alternateStudy" | "analysis"
> & {
  format: "inaprop";
  version: 1;
  clockwise: boolean;
  view: "design" | "analysis" | "robust";
};
export function snapshot(
  {
    speed,
    rpm,
    pitch,
    narrowBucket,
    cd90,
    drive,
    rho,
    nu,
    directAir,
    weather,
  }: Design,
  range?: RangeSettings,
): AnalysisSettings {
  return {
    speed,
    rpm,
    pitch,
    narrowBucket,
    cd90,
    drive,
    rho,
    nu,
    directAir,
    weather,
    range,
  };
}
export function operatingDesign(d: Design, a: AnalysisSettings): Design {
  const { range: _, ...params } = a;
  return { ...d, ...params, weather: a.weather, drive: a.drive };
}
export function project(
  c: Pick<
    Case,
    "name" | "design" | "study" | "alternateStudy" | "analysis" | "clockwise"
  >,
  view: Project["view"],
): Project {
  return {
    format: "inaprop",
    version: 1,
    name: c.name,
    clockwise: !!c.clockwise,
    design: c.design,
    analysis: c.analysis,
    study: c.study,
    alternateStudy: c.alternateStudy,
    view,
  };
}
export const maxBytes = 16 * 1024 * 1024;
export function parseProject(value: unknown): Project {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(
      "Inaprop v1 の形式を確認してください（" +
        (issue.path.join(".") || "project") +
        "） " +
        issue.message,
    );
  }
  const { analysis, design, ...other } = parsed.data;
  const p: Project = {
    ...other,
    design: { ...initial, ...design },
    analysis: analysis && {
      ...analysis,
      drive: analysis.drive,
      weather: analysis.weather,
    },
  };
  function normalize(d: Design) {
    if (d.weather && !d.directAir) {
      const air = deriveAir(d.weather);
      if ("message" in air) throw new Error(air.message);
      Object.assign(d, air);
    }
    const error = inputError(d);
    if (error) throw new Error(error.message);
  }
  normalize(p.design);
  if (p.design.drive)
    throw new Error("駆動特性は analysis または study に指定してください。");
  if (p.view === "analysis" && !p.analysis)
    throw new Error("性能解析条件がありません。");
  if (p.analysis) {
    const d = operatingDesign(p.design, p.analysis);
    normalize(d);
    const r = p.analysis.range;
    if (r) {
      const error = rangeError(r);
      if (error) throw new Error(error);
      if (r.axis === "rpm" && d.drive)
        throw new Error("駆動特性の指定中は回転数を掃引できません。");
    }
    p.analysis = snapshot(d, r);
  }
  if (
    p.alternateStudy &&
    (!p.study || !!p.study.mission === !!p.alternateStudy.mission)
  )
    throw new Error("ロバスト設計の比較方法が重複しています。");
  for (const plan of [p.study, p.alternateStudy]) {
    if (!plan) continue;
    const error = planError(plan, p.design);
    if (error) throw new Error(error);
  }
  return p;
}
