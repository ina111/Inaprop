import { selectedFoil } from "../design/catalog";
import type { Design } from "../model";
// Both views sample the same cosine grid. Other models use a schematic envelope.
export function profile(angle: number, thickness: number, d: Design) {
  const x = (1 - Math.cos(angle)) / 2;
  const f = selectedFoil(d);
  if (f) {
    const i = Math.round((Math.acos(1 - 2 * x) / Math.PI) * 48);
    return [x, f.camber[i] + ((angle < Math.PI ? 1 : -1) * f.width[i]) / 2];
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
