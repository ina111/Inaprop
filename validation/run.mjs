import { readFileSync } from "node:fs";
import { initSync } from "../core/pkg/inaprop.js";
import { audit } from "./audit.ts";
initSync({
  module: readFileSync(new URL("../core/pkg/inaprop_bg.wasm", import.meta.url)),
});
const { failures, curves } = audit();
if (failures && process.argv.includes("--strict")) process.exitCode = 1;
if (process.argv.includes("--plot")) {
  const { writeFileSync } = await import("node:fs");
  const { plot } = await import("./plot.ts");
  writeFileSync(
    new URL("../docs/wind-tunnel.svg", import.meta.url),
    plot(curves),
  );
}
