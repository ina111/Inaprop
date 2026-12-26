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
  return JSON.parse(
    calculate(
      JSON.stringify({
        ...d,
        dragFactor: d.analysis ? dragFactor : undefined,
        smooth:
          d.smooth && !d.analysis
            ? { minimum: minimumChord(d), secondary: d.smooth.secondary }
            : undefined,
      }),
    ),
  );
}
