import assert from "node:assert/strict";
import { initSync, calculate } from "../core/pkg/inaprop.js";
import { initial, haps } from "../web/src/model.ts";
import {
  sections,
  defaultLayout,
  coordinates,
} from "../web/src/cad/geometry.ts";
import { stl } from "../web/src/cad/mesh.ts";
import { readOutline } from "../web/src/cad/outline.ts";
import { catalog } from "../web/src/design/catalog.ts";
import { solid } from "../web/src/cad/solid.ts";
import init from "replicad-opencascadejs";
import { importSTEP, measureVolume } from "replicad";
initSync({ module: await Bun.file("core/pkg/inaprop_bg.wasm").arrayBuffer() });
const oc = await init();
const solve = (design) => ({
  design,
  result: JSON.parse(calculate(JSON.stringify(design))),
});
const example = solve(initial);
const dat = readOutline(
  "Fixture\n1 0\n.75 .05\n.25 .07\n0 0\n.25 -.03\n.75 -.02\n1 0",
);
assert.throws(() => readOutline("invalid"));
const ccw = sections(example, { ...defaultLayout, custom: dat });
const cw = sections(example, {
  ...defaultLayout,
  custom: dat,
  clockwise: true,
});
assert(ccw[25].points[0][2] > ccw[25].points[48][2]);
for (let i = 0; i < 96; i++) {
  const [x, y, z] = ccw[25].points[i];
  assert.deepEqual(cw[25].points[i], [x, -y, z]);
}
const csv = coordinates({ stations: cw, blades: 2, format: "csv" })
  .trim()
  .split("\r\n");
assert.equal(csv.length, 1 + 2 * (1 + 49 * 97));
const dxf = coordinates({ stations: ccw, blades: 1, format: "dxf" });
assert.equal(dxf.split("\r\nPOLYLINE\r\n").length - 1, 51);
for (const [name, f] of Object.entries(catalog)) {
  const item = solve({
    ...initial,
    polar: f.polar,
    polarName: name,
    catalogThickness: f.thickness,
  });
  const stations = sections(item, defaultLayout);
  assert(stl({ stations, blades: 1 }).size > 84);
}
let checked = 0;
for (const design of [
  initial,
  haps,
  { ...initial, method: "BEM" },
  { ...initial, method: "Larrabee" },
  {
    ...initial,
    polarName: "DAE51",
    polar: catalog.DAE51.polar,
    catalogThickness: catalog.DAE51.thickness,
  },
]) {
  const item = solve(design);
  for (const ruled of [true, false]) {
    const stations = sections(item, {
      clockwise: ruled,
      stack: ruled ? 25 : 45,
    });
    const blades = ruled ? 1 : 2;
    const binary = await stl({ stations, blades }).arrayBuffer();
    assert.equal(
      binary.byteLength,
      84 + new DataView(binary).getUint32(80, true) * 50,
    );
    const file = await solid(oc, { stations, blades, format: "step", ruled });
    const imported = await importSTEP(file);
    const parts = imported.solids;
    assert.equal(parts.length, blades);
    const part = parts.find((s) => s.boundingBox.center[0] > 0);
    const [[x0], [x1]] = part.boundingBox.bounds;
    assert(
      Math.abs(x0 - stations[0].radius) < 0.05 &&
        Math.abs(x1 - stations.at(-1).radius) < 0.05,
      "radial extent " + [x0, x1],
    );
    assert(measureVolume(part) > 0);
    checked++;
  }
}
console.log(
  "Validated",
  checked,
  "STEP round trips and",
  Object.keys(catalog).length,
  "catalog meshes",
);
