import type { Stress, Variant } from "./plan";
import type { Sample } from "./evaluatePlan";
export const fmt = (v: number | null | undefined, n = 2) =>
  v == null ? "—" : v.toFixed(n);
function delta(n: number) {
  return (n > 0 ? "+" : "") + Number(n.toPrecision(8));
}
export function changes(v: Variant) {
  return [
    v.radius && "半径 " + delta(v.radius) + "%",
    v.rpm && "設計回転数 " + delta(v.rpm) + "%",
    v.chord && "翼弦 " + delta(v.chord) + "%",
    v.twist && "ねじり " + delta(v.twist) + "°",
    v.ratio && "変速比 " + delta(v.ratio) + "%",
  ]
    .filter(Boolean)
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
