import {fx63137} from "../web/src/design/fx63137"
import { calculate } from "../core/pkg/inaprop";
import {
  initial,
  foil,
  type Point,
  type Result,
  type Design,
} from "../web/src/model";
import { geometry, rpm4014, rpm6020 } from "./uiuc";
import { reference } from "./reference";

function solve(d: Design, analysis?: Point[]): Result {
  const result: Result = JSON.parse(
    calculate(JSON.stringify({ ...d, analysis })),
  );
  if (
    result.points.length !== 50 ||
    ![result.power, result.thrust].every(Number.isFinite) ||
    (result.efficiency !== null && !Number.isFinite(result.efficiency))
  )
    throw Error("invalid output");
  return result;
}
function uniform(params: Partial<Design>, cl: number, cd: number): Design {
  const section = { ...foil, cl, cdmin: cd, k: 0, exponent: 0 };
  return { ...initial, ...params, sections: [section, { ...section, pos: 1 }] };
}
function interpolate(table: number[][], x: number, column: number) {
  const i = table.findIndex((row) => row[0] >= x);
  if (i < 0) return table[table.length - 1][column];
  if (i === 0) return table[0][column];
  const [a, b] = [table[i - 1], table[i]];
  return a[column] + ((b[column] - a[column]) * (x - a[0])) / (b[0] - a[0]);
}
// External geometry bypasses all three design algorithms. Only r, chord
// and theta are geometry. Remaining fields are recomputed by analyze().
function shape(d: Design, table: number[][]): Point[] {
  return Array.from({ length: 50 }, (_, i) => {
    const r = d.hub + ((d.radius - d.hub) * i) / 49;
    return {
      r,
      chord: d.radius * interpolate(table, r / d.radius, 1),
      theta: (interpolate(table, r / d.radius, 2) * Math.PI) / 180,
      gamma: 0,
      alpha: 0,
      cl: 0,
      cd: 0,
      phi: 0,
      re: 0,
      thickness: 0,
    };
  });
}
const pct = (x: number, y: number) => 100 * (x / y - 1);
const fmt = (x: number) => x.toFixed(5);
function summary(r: Pick<Result, "power" | "thrust" | "efficiency">) {
  return [r.thrust, r.power, r.efficiency]
    .map((x) => (x === null ? "n/a" : fmt(x)))
    .join(" ");
}
export function audit() {
  const curves: number[][][] = [];
  let failures = 0;
  function check(label: string, pass: boolean) {
    console.log(pass ? "PASS" : "FAIL", label);
    if (!pass) failures++;
  }
  console.log("T [N], P [W], efficiency [%]");
  for (const method of ["Harada", "Larrabee", "BEM"]) {
    const d = { ...initial, method },
      design = solve(d),
      analysis = solve(d, design.points);
    console.log(
      method,
      "design",
      summary(design),
      "analysis",
      summary(analysis),
    );
    check(
      method + " power residual <= 1%",
      Math.abs(pct(design.power, d.power)) <= 1,
    );
    check(
      method + " design replay T and P within 1%",
      Math.max(
        Math.abs(pct(analysis.power, design.power)),
        Math.abs(pct(analysis.thrust, design.thrust)),
      ) <= 1,
    );
    if (method === "Harada") {
      // Harada Eqs. 9–13: reconstruct loads from returned local flow and section data.
      const dr = design.points[1].r - design.points[0].r;
      let t = 0,
        p = 0;
      for (const a of design.points) {
        if (a.chord === 0) continue;
        const v = (a.re * d.nu) / a.chord;
        const q = 0.5 * d.rho * v * v * a.chord * d.blades * dr;
        t += q * (a.cl * Math.cos(a.phi) - a.cd * Math.sin(a.phi));
        p +=
          (q *
            (a.cl * Math.sin(a.phi) + a.cd * Math.cos(a.phi)) *
            a.r *
            d.rpm *
            Math.PI) /
          30;
      }
      console.log(
        "Harada reconstructed T,P and final center radius",
        t,
        p,
        design.points.at(-1)!.r,
      );
      check(
        "Harada local load sum",
        Math.abs(t - design.thrust) < 1e-7 && Math.abs(p - design.power) < 1e-7,
      );
      check(
        "Harada integration width <= span",
        Math.abs(dr * design.points.length - d.radius + d.hub) < 1e-10 &&
          Math.abs(design.points.at(-1)!.r + dr / 2 - d.radius) < 1e-10,
      );
    }
    if (method === "BEM") {
      const tip = design.points[design.points.length - 1];
      console.log("BEM tip chord", tip.chord);
      check("BEM zero tip chord", Math.abs(tip.chord) < 1e-6);
    }
    if (method !== "Harada") {
      for (const hub of [0, 0.32]) {
        const input = { ...d, hub },
          actual = solve(input),
          ref = reference(input),
          fine = reference(input, 8192);
        if (Math.abs(pct(ref.thrust, fine.thrust)) > 0.001)
          throw Error("refine reference grid");
        console.log(
          method,
          hub,
          "implementation",
          summary(actual),
          "reference",
          summary(fine),
          "delta T%",
          fmt(pct(actual.thrust, fine.thrust)),
        );
        check(
          method + " hub=" + hub + " T and P within 1% of reference",
          Math.max(
            Math.abs(pct(actual.thrust, fine.thrust)),
            Math.abs(pct(actual.power, fine.power)),
          ) <= 1,
        );
      }
    }
  }
  // Adkins & Liebeck Tables 1–2. Constant Cd substitutes for unavailable polar.
  const ft = 0.3048,
    hp = 745.69987158227,
    lbf = 4.44822161526;
  const adkins = uniform(
    {
      method: "BEM",
      hub: 0.5 * ft,
      radius: 2.875 * ft,
      rpm: 2400,
      speed: 110 * 0.44704,
      power: 70 * hp,
    },
    0.7,
    0.01,
  );
  const table = [
    [0.5, 0.3424, 58.3125],
    [0.8958, 0.4605, 41.8645],
    [1.2917, 0.4269, 32.2669],
    [1.6875, 0.3569, 22.2978],
    [2.0833, 0.2796, 18.7971],
    [2.4792, 0.1913, 15.9619],
    [2.875, 0, 13.8552],
  ];
  const published = shape(
    adkins,
    table.map(([r, c, beta]) => [r / 2.875, c / 2.875, beta]),
  );
  console.log(
    "A&L published",
    207.61 * lbf,
    70 * hp,
    86.996,
    "design",
    summary(solve(adkins)),
    "momentum",
    summary(reference(adkins)),
    "analysis of tabulated blade",
    summary(solve(adkins, published)),
  );
  // NASA Larrabee Fig. 6. Digitized D/L, interpolated between nodes.
  const condor = {
    ...initial,
    method: "Larrabee",
    radius: 1.905,
    speed: 5,
    rpm: 110,
    rho: 1.178,
    power: 328,
    sections: [
      0.02, 0.02, 0.02, 0.02, 0.0205, 0.0215, 0.0225, 0.024, 0.026, 0.029,
      0.033,
    ].map((dl, i) => ({ ...foil, pos: i / 10, cl: 1, k: 0, cdmin: dl })),
  };
  console.log("Condor Fig. 6", summary(solve(condor)));
  // Harada §4.1 specifies thrust, not power. Equivalent input from T*V/eta.
  const harada = uniform(
    {
      method: "Harada",
      rpm: 240,
      speed: 7.2,
      nu: 1.46e-5,
      power: (30 * 7.2) / 0.882,
    },
    1,
    0.014,
  );
  console.log("Harada surrogate", summary(solve(harada)));
  const base = solve(initial).points;
  for (const pitch of [-3, 0, 3])
    console.log("pitch", pitch, summary(solve({ ...initial, pitch }, base)));
  for (const [name, patch] of Object.entries({
    pitch: { pitch: 3 },
    blades: { blades: 3 },
    viscosity: { nu: 2 * initial.nu },
    polar: { sections: uniform({}, 0.8, 0.03).sections },
  })) {
    const a = solve(initial, base),
      b = solve({ ...initial, ...patch }, base);
    check(
      "fixed geometry responds to " + name,
      Math.max(
        Math.abs(pct(b.power, a.power)),
        Math.abs(pct(b.thrust, a.thrust)),
      ) > 1e-5,
    );
  }
  // NAL TR-1071 Table 3, Fig. 9b. Sample the 1.287 m design up to the trimmed 1.274 m radius.
  const nal = {
    ...initial,
    method: "BEM",
    radius: 1.274, polar:fx63137(),
    hub: 1.287 * 0.2,
    speed: 17,
    rpm: 4.39 * 60,
  };
  const chords = [
    48, 57, 64, 71, 77, 82, 85, 85, 84, 81, 78, 72, 65, 57, 46, 36, 0,
  ];
  const angles = [
    70, 64, 59, 54.5, 50.5, 47, 44, 41, 38.5, 36.5, 34.5, 33, 31, 29.5, 28.5,
    27.5, 26.5,
  ];
  const nalBlade = shape(
    nal,
    chords.map((c, i) => [
      ((0.2 + i * 0.05) * 1.287) / nal.radius,
      c / 1000 / nal.radius,
      angles[i],
    ]),
  );
  console.log("NAL approximate replay", summary(solve(nal, nalBlade)));
  // UIUC, Vol. 1. No fitting. Use nominal D, J and mean RPM of each run.
  const diameter = 0.254;
  for (const [rpm, rows] of [
    [4014, rpm4014],
    [6020, rpm6020],
  ] as const) {
    const d = {
      ...initial,
      rpm,
      method: "BEM",
      radius: diameter / 2,
      hub: (0.15 * diameter) / 2,
    };
    const blade = shape(d, geometry),
      n = rpm / 60;
    const curve: number[][] = [];
    curves.push(curve);
    let positiveError = 0,
      positiveCount = 0;
    let ctError = 0,
      cpError = 0,
      invalidEta = 0,
      wrongSign = 0;
    console.log("rpm J CT_obs CT_calc CP_obs CP_calc eta_obs eta_calc");
    for (const [j, ct, cp, eta] of rows) {
      const r = solve({ ...d, speed: j * n * diameter }, blade);
      const t = r.thrust / (d.rho * n ** 2 * diameter ** 4),
        p = r.power / (d.rho * n ** 3 * diameter ** 5);
      curve.push([j, ct, t, cp, p]);
      if (ct > 0 && r.efficiency !== null) {
        positiveCount++;
        positiveError += Math.abs(eta * 100 - r.efficiency);
      }
      ctError += Math.abs(t - ct);
      cpError += Math.abs(p - cp);
      if (ct > 0 && r.efficiency === null) invalidEta++;
      if (t * ct < 0) wrongSign++;
      console.log(
        rpm,
        j,
        ct,
        fmt(t),
        cp,
        fmt(p),
        eta,
        r.efficiency === null ? "n/a" : fmt(r.efficiency / 100),
      );
    }
    console.log(
      "MAE CT CP, unavailable positive-point efficiencies, sign errors",
      ...[ctError, cpError].map((x) => fmt(x / rows.length)),
      invalidEta,
      wrongSign,
    );
    console.log(
      "positive thrust eta MAE pp",
      fmt(positiveError / positiveCount),
    );
    check(
      "UIUC " + rpm + " CT trend",
      (curve.at(-1)![1] - curve[0][1]) * (curve.at(-1)![2] - curve[0][2]) > 0,
    );
    check(
      "UIUC " + rpm + " thrust sign at all measured points",
      wrongSign === 0,
    );
  }
  console.log(failures, "diagnostic failures");
  return { failures, curves };
}
