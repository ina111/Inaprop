import { readFileSync, statSync } from "node:fs";
import { initSync } from "../core/pkg/inaprop.js";
import { z } from "zod";
import { initial, haps } from "../web/src/model.ts";
import {
  project,
  schema,
  snapshot,
  parseProject,
  operatingDesign,
  maxBytes,
} from "../web/src/project.ts";
import { evaluate } from "../web/src/solver/evaluate.ts";
import {
  defaultPlan,
  variants,
  hasDemand,
  adjusted,
  transmission,
} from "../web/src/robust/plan.ts";
import {
  evaluatePlan,
  frontier,
  eligible,
} from "../web/src/robust/evaluatePlan.ts";
import { rank } from "../web/src/robust/rank.ts";
import { indicators } from "../web/src/results/performance.ts";

const help = `bun run inaprop <command> [file|-]
  init [human|haps]                  Emit a browser project
  schema                             Project JSON Schema
  run FILE [--full]                  Design and fixed-blade analysis (optional range)
  optimize FILE [efficiency|floor|work] [--full]
                                     Compare variants, return bestProject if feasible
Use - for stdin. JSON to stdout. See docs/projects.md for units and examples.`;

function main([cmd, file, ...args]) {
  if (!cmd || cmd === "--help" || cmd === "help") return help;
  const full = args.at(-1) === "--full";
  if (full) args.pop();
  if (cmd === "schema" && !file && !args.length && !full)
    return z.toJSONSchema(schema);
  if (
    cmd === "init" &&
    [undefined, "human", "haps"].includes(file) &&
    !args.length &&
    !full
  ) {
    const design = file === "haps" ? haps : initial;
    return project(
      {
        name: file === "haps" ? "HAPS 20 km" : "人力飛行機",
        design,
        analysis: snapshot(design),
        study: defaultPlan(design),
      },
      "design",
    );
  }
  const goal = args[0] ?? "efficiency";
  if (
    !file ||
    !(
      (cmd === "run" && !args.length) ||
      (cmd === "optimize" &&
        args.length <= 1 &&
        ["efficiency", "floor", "work"].includes(goal))
    )
  )
    throw new Error(help);
  if (file !== "-" && statSync(file).size > maxBytes)
    throw new Error("Project exceeds 16 MiB");
  const buf = readFileSync(file === "-" ? 0 : file);
  if (buf.length > maxBytes) throw new Error("Project exceeds 16 MiB");
  initSync({
    module: readFileSync(
      new URL("../core/pkg/inaprop_bg.wasm", import.meta.url),
    ),
  });
  const p = parseProject(JSON.parse(buf.toString("utf8")));
  const result = evaluate(p.design);
  const item = { id: 1, name: p.name, design: p.design, result };
  if (cmd === "optimize") {
    const plan = p.study ?? defaultPlan(p.design);
    if (goal === "work" && !hasDemand(plan))
      throw new Error("Set demand on all required stages for work");
    const all = variants(plan).map((variant) =>
      evaluatePlan({ item, plan, variant }),
    );
    const front = frontier(all, goal === "work");
    const best = rank(all, goal)[0];
    const v = best?.variant;
    return {
      goal,
      worstMetric: hasDemand(plan) ? "reserve_N" : "efficiency_percent",
      bestIndex: best ? all.indexOf(best) : null,
      candidates: all.map(({ samples, ...r }, i) => ({
        ...r,
        eligible: eligible(all[i]),
        pareto: front.includes(all[i]),
        samples: full ? samples : undefined,
      })),
      bestProject: v
        ? project(
            {
              ...p,
              name: p.name + " 探索案",
              design: adjusted(p.design, v),
              study: { ...plan, drive: transmission(plan.drive, v) },
            },
            "robust",
          )
        : null,
    };
  }
  function summary(design, r) {
    return {
      ...r,
      points: full ? r.points : undefined,
      speed: design.speed,
      pitch: design.pitch,
      ...indicators({ ...item, design: { ...design, rpm: r.rpm }, result: r }),
    };
  }
  const output = { name: p.name, design: summary(p.design, result) };
  if (!p.analysis) return output;
  const d = operatingDesign(p.design, p.analysis);
  const point = (design) =>
    summary(design, evaluate({ ...design, analysis: result.points }));
  const r = p.analysis.range;
  if (!r) return { ...output, analysis: point(d) };
  const values = Array.from({ length: r.count }, (_, i) => {
    const x = +r.lower + (+r.upper - +r.lower) * (i / (r.count - 1));
    try {
      return { x, ...point({ ...d, [r.axis]: x }) };
    } catch (error) {
      return { x, error: String(error) };
    }
  });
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
