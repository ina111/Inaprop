import { readFileSync, statSync } from "node:fs";
import { initSync } from "../core/pkg/inaprop.js";
import { z } from "zod";
import { humanAircraft, haps } from "../web/src/model.ts";
import {
  project,
  schema,
  snapshot,
  parseProject,
  operatingDesign,
  maxBytes,
} from "../web/src/project.ts";
import { evaluate } from "../web/src/solver/evaluate.ts";
import { axisValue, rangeDesigns } from "../web/src/solver/range.ts";
import { performanceValues } from "../web/src/results/performance.ts";

const help = `bun run inaprop <command> [file|-]
  init [human|haps]       Emit a browser project
  schema                             Project JSON Schema
  run FILE [--full]                  Design and fixed-blade analysis (optional range)
Use - for stdin. JSON to stdout. See docs/projects.md for units and examples.`;

function main([cmd, file, ...args]) {
  if (!cmd || cmd === "--help" || cmd === "help") return help;
  const full = args.at(-1) === "--full";
  if (full) args.pop();
  if (cmd === "schema" && !file && !args.length && !full)
    return z.toJSONSchema(schema);
  initSync({
    module: readFileSync(
      new URL("../core/pkg/inaprop_bg.wasm", import.meta.url),
    ),
  });
  if (
    cmd === "init" &&
    [undefined, "human", "haps"].includes(file) &&
    !args.length &&
    !full
  ) {
    const design = file === "haps" ? haps : humanAircraft;
    return project(
      {
        name: file === "haps" ? "HAPS 20 km" : "人力飛行機",
        design,
        analysis: snapshot(design),
      },
      "design",
    );
  }
  if (cmd !== "run" || !file || args.length) throw new Error(help);
  if (file !== "-" && statSync(file).size > maxBytes)
    throw new Error("Project exceeds 16 MiB");
  const buf = readFileSync(file === "-" ? 0 : file);
  if (buf.length > maxBytes) throw new Error("Project exceeds 16 MiB");
  const p = parseProject(JSON.parse(buf.toString("utf8")));
  const result = evaluate(p.design);
  return run(p, result, full);
}
function run(p, result, full) {
  function summary(design, r) {
    const values = performanceValues(design, r);
    return full ? { ...r, ...values } : values;
  }
  const output = { name: p.name, design: summary(p.design, result) };
  if (!p.analysis) return output;
  const d = operatingDesign(p.design, p.analysis);
  const point = (design) =>
    summary(design, evaluate({ ...design, analysis: result.points }));
  const r = p.analysis.range;
  if (!r) return { ...output, analysis: point(d) };
  const values = rangeDesigns(d, r.axis, +r.lower, +r.upper, r.count).map(
    (design) => {
      const x = axisValue(design, r.axis);
      try {
        return { x, ...point(design) };
      } catch (error) {
        return { x, error: String(error) };
      }
    },
  );
  return { ...output, range: { axis: r.axis, values } };
}
try {
  const value = main(process.argv.slice(2));
  console.log(
    typeof value === "string" ? value : JSON.stringify(value, null, 2),
  );
} catch (error) {
  console.error(
    JSON.stringify({
      error: error instanceof Error ? error.message : String(error),
    }),
  );
  process.exitCode = 1;
}
