import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { initSync, calculate } from "../core/pkg/inaprop.js";
import { initial } from "../web/src/model.ts";
const library = JSON.parse(
  readFileSync(new URL("../web/src/design/airfoils.json", import.meta.url)),
);
initSync({
  module: readFileSync(new URL("../core/pkg/inaprop_bg.wasm", import.meta.url)),
});
let count = 0;
for (const [name, { polar, thickness, width, camber }] of Object.entries(
  library,
)) {
  assert.equal(width.length, 49);
  assert.equal(camber.length, 49);
  assert.equal(polar.length, 10);
  for (const curve of polar) {
    assert.equal(curve.rows.length, 57);
    assert(
      curve.rows.every(
        ([alpha, cl, cd], i) =>
          alpha === -12 + i * 0.5 && Number.isFinite(cl) && cd > 0,
      ),
    );
  }
  for (const method of ["Harada", "BEM"]) {
    const design = {
      ...initial,
      method,
      polar,
      sections: initial.sections.map((s) => ({ ...s, thickness })),
    };
    const result = JSON.parse(calculate(JSON.stringify(design)));
    assert(
      result.thrust > 0 && result.efficiency > 0 && result.efficiency < 100,
      name,
    );
    assert(Math.abs(result.power - design.power) < 0.01, name);
    assert(
      result.points.every((p) => Math.abs(p.thickness - thickness) < 1e-6),
      name,
    );
    count++;
  }
}
console.log("Verified catalog designs:", count);
