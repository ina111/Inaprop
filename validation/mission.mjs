import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initSync } from "../core/pkg/inaprop.js";
import { humanAircraft, haps } from "../web/src/model.ts";
import { evaluate } from "../web/src/solver/evaluate.ts";
import { defaultPlan, variants, candidate } from "../web/src/robust/plan.ts";
import {
  evaluatePlan,
  eligible,
  frontier,
} from "../web/src/robust/evaluatePlan.ts";
initSync({
  module: readFileSync(new URL("../core/pkg/inaprop_bg.wasm", import.meta.url)),
});
for (const design of [humanAircraft, haps]) {
  const item = { id: 1, name: "base", design, result: evaluate(design) };
  const plan = {
    ...defaultPlan(design, item.result),
    speed: 0,
    power: 0,
    radius: 3,
    rpm: 5,
    levels: 3,
  };
  const pool = variants(plan).map((variant) =>
    evaluatePlan({ item, plan, variant }),
  );
  assert.equal(pool.length, 9);
  assert.equal(pool.filter(eligible).length, 9);
  const front = frontier(pool);
  assert.equal(front.length, design === haps ? 1 : 3);
  for (const r of pool) {
    let energy = 0,
      margin = Infinity;
    for (const { reading: v, stage, stress } of r.samples) {
      const s = plan.stages[stage];
      assert(Math.abs(v.thrust - s.demand) < s.demand * 1e-7);
      if (!stress.drag) energy += (v.power * s.min) / 60;
      let supply = s.setting;
      if (design === humanAircraft) {
        const n = (v.rpm * 3) / 4;
        assert(n >= 60 && n <= 100);
        const pedal =
          n <= 90
            ? 238.18 + ((223.16 - 238.18) * (n - 60)) / 30
            : 223.16 + ((218.15 - 223.16) * (n - 90)) / 10;
        supply = pedal * 0.95;
      }
      assert(Math.abs(supply - v.availablePower) < 1e-6);
      margin = Math.min(margin, supply - v.power);
    }
    assert(Math.abs(energy - r.energy) < 1e-8);
    assert(Math.abs(margin - r.worst) < 1e-6);
  }
  const low = front.at(-1);
  const saved = candidate(design, plan, low.variant);
  const result = evaluate(saved.design);
  assert.notEqual(saved.design.radius, design.radius);
  assert.notDeepEqual(result.points, item.result.points);
  const replay = evaluatePlan({
    item: { ...item, design: saved.design, result },
    plan: saved.study,
    variant: variants(plan)[0],
  });
  assert(Math.abs(replay.energy - low.energy) < 1e-6);
  assert(Math.abs(replay.worst - low.worst) < 1e-5);
  const cap = {
    ...plan,
    diameterLimit: 2 * design.radius,
  };
  assert(evaluatePlan({ item, plan: cap, variant: low.variant }).blocked);
  const weak = evaluatePlan({
    item,
    plan: { ...plan, maxPower: 1, drag: 0 },
    variant: variants(plan)[0],
  });
  assert(!eligible(weak) && weak.worst < 0);
  console.log(
    design.method,
    "verified thrust, energy, drive limits, installation and replay",
    low.energy,
    front[0].worst,
  );
}
