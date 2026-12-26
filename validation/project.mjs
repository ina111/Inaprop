import polars from "../web/src/design/polars.json" with { type: "json" };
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
assert.equal(cli(["schema"]).properties.version.const, 2);
const run = ["run", "-"];
assert.equal(p.design.hub, 0.1);
const baseline = cli(run, p);
assert(Math.abs(baseline.design.thrust - 25.620964096921) < 1e-5);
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
for (const patch of [
  { version: 9 },
  { result: {} },
  { design: { ...p.design, sections: [] } },
  {
    analysis: { ...p.analysis, range: { ...p.analysis.range, count: 999999 } },
  },
])
  cli(run, { ...p, ...patch }, true);
console.log("Verified project schema, CLI, fixed blade sweep, HAPS.");
assert(!("study" in p));
assert(!("smooth" in p.design));
const legacy = {
  ...p,
  view: "robust",
  study: {},
  design: { ...p.design, smooth: { spar: {} }, optimizeCl: true },
};
assert.deepEqual(cli(run, legacy), sweep);
cli(["optimize", "-"], p, true);

// Check the actual geometry used for analysis, including a highly cambered foil.
for (const [name, optimizeCl] of [
  ["S1223", false],
  ["DAE51", true],
]) {
  const polar = polars[name];
  const sample = cli(["init"]);
  Object.assign(sample.design, { polar, polarName: name, optimizeCl });
  const { design, analysis } = cli([...run, "--full"], sample);
  assert(Math.abs(analysis.power - sample.design.power) < 1e-5);
  assert(Math.abs(analysis.thrust - design.thrust) < 1e-6);
  for (const [i, point] of design.points.entries()) {
    assert(Math.abs(analysis.points[i].chord - point.chord) < 1e-12);
    assert(Math.abs(analysis.points[i].theta - point.theta) < 1e-12);
    if (!i || i === design.points.length - 1) continue;
    const bend = (key) =>
      Math.abs(
        design.points[i - 1][key] - 2 * point[key] + design.points[i + 1][key],
      );
    assert(bend("chord") < 0.003 && bend("theta") < 0.006, name + " at " + i);
  }
}
high.analysis.range = {
  axis: "altitude",
  lower: "18000",
  upper: "22000",
  count: 5,
};
const altitudes = cli(run, high).range.values;
assert.deepEqual(
  altitudes.map((v) => v.x),
  [18000, 19000, 20000, 21000, 22000],
);
assert(altitudes[0].thrust > altitudes[4].thrust);
high.analysis.range.upper = "32001";
cli(run, high, true);
