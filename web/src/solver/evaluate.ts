import { sparClearance } from "../cad/geometry";
import { calculate } from "../../../core/pkg/inaprop";
import { minimumChord } from "../design/spar";
import type { Design, Point, Result } from "../model";
import type { Request } from "./protocol";

export function adjust(d: Design, points: Point[], angle: number) {
  return points.map((p) => ({
    ...p,
    theta:
      p.theta + (((p.r - d.hub) / (d.radius - d.hub)) * angle * Math.PI) / 180,
  }));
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
  const spar = !d.analysis && d.smooth?.spar;
  const minimum = d.analysis ? undefined : minimumChord(d);
  const solve = (): Result =>
    JSON.parse(
      calculate(
        JSON.stringify({
          ...d,
          dragFactor: d.analysis ? dragFactor : undefined,
          smooth:
            d.smooth && !d.analysis
              ? { minimum, secondary: d.smooth.secondary }
              : undefined,
        }),
      ),
    );

  let result = solve();
  if (spar && minimum) {
    for (let i = 0; i < 3; i++) {
      const gap = sparClearance(d, result.points);
      if (gap + 1e-7 >= spar.allowance) return result;
      const factor =
        (spar.diameter / 2 + spar.allowance) / (gap + spar.diameter / 2);
      if (i === 2 || !Number.isFinite(factor) || factor > 2)
        throw new Error(
          "断面間で桁の余裕が不足しています。外径または位置を確認してください。",
        );
      for (let j = 0; j < minimum.length; j++) minimum[j] *= factor * 1.002;
      result = solve();
    }
  }
  return result;
}
