export const foil = {
  pos: 0,
  name: "DAE51",
  cl: 0.6,
  zero: 0,
  slope: 6.28,
  min: -1.5,
  max: 2,
  cdmin: 0.014,
  at: 0.5,
  k: 0.004,
  reference: 100000,
  exponent: -0.4,
  thickness: 0,
  cm: -0.1,
  mcrit: 0.62,
};
export type Curve = { re: number; rows: [number, number, number][] };
export type Weather = {
  altitude: number;
  temperature: number | null;
  humidity: number;
  pressure: number | null;
};
export type Drive =
  | { kind: "power" | "torque"; value: number }
  | {
      kind: "human" | "motor";
      ratio: number;
      efficiency: number;
      curve: number[][];
    };
export type LayoutDesign = {
  spar?: { height: number; position: number; end: number };
  secondary?: number;
};
export type Adjustment = { chord: number; twist: number };
export const initial = {
  adjustment: undefined as Adjustment | undefined,
  drive: undefined as Drive | undefined,
  smooth: undefined as LayoutDesign | undefined,
  weather: undefined as Weather | undefined,
  directAir: false,
  polar: null as Curve[] | null,
  polarName: "",
  catalogThickness: undefined as number | undefined,
  optimizeCl: false,
  narrowBucket: false,
  cd90: null as number | null,
  pitch: 0,
  method: "Harada",
  blades: 2,
  radius: 1.6,
  hub: 0,
  speed: 8,
  rpm: 120,
  power: 250,
  rho: 1.225,
  nu: 0.0000146,
  sections: [foil, { ...foil, pos: 1 }],
};
export type Design = typeof initial;
// HPAC-26 cruise example. Keep the original 250 W reference for legacy
// imports and solver comparisons. See validation/reports/methods.md.
export const humanAircraft: Design = {
  ...initial,
  speed: 7.45,
  radius: 1.58,
  hub: 0.0325,
  power: 212,
  sections: initial.sections.map((section) => ({ ...section, cl: 0.75 })),
};
export function humanDrive(): Drive {
  const cadence = 90;
  const efficiency = 95;
  const pedalPower = humanAircraft.power / (efficiency / 100);
  // Normalize the study's two mean critical powers at cruise cadence.
  const cp = (rpm: number) => 214 + ((196 - 214) * (rpm - 60)) / 40;
  return {
    kind: "human",
    ratio: humanAircraft.rpm / cadence,
    efficiency,
    curve: [60, cadence, 100].map((rpm) => [
      rpm,
      +((pedalPower * cp(rpm)) / cp(cadence)).toFixed(2),
    ]),
  };
}
export const nalExample: Design = {
  ...initial,
  method: "NAL",
  power: 1200,
  radius: 1.287,
  hub: 0.2574,
  speed: 21.1976,
  rpm: 300,
  nu: 1.4607e-5,
};
// NAL TR-1071 Tables 1–3. Published altitude-specific air properties.
export const haps: Design = {
  ...nalExample,
  radius: 1.7,
  hub: 0.34,
  rho: 0.08891,
  nu: 1.5989e-4,
  speed: 56,
  rpm: 600,
  power: 9000,
};
export type Point = Record<
  | "r"
  | "chord"
  | "phi"
  | "theta"
  | "gamma"
  | "re"
  | "cl"
  | "cd"
  | "alpha"
  | "thickness",
  number
>;
export type Result = {
  availablePower?: number;
  secondary?: {
    efficiency: number;
    power: number;
    thrust: number;
    limited: number;
  };
  rpm: number;
  thrust: number;
  power: number;
  efficiency: number | null;
  points: Point[];
  limited: number;
  extrapolated: number;
};
export type Case = {
  analysis?: import("./project").AnalysisSettings;
  alternateStudy?: import("./robust/plan").Plan;
  study?: import("./robust/plan").Plan;
  clockwise?: boolean;
  id: number;
  name: string;
  design: Design;
  result?: Result;
};
export const methods: Record<string, string> = {
  Harada: "Harada（渦法）",
  Larrabee: "Larrabee",
  NAL: "NAL TR-1071（付録B）",
  BEM: "Adkins & Liebeck（BEM）",
};
export const degrees = 180 / Math.PI;
export type CalculatedCase = Case & { result: Result };
export function hasResult(c: Case): c is CalculatedCase {
  return c.result !== undefined;
}
export const analysisId = -1;

export function airfoilLabel(d: Design) {
  if (d.method === "NAL") return "FX63-137";
  if (!d.polar) return "翼型近似式";
  return d.polarName + (d.catalogThickness ? "（推定）" : "");
}
