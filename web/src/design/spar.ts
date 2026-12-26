import { profile } from "../preview/profile";
import type { Design } from "../model";

// Interpolate the exact same 96-vertex section used for CAD export.
export function sparDepth(d: Design, thickness: number, position: number) {
  const x = position / 100;
  const j = Math.min(47, Math.floor((Math.acos(1 - 2 * x) * 48) / Math.PI));
  function sample(i: number) {
    const a = (i * Math.PI) / 48;
    const [u, y] = profile(a, thickness, d);
    return [u, y, profile(2 * Math.PI - a, thickness, d)[1]];
  }
  const [u, y, a] = sample(j),
    [v, z, b] = sample(j + 1);
  const top = y + ((z - y) * (x - u)) / (v - u),
    bottom = a + ((b - a) * (x - u)) / (v - u);
  return { top, bottom, depth: top - bottom, x };
}
export function minimumChord(d: Design) {
  const s = d.smooth?.spar;
  if (!s) return;
  return Array.from({ length: 50 }, (_, i) => {
    const f = (i + 0.5) / 50;
    const j = d.sections.findIndex((a) => a.pos >= f);
    const a = d.sections[j - 1],
      b = d.sections[j];
    const thickness =
      a.thickness +
      ((b.thickness - a.thickness) * (f - a.pos)) / (b.pos - a.pos);
    const { depth } = sparDepth(d, thickness, s.position);
    if (!(depth > 0)) throw new Error("桁位置の翼厚を確認してください");
    // Keep the first station beyond the requested span, then blend over 25% span.
    const t = Math.min(1, Math.max(0, (f - s.end / 100 - 0.02) / 0.25));
    return (s.height / 1000 / depth) * (1 - t * t * (3 - 2 * t));
  });
}
