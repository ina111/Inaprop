// Compare at approximately 30 N, not at identical input powers.
// Powers were tuned once to the same thrust; check the achieved thrust below.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { initSync } from "../core/pkg/inaprop.js";
import { initial } from "../web/src/model.ts";
import { catalog } from "../web/src/design/catalog.ts";
import { evaluate } from "../web/src/solver/evaluate.ts";

initSync({
  module: readFileSync(new URL("../core/pkg/inaprop_bg.wasm", import.meta.url)),
});
const { polar, thickness } = catalog.DAE51;
const base = {
  ...initial,
  rpm: 240,
  speed: 7.2,
  polar,
  polarName: "DAE51",
  catalogThickness: thickness,
  sections: initial.sections.map((s) => ({ ...s, cl: 1 })),
};
// Sensitivity only. Use the same NeuralFoil table, clamped below 60k.
// This is NOT the experimental polar of Fig. 7.
const [, lo, hi, ...rest] = polar;
const f = (60000 - lo.re) / (hi.re - lo.re);
const cutoff = [
  {
    re: 60000,
    rows: lo.rows.map((row, i) =>
      row.map((x, j) => x + f * (hi.rows[i][j] - x)),
    ),
  },
  hi,
  ...rest,
];
function run(label, settings) {
  const d = { ...base, ...settings };
  const r = evaluate(d);
  const chord = (x) => {
    const i = r.points.findIndex((p) => p.r >= x);
    const a = r.points[i - 1],
      b = r.points[i];
    return 1000 * (a.chord + ((b.chord - a.chord) * (x - a.r)) / (b.r - a.r));
  };
  console.log(
    label,
    "P",
    r.power.toFixed(3),
    "T",
    r.thrust.toFixed(4),
    "eta",
    r.efficiency.toFixed(2),
    "limited",
    r.limited,
    "chord mm",
    ...[0.1, 0.2, 0.4, 0.8].map((x) => chord(x).toFixed(1)),
  );
  assert(Math.abs(r.thrust - 30) < 0.05);
  if (d.method === "Harada") {
    const replay = evaluate({ ...d, analysis: r.points });
    assert(Math.abs(replay.power - d.power) < 1e-5);
    assert(Math.abs(replay.thrust - r.thrust) < 1e-6);
  }
  return { label, chord, points: r.points };
}
const target = run("原田法・目標 Cl = 1", { power: 257.5 });
const conventional = run("Larrabee・Cl = 1", {
  method: "Larrabee",
  power: 265.1,
});
const automatic = run("原田法・Cl 自動選択", {
  power: 254.56,
  optimizeCl: true,
});
const floor = run("原田法・自動・Re 下限 6 万", {
  power: 248.8,
  optimizeCl: true,
  polar: cutoff,
});
assert(automatic.chord(0.4) > conventional.chord(0.4));
assert(automatic.chord(0.2) > target.chord(0.2));
assert(Math.abs(automatic.chord(0.4) - floor.chord(0.4)) > 5);

if (process.argv.includes("--plot")) {
  const x = (r) => 70 + 500 * r,
    y = (c) => 335 - 2.55 * c;
  const color = ["#8a98a8", "#b55319", "#00699c"];
  const lines = [target, conventional, automatic].map(
    ({ points, label }, i) => {
      const path = points
        .map((p) => x(p.r).toFixed(2) + "," + y(p.chord * 1000).toFixed(2))
        .join(" ");
      const c = color[i];
      return `<polyline points="${path}" fill="none" stroke="${c}" stroke-width="${i === 2 ? 3.5 : 2.5}" ${i === 0 ? 'stroke-dasharray="6 5"' : ""}/>
 <g transform="translate(${85 + 268 * i} 55)"><path d="M0 -5h32" stroke="${c}" stroke-width="3" ${i === 0 ? 'stroke-dasharray="6 5"' : ""}/><text x="40" fill="${c}">${label}</text></g>`;
    },
  );
  const grid = [0, 20, 40, 60, 80, 100]
    .map(
      (c) =>
        `<path d="M70 ${y(c)}h800" stroke="#dfe6ef"/><text x="58" y="${y(c) + 5}" text-anchor="end">${c}</text>`,
    )
    .join("");
  const ticks = Array.from(
    { length: 9 },
    (_, i) =>
      `<text x="${x(i / 5)}" y="358" text-anchor="middle">${i / 5}</text>`,
  ).join("");
  const labels = [target, conventional, automatic]
    .map(
      ({ chord }, i) =>
        `<circle cx="270" cy="${y(chord(0.4))}" r="4.5" fill="${color[i]}"/><text x="${i === 2 ? 283 : 259}" text-anchor="${i === 2 ? "start" : "end"}" y="${y(chord(0.4)) + (i === 1 ? 22 : -7)}" fill="${color[i]}" font-weight="bold">${chord(0.4).toFixed(1)} mm</text>`,
    )
    .join("");
  writeFileSync(
    new URL("reports/harada.svg", import.meta.url),
    `<svg xmlns="http://www.w3.org/2000/svg" width="920" height="410" viewBox="0 0 920 410" font-family="sans-serif" font-size="15" fill="#233850">
 <rect width="920" height="410" fill="white"/>
 <text x="30" y="26" font-size="18" font-weight="bold">DAE51（NeuralFoil） · 直径 3.2 m · 240 rpm · 7.2 m/s · 推力 約 30 N</text>
 <text x="15" y="70" font-size="13">翼弦長 mm</text>
 ${grid}${ticks}
 <path d="M270 77V335" stroke="#889bae" stroke-dasharray="3 4"/>
 ${lines.join("")}${labels}
 <text x="470" y="388" text-anchor="middle">回転中心からの距離 r（m）</text>
 </svg>\n`,
  );
}
