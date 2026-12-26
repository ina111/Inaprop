import { axes, axisNames, type Stress, type Variant } from "./plan";
import type { Sample } from "./evaluatePlan";
export const fmt = (v: number | null | undefined, n = 2) =>
  v == null ? "—" : v.toFixed(n);
function delta(n: number) {
  return (n > 0 ? "+" : "") + Number(n.toPrecision(8));
}
export function changes(v: Variant) {
  return axes
    .filter((k) => v[k])
    .map((k) => axisNames[k] + " " + delta(v[k]) + "%")
    .join(" / ");
}
export function stress(s: Stress) {
  return (
    [
      s.angle && delta(s.angle) + "°",
      s.drag && "Cd +" + s.drag + "%",
      s.loss && "供給 −" + s.loss + "%",
    ]
      .filter(Boolean)
      .join(" / ") || "標準"
  );
}
export function condition(a: Sample) {
  if (!a.reading) return a.error ?? "未評価";
  const { issues, limited } = a.reading;
  return (
    [...issues, ...(limited ? ["制限 " + limited + " 断面"] : [])].join(
      " · ",
    ) || "—"
  );
}
