import { readFileSync } from "node:fs";
import { initSync } from "../core/pkg/inaprop.js";
import { audit } from "./audit.ts";
initSync({
  module: readFileSync(new URL("../core/pkg/inaprop_bg.wasm", import.meta.url)),
});
const { failures, curves, nalSeries } = audit();
if (failures && process.argv.includes("--strict")) process.exitCode = 1;
if (process.argv.includes("--plot")) {
  const { writeFileSync } = await import("node:fs");
  const { plotNal } = await import("./plot.ts");
  writeFileSync(
    new URL("./reports/nal.svg", import.meta.url),
    plotNal(nalSeries),
  );
  writeFileSync(
    new URL("./reports/nal.csv", import.meta.url),
    [
      "coefficient,pitch_deg,J,observed,computed,limited_stations",
      ...nalSeries.flatMap(({ name, pitch, points }) =>
        points.map(([j, y, v, l]) =>
          [name, pitch, j.toFixed(5), y.toFixed(6), v.toFixed(6), l].join(","),
        ),
      ),
    ].join("\n") + "\n",
  );
  const { plot } = await import("./plot.ts");
  writeFileSync(
    new URL("./reports/wind-tunnel.svg", import.meta.url),
    plot(curves),
  );
}
