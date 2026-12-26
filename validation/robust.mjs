// Exercise the same scheduling-independent calculation used by the browser worker.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initSync } from "../core/pkg/inaprop.js";
import { initial, humanAircraft } from "../web/src/model.ts";
import { evaluate } from "../web/src/solver/evaluate.ts";
import {
  adjusted,
  defaultPlan,
  variants,
  stresses,
  stages,
  planError,
} from "../web/src/robust/plan.ts";
import {
  evaluatePlan,
  eligible,
  frontier,
} from "../web/src/robust/evaluatePlan.ts";
initSync({
  module: readFileSync(new URL("../core/pkg/inaprop_bg.wasm", import.meta.url)),
});
const close = (a, b) =>
  assert(Math.abs(a - b) < 1e-6, `${a} differs from ${b}`);
const item = {
  id: 1,
  name: "test",
  design: initial,
  result: evaluate(initial),
};
const p = defaultPlan(initial);
const v = variants(p);
assert.equal(v.length, 9);
const run = (plan, variant = v[0], base = item) =>
  evaluatePlan({ item: base, plan, variant });
const baseline = run(p);
assert(eligible(baseline));
const plan = {
  ...p,
  stages: p.stages.map((s, i) => ({ ...s, min: i + 1, demand: 10 })),
  angle: 0.5,
  drag: 10,
  midpoints: true,
};
const r = run(plan);
assert.equal(r.samples.length, 30);
assert.equal(stages(plan).length, 5);
const nominal = r.samples.filter((_, i) => i % 6 === 0).slice(0, 3);
const sum = (fn) =>
  nominal.reduce((total, s, i) => total + (i + 1) * fn(s.reading, i), 0);
close(r.energy, sum((v) => v.power) / 60);
close(
  r.mean,
  (100 * sum((v, i) => v.thrust * plan.stages[i].speed)) / sum((v) => v.power),
);
close(r.worst, Math.min(...r.samples.map((x) => x.reading.thrust - 10)));
assert(!eligible(run({ ...p, maxRpm: 100 })));
assert(!eligible(run({ ...p, strict: true })));
const savedDesign = adjusted(initial, v[5]);
const saved = { ...item, design: savedDesign, result: evaluate(savedDesign) };
const original = run(p, v[5]),
  replay = run(p, v[0], saved);
close(original.mean, replay.mean);
close(original.worst, replay.worst);
const drive = {
  kind: "human",
  ratio: 1.5,
  efficiency: 95,
  curve: [
    [50, 200],
    [80, 260],
    [110, 220],
  ],
};
const human = {
  ...plan,
  drive,
  loss: 10,
  ratio: 5,
  stages: [{ ...plan.stages[1], setting: 100 }],
};
assert.equal(stresses(human).length, 12);
assert.equal(variants(human).length, 27);
const person = run(human);
assert.equal(person.unknown, 0);
assert(person.samples[1].reading.power < person.samples[0].reading.power);
// At a changed transmission ratio the interpolated source power must still
// balance shaft watts, including transmission losses.
const geared = run(
  { ...human, angle: 0, drag: 0, loss: 0 },
  { chord: 0, twist: 0, ratio: 5 },
).samples[0].reading;
close(geared.sourceRpm, geared.rpm / (1.5 * 1.05));
const rpm = geared.sourceRpm;
const watts = rpm <= 80 ? 200 + (rpm - 50) * 2 : 260 - ((rpm - 80) * 40) / 30;
assert(Math.abs(geared.power - watts * 0.95) < 1e-4);
const bad = run({
  ...human,
  drive: {
    ...drive,
    curve: [
      [150, 10],
      [160, 10],
    ],
  },
  angle: 0,
  drag: 0,
  loss: 0,
});
assert(
  bad.unknown && bad.mean === null && bad.worst === null && !eligible(bad),
);
const sparDesign = {
  ...initial,
  smooth: { spar: { height: 24, position: 30, end: 35 } },
};
const blade = { ...item, design: sparDesign, result: evaluate(sparDesign) };
assert.match(
  run(p, { chord: -10, twist: 0, ratio: 0 }, blade).blocked,
  /翼厚不足/,
);
assert(
  planError(
    { ...p, stages: p.stages.map((s) => ({ ...s, required: false })) },
    initial,
  ),
);
// 250 W reference case.
const example = {
  ...p,
  drag: 10,
  stages: p.stages.map((s) => ({ ...s, demand: 16 })),
};
const candidates = v.map((variant) => run(example, variant));
assert.equal(frontier(candidates).length, 4);
assert.equal(candidates[0].mean.toFixed(2), "89.24");
assert.equal(candidates[2].worst.toFixed(2), "5.92");
assert.equal(candidates[4].worst.toFixed(2), "-0.20");
assert(!eligible(candidates[4]));
const a = { ...r, mean: 85, energy: 25, worst: 5 },
  b = { ...r, mean: 83, energy: 20, worst: 4 },
  c = { ...r, mean: 87, energy: 21, worst: 3 };
assert.deepEqual(frontier([a, b, c, bad]), [a, c]);
assert.deepEqual(frontier([a, b, c, bad], true), [a, b]);
console.log(
  "Verified energy, worst cases, feasibility, saved geometry, transmission, spar clearance and Pareto dominance.",
);

// Cruise example in docs/README.md.
const cruise = { ...item, design: humanAircraft, result: evaluate(humanAircraft) };
const study = defaultPlan(humanAircraft);
study.drag = 10;
study.stages.forEach((stage) => (stage.demand = 16));
const reports = variants(study).map((variant) => run(study, variant, cruise));
assert.equal(reports[0].mean.toFixed(2), "89.61");
assert.equal(reports[0].worst.toFixed(2), "3.08");
assert.equal(reports[2].mean.toFixed(2), "89.44");
assert.equal(reports[2].worst.toFixed(2), "5.14");
