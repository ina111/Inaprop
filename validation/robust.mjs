// Exercise the same scheduling-independent calculation used by the browser worker.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initSync } from "../core/pkg/inaprop.js";
import { initial, humanAircraft, haps } from "../web/src/model.ts";
import { rank } from "../web/src/robust/rank.ts";
import { evaluate } from "../web/src/solver/evaluate.ts";
import {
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
const p = { ...defaultPlan(initial, item.result), levels: 3 };
const v = variants(p);
assert.equal(v.length, 9);
const run = (plan, variant = v[0], base = item) =>
  evaluatePlan({ item: base, plan, variant });
const baseline = run(p);
assert.equal(p.stages.length, 1);
close(baseline.samples[0].reading.thrust, p.stages[0].demand);
assert.equal(p.stages[0].speed, initial.speed);
const plan = {
  ...p,
  stages: [7.2, 8, 8.8].map((speed, i) => ({
    ...p.stages[0],
    min: i + 1,
    speed,
    demand: 16,
  })),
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
close(r.worst, Math.min(...r.samples.map((x) => x.reading.margin)));
assert(!eligible(run({ ...plan, maxRpm: 1 })));
assert(!eligible(run({ ...plan, maxPower: 1 })));
assert(
  planError({ ...p, stages: [{ ...p.stages[0], required: false }] }, initial),
);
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
close(
  person.samples[1].reading.availablePower,
  person.samples[0].reading.availablePower * 0.9,
);
const geared = run(
  { ...human, angle: 0, drag: 0, loss: 0 },
  { ...v[0], ratio: 5 },
).samples[0].reading;
close(geared.sourceRpm, geared.rpm / (1.5 * 1.05));
const rpm = geared.sourceRpm;
const watts = rpm <= 80 ? 200 + (rpm - 50) * 2 : 260 - ((rpm - 80) * 40) / 30;
assert(Math.abs(geared.availablePower - watts * 0.95) < 1e-4);

const bad = run({
  ...human,
  drive: {
    ...drive,
    curve: [
      [150, 10],
      [160, 10],
    ],
  },
});
assert(!eligible(bad));
const sparDesign = {
  ...initial,
  smooth: { spar: { height: 24, position: 30, end: 35 } },
};
const blade = { ...item, design: sparDesign, result: evaluate(sparDesign) };
assert(!run(p, v[0], blade).blocked);
const thin = {
  ...blade,
  result: {
    ...blade.result,
    points: blade.result.points.map((a) => ({ ...a, chord: 0.001 })),
  },
};
assert.match(run(p, v[0], thin).blocked, /翼厚不足/);
assert.equal(variants({ ...p, speed: 0, power: 0 }).length, 1);
assert.equal(variants({ ...human, levels: 9 }).length, 729);
function verify(pool) {
  const expected = pool
    .filter(eligible)
    .filter(
      (a) =>
        !pool.some(
          (b) =>
            eligible(b) &&
            b.energy <= a.energy &&
            b.worst >= a.worst &&
            (b.energy < a.energy || b.worst > a.worst),
        ),
    );
  const actual = new Set(frontier(pool));
  assert.deepEqual(actual, new Set(expected));
  for (const goal of ["floor", "work"])
    if (expected.length) assert(actual.has(rank(pool, goal)[0]));
}
verify([
  r,
  { ...r },
  { ...r, worst: r.worst - 1 },
  { ...r, energy: r.energy - 1, worst: r.worst - 1 },
  { ...r, failures: 1, energy: 0 },
]);
for (const design of [humanAircraft, haps]) {
  const base = { ...item, design, result: evaluate(design) };
  const defaults = defaultPlan(design, base.result);
  const fixed = variants(defaults).map((v) => run(defaults, v, base));
  verify(fixed);
  const best = rank(fixed, "work")[0];
  close(best.energy, design === haps ? 8708.268832412887 : 60.71166744366417);
  close(best.worst, design === haps ? 302.03750268242584 : 18.399567221290397);
  assert.equal(best.designPower, design.power * 0.9);
  assert.equal(best.designSpeed, design.speed * 1.05);
  assert.equal(best.radius, design.radius);
  assert.equal(best.designRpm, design.rpm);
  const study = { ...defaults, speed: 0, power: 0, radius: 9, rpm: 15 };
  const dense = process.argv.includes("--dense");
  const pool = variants({ ...study, levels: dense ? 9 : 5 }).map((v) =>
    run(study, v, base),
  );
  for (const levels of dense ? [3, 5, 9] : [3, 5]) {
    const keys = new Set(
      variants({ ...study, levels }).map((v) => JSON.stringify(v)),
    );
    const subset = pool.filter((a) => keys.has(JSON.stringify(a.variant)));
    assert.equal(subset.length, levels ** 2);
    verify(subset);
    const front = frontier(subset);
    if (levels === 5) {
      assert.equal(front.length, design === haps ? 1 : 3);
      close(
        front.at(-1).energy,
        design === haps ? 8694.512582748874 : 60.44854451846568,
      );
      close(
        front[0].worst,
        design === haps ? 311.25862398842946 : 25.715721978458987,
      );
    }
    console.log(
      design.method,
      levels,
      subset.filter(eligible).length,
      front.length,
      front.at(-1).energy,
      front[0].worst,
    );
  }
}
