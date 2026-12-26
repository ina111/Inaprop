import { profile } from "../preview/profile";
import type { Design, LayoutDesign } from "../model";
import type { Outline } from "../cad/outline";

type Spar = NonNullable<LayoutDesign["spar"]>;
export const requiredRadius = (s: Spar) => s.diameter / 2 + s.allowance;

// Distance from the origin to a closed segment, including the end caps.
export function edgeDistance(ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax,
    dy = by - ay,
    len = dx * dx + dy * dy;
  const t = len ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}

// Stack the mid-height of each cambered section on a common straight axis.
// Use exactly the polygon sampled for CAD, in units of local chord.
export function sparSection(
  d: Design,
  thickness: number,
  position: number,
  custom?: Outline,
) {
  const x = position / 100;
  const points = Array.from({ length: 96 }, (_, i) =>
    profile((i * Math.PI) / 48, thickness, d, custom),
  );
  const j = Math.min(47, Math.floor((Math.acos(1 - 2 * x) * 48) / Math.PI));
  const t = (x - points[j][0]) / (points[j + 1][0] - points[j][0]);
  const surface = (sign: number) =>
    points[(96 + sign * j) % 96][1] * (1 - t) +
    points[(96 + sign * (j + 1)) % 96][1] * t;
  const top = surface(1),
    bottom = surface(-1),
    center = (top + bottom) / 2;
  let radius = Infinity;
  for (let i = 0; i < 96; i++) {
    const a = points[i],
      b = points[(i + 1) % 96];
    radius = Math.min(
      radius,
      edgeDistance(a[0] - x, a[1] - center, b[0] - x, b[1] - center),
    );
  }
  return { x, center, depth: top - bottom, radius: top > bottom ? radius : 0 };
}

export function minimumChord(d: Design) {
  const s = d.smooth?.spar;
  if (!s) return;
  const cache = new Map<number, number>();
  return Array.from({ length: 50 }, (_, i) => {
    const f = (i + 0.5) / 50;
    const j = d.sections.findIndex((a) => a.pos >= f);
    const a = d.sections[j - 1],
      b = d.sections[j];
    const thickness =
      a.thickness +
      ((b.thickness - a.thickness) * (f - a.pos)) / (b.pos - a.pos);
    let radius = cache.get(thickness);
    if (radius === undefined) {
      radius = sparSection(d, thickness, s.position).radius;
      cache.set(thickness, radius);
    }
    if (!(radius > 0)) throw new Error("桁位置の翼厚を確認してください");
    // Retain the first station beyond the spar, then blend over 25% span.
    const t = Math.min(1, Math.max(0, (f - s.end / 100 - 0.02) / 0.25));
    return (requiredRadius(s) / 1000 / radius) * (1 - t * t * (3 - 2 * t));
  });
}
