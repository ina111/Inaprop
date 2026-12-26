import { readFileSync, writeFileSync } from "node:fs";
import { initSync, calculate } from "../core/pkg/inaprop.js";
import { nalExample } from "../web/src/model.ts";
import { fx63137 } from "../web/src/design/fx63137.ts";
import { aircraft } from "./nal.ts";
import { figures, coordinate } from "./theory.ts";
initSync({
  module: readFileSync(new URL("../core/pkg/inaprop_bg.wasm", import.meta.url)),
});
function solve(d) {
  const r = JSON.parse(calculate(JSON.stringify(d)));
  if (r.points.length !== 41 || ![r.thrust, r.power].every(Number.isFinite))
    throw Error("invalid output");
  return r;
}
const design = solve(nalExample);
const analysis = design.points;
const replay = solve({ ...nalExample, analysis });
const D = 2 * nalExample.radius;
const polar = fx63137();
const fmt = (n) => n.toFixed(7);
for (const [key, result, t, p, e] of [
  ["design", design, 50.8694, 1200, 89.8592],
  ["analysis", replay, 50.8281, 1199.04, 89.8581],
]) {
  console.log(key, result.thrust, result.power, result.efficiency);
  if (
    Math.abs(result.thrust - t) > 0.0001 ||
    Math.abs(result.power - p) > 0.01 ||
    Math.abs(result.efficiency - e) > 0.0001
  )
    throw Error("outside last printed place");
}
// The NAL design fixes incidence at zero and solves for Cl and chord.
// These 21 independent stations must round to the precision of Table 2.
const high = solve({
  ...nalExample,
  radius: 1.7,
  hub: 0.34,
  rho: 0.08891,
  nu: 1.5989e-4,
  speed: 56,
  rpm: 600,
  power: 9000,
});
const stations = aircraft.map(([r, c, beta], i) => {
  const p = high.points[2 * i];
  if (
    Math.abs(p.r - r) > 1e-12 ||
    Math.round(p.chord * 1000) !== Math.round(c * 1000) ||
    Math.round(p.theta * 1000) !== Math.round(beta * 1000)
  )
    throw Error("NAL Table 2 mismatch at r=" + r);
  return [r, c, p.chord, beta, p.theta];
});
if (high.efficiency.toFixed(1) !== "84.6")
  throw Error("NAL Table 3 design efficiency mismatch");
console.log(
  "Table 2",
  stations.length,
  "stations. High altitude T, efficiency",
  high.thrust,
  high.efficiency,
);
// Recover the displacement velocity from Eq. 11a at an interior station.
const mid = analysis[20],
  tip = analysis.at(-1);
const f =
  (2 / 3.14159) *
  Math.acos(
    Math.exp((-nalExample.blades * (D / 2 - mid.r)) / (D * Math.sin(tip.phi))),
  );
const vs =
  (mid.gamma * nalExample.blades) /
  (2 * 3.14159 * mid.r * f * Math.cos(mid.phi) * Math.sin(mid.phi));
console.log("Approximate displacement velocity", vs);
if (Math.abs(vs - 1.26396) > 0.00001)
  throw Error("displacement velocity mismatch");
function value(r, n, q) {
  if (q === "CT") return r.thrust / (nalExample.rho * n ** 2 * D ** 4);
  if (q === "CQ")
    return r.power / (2 * Math.PI * nalExample.rho * n ** 3 * D ** 5);
  if (r.efficiency === null) throw Error("invalid efficiency");
  return r.efficiency / 100;
}
for (const [speed, j] of [
  [17, 1.52],
  [21, 1.6],
]) {
  const n = speed / (D * j);
  for (const model of [{}, { narrowBucket: true }, { method: "BEM", polar }]) {
    const r = solve({ ...nalExample, speed, rpm: n * 60, analysis, ...model });
    console.log(
      speed,
      j,
      model.method ?? (model.narrowBucket ? "Fig24" : "NAL"),
      "CT CQ eta%",
      fmt(value(r, n, "CT")),
      fmt(value(r, n, "CQ")),
      fmt(r.efficiency),
    );
  }
}
const rows = [];
const mae = (values) =>
  values.reduce((sum, x) => sum + Math.abs(x), 0) / values.length;

console.log("Fig. count NAL_MAE max_abs BEM_MAE");
for (const fig of figures) {
  const narrowBucket = fig.id.startsWith("24");
  const group = [];
  for (const [series, trace] of fig.curves) {
    const speed = fig.speed ?? series,
      pitch = fig.speed ? series : 0;
    for (const [index, y] of trace.entries()) {
      if (y === null) continue;
      const { j, x, dx } = coordinate(fig.id, index, y);
      const n = speed / (D * j);
      const d = {
        ...nalExample,
        speed,
        pitch,
        rpm: n * 60,
        analysis,
        narrowBucket,
      };
      const predicted = value(solve(d), n, fig.quantity);
      // Report sensitivity to moving the reading one horizontal pixel.
      const shifted = [-1, 1].map((sign) => {
        const m = speed / (D * (j + sign * dx));
        return value(solve({ ...d, rpm: m * 60 }), m, fig.quantity);
      });
      const slope = ((shifted[1] - shifted[0]) * fig.scale) / 2;
      const paper = (fig.origin - y) / fig.scale;
      const normalPx =
        (Math.abs(predicted - paper) * fig.scale) / Math.hypot(1, slope);
      // Use the same r, c, beta, V, n, rho, nu. Standard BEM has a different
      // polar representation and no Fig 24 drag modification.
      const bem = narrowBucket
        ? null
        : value(solve({ ...d, method: "BEM", polar }), n, fig.quantity);
      group.push({
        fig: fig.id,
        quantity: fig.quantity,
        speed,
        pitch,
        series,
        x,
        y,
        j,
        paper,
        predicted,
        delta: predicted - paper,
        bem,
        normalPx,
      });
    }
  }
  console.log(
    fig.id,
    group.length,
    fmt(mae(group.map((r) => r.delta))),
    fmt(Math.max(...group.map((r) => Math.abs(r.delta)))),
    narrowBucket ? "—" : fmt(mae(group.map((r) => r.bem - r.paper))),
  );
  rows.push(...group);
}
console.log(
  "total",
  rows.length,
  "normal distance >2 px",
  rows.filter((r) => r.normalPx > 2).length,
  "max",
  Math.max(...rows.map((r) => r.normalPx)),
);
for (const q of ["CT", "CQ", "eta"]) {
  const sample = rows.filter((r) => r.quantity === q);
  const shared = sample.filter((r) => r.bem !== null);
  console.log(
    q,
    sample.length,
    "MAE",
    fmt(mae(sample.map((r) => r.delta))),
    "shared",
    shared.length,
    "NAL",
    fmt(mae(shared.map((r) => r.delta))),
    "BEM",
    fmt(mae(shared.map((r) => r.bem - r.paper))),
  );
}
// The committed CSV pins the numerical run, not a tolerance on physics.
if (rows.length !== 225 || rows.some((row) => !Number.isFinite(row.normalPx)))
  throw Error("incomplete theory sweep");
if (process.argv.includes("--check")) {
  const [header, ...baseline] = readFileSync(
    new URL("./reports/theory.csv", import.meta.url),
    "utf8",
  )
    .trim()
    .split(/\r?\n/);
  if (baseline.length !== rows.length)
    throw Error("theory sample count changed");
  const keys = header.split(",");
  for (const [i, r] of rows.entries()) {
    const saved = baseline[i].split(",");
    for (const [k, name] of keys.entries()) {
      const v = r[name];
      if (
        typeof v === "number"
          ? !saved[k] || !(Math.abs(v - Number(saved[k])) <= 1e-7)
          : (v ?? "") !== saved[k]
      )
        throw Error(`Theory regression in row ${i + 2}, ${name}`);
    }
  }
  console.log("Verified 225 saved predictions and residuals");
}
if (process.argv.includes("--plot")) {
  const { plotTheory } = await import("./theoryPlot.mjs");
  writeFileSync(
    new URL("./reports/theory.svg", import.meta.url),
    plotTheory(rows),
  );
  writeFileSync(
    new URL("./reports/theory-shape.csv", import.meta.url),
    [
      "radius_m,table_chord_m,computed_chord_m,table_beta_rad,computed_beta_rad",
      ...stations.map((row) => row.map(fmt).join(",")),
    ].join("\n") + "\n",
  );
  const cols = Object.keys(rows[0]);
  writeFileSync(
    new URL("./reports/theory.csv", import.meta.url),
    [
      cols.join(","),
      ...rows.map((r) =>
        cols
          .map((k) =>
            typeof r[k] === "number" && !Number.isInteger(r[k])
              ? fmt(r[k])
              : r[k],
          )
          .join(","),
      ),
    ].join("\n") + "\n",
  );
}
