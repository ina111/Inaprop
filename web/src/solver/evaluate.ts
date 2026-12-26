import { calculate } from "../../../core/pkg/inaprop";
import { minimumChord, sparDepth } from "../design/spar";
import type { Adjustment, Design, Point, Result } from "../model";
import type { Request } from "./protocol";

export function adjust(d: Design, points: Point[], a: Adjustment) {
  const spar = d.smooth?.spar;
  return points.map((p) => {
    const t = (p.r - d.hub) / (d.radius - d.hub);
    const chord = p.chord * (1 + a.chord / 100);
    if (
      spar &&
      t <= spar.end / 100 &&
      chord * 1000 * sparDepth(d, p.thickness, spar.position).depth + 1e-8 <
        spar.height
    )
      throw new Error("桁位置の翼厚不足");
    return { ...p, chord, theta: p.theta + (t * a.twist * Math.PI) / 180 };
  });
}
export function evaluate(input: Request, dragFactor = 1): Result {
  const d = input.catalogThickness
    ? {
        ...input,
        sections: input.sections.map((s) => ({
          ...s,
          thickness: input.catalogThickness!,
        })),
      }
    : input;
  const solve = (analysis?: Point[], speed = d.speed): Result =>
    JSON.parse(
      calculate(
        JSON.stringify({
          ...d,
          speed,
          analysis,
          dragFactor: analysis ? dragFactor : undefined,
          smooth:
            d.smooth && !analysis
              ? { minimum: minimumChord(d), secondary: d.smooth.secondary }
              : undefined,
        }),
      ),
    );
  const base = solve(d.analysis);
  if (d.analysis || !d.adjustment) return base;
  const blade = adjust(d, base.points, d.adjustment);
  const result = solve(blade);
  if (d.smooth?.secondary) {
    const { power, efficiency, thrust, limited } = solve(
      blade,
      d.smooth.secondary,
    );
    if (efficiency == null)
      throw new Error("補正形状で第2速度の効率を計算できません");
    result.secondary = { power, efficiency, thrust, limited };
  }
  return result;
}
