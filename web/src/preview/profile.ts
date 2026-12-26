import { selectedFoil } from "../design/outlines";
import type { Design } from "../model";
import type { Outline } from "../cad/outline";
import raw from "../design/fx63137-shape.json?raw";
const fx: Outline = JSON.parse(raw);
export function hasFX(d: Design) {
  return d.method === "NAL" || !!(d.polar && d.polarName === "FX63-137");
}

// Both views sample the same cosine grid. Other models use a schematic envelope.
export function profile(
  angle: number,
  thickness: number,
  d: Design,
  custom?: Outline,
) {
  const x = (1 - Math.cos(angle)) / 2;
  const f = custom ?? selectedFoil(d) ?? (hasFX(d) ? fx : undefined);
  if (f) {
    const i = Math.round((Math.acos(1 - 2 * x) / Math.PI) * 48);
    const scale = f === fx && thickness > 0 ? thickness / 0.137 : 1;
    return [
      x,
      f.camber[i] +
        (i === 48 || i === 0
          ? 0
          : ((angle < Math.PI ? 1 : -1) * f.width[i] * scale) / 2),
    ];
  }
  const h =
    5 *
      (thickness || 0.12) *
      (0.2969 * Math.sqrt(x) -
        0.126 * x -
        0.3516 * x * x +
        0.2843 * x ** 3 -
        0.1036 * x ** 4) *
      Math.sign(Math.sin(angle)) +
    0.08 * x * (1 - x);
  return [x, h];
}
