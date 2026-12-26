// Replay one frozen blade. No pitch, geometry or air-property changes between runs.
import { readFileSync } from "node:fs";
import { initSync, calculate } from "../core/pkg/inaprop.js";
import { initial } from "../web/src/model.ts";

initSync({
  module: readFileSync(new URL("../core/pkg/inaprop_bg.wasm", import.meta.url)),
});
const solve = (d) => JSON.parse(calculate(JSON.stringify(d)));
const analysis = solve(initial).points;
console.log("speed_m_s,control,rpm,power_W,thrust_N,efficiency_pct,limited");
for (const speed of [6, 7, 8, 9, 10]) {
  for (const drive of [undefined, { kind: "power", value: initial.power }]) {
    const r = solve({ ...initial, analysis, speed, drive });
    console.log(
      [
        speed,
        drive?.kind ?? "rpm",
        ...[r.rpm, r.power, r.thrust, r.efficiency].map((v) => v?.toFixed(2)),
        r.limited,
      ].join(","),
    );
  }
}
