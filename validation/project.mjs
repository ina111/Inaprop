import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
function cli(args, p, fail = false) {
  const r = spawnSync(process.execPath, ["cli/inaprop.mjs", ...args], {
    input: JSON.stringify(p),
    encoding: "utf8",
    maxBuffer: 8 * 1024 * 1024,
  });
  if (fail) {
    assert.equal(r.status, 1);
    assert(JSON.parse(r.stderr).error);
    assert.equal(r.stdout, "");
    return;
  }
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
}
const p = cli(["init"]);
assert.equal(cli(["schema"]).properties.version.const, 1);
const run = ["run", "-"];
const baseline = cli(run, p);
assert(Math.abs(baseline.design.thrust - 25.625975) < 1e-5);
assert(Math.abs(baseline.analysis.thrust - baseline.design.thrust) < 1e-5);
const high = cli(["init", "haps"]);
assert(cli([...run, "--full"], high).analysis.points.length > 1);
p.analysis.range = { axis: "speed", lower: "6.65", upper: "8.25", count: 5 };
const sweep = cli(run, p);
assert.equal(sweep.range.values.length, 5);
assert(sweep.range.values[0].thrust > baseline.design.thrust);
assert(
  Math.abs(sweep.range.values[2].thrust - baseline.analysis.thrust) < 1e-6,
);
const opt = ["optimize", "-"];
cli([...opt, "work"], p, true);
p.study.stages.forEach((s) => (s.demand = 10));
const r = cli([...opt, "floor"], p);
assert.equal(r.bestIndex, 12);
assert.equal(r.candidates.length, 25);
assert(cli(run, r.bestProject).design.thrust > baseline.design.thrust);
p.study.stages[0].demand = 100;
assert.equal(cli(opt, p).bestProject, null);
for (const patch of [
  { version: 9 },
  { result: {} },
  { design: { ...p.design, sections: [] } },
  {
    analysis: { ...p.analysis, range: { ...p.analysis.range, count: 999999 } },
  },
])
  cli(run, { ...p, ...patch }, true);
console.log(
  "Verified project schema, CLI, fixed blade sweep, HAPS, infeasibility and candidate replay.",
);

const mission = cli(["init", "haps", "--mission"]);
assert.equal(mission.view, "robust");
const result = cli(["optimize", "-"], mission);
assert.equal(result.worstMetric, "power_margin_W");
assert.equal(result.goal, "work");
assert(result.bestProject.design.radius > mission.design.radius);
assert(result.candidates[result.bestIndex].pareto);
mission.study.stages[0].demand = null;
cli(["optimize", "-"], mission, true);
