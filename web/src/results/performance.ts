import type { CalculatedCase } from "../model";

export function indicators({ design: d, result: r }: CalculatedCase) {
  const n = d.rpm / 60,
    D = d.radius * 2;
  return {
    torque: r.power / (Math.PI * 2 * n),
    J: d.speed / (n * D),
    CT: r.thrust / (d.rho * n * n * D ** 4),
    CP: r.power / (d.rho * n ** 3 * D ** 5),
    tip: Math.PI * D * n,
    useful: d.speed * r.thrust,
  };
}
export function signed(v: number, digits = 2) {
  const s = v.toFixed(digits);
  return Number(s) > 0 ? "+" + s : s;
}
