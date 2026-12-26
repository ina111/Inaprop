import type { CalculatedCase, Design, Result } from "../model";

export function indicators({
  design: d,
  result: r,
}: Pick<CalculatedCase, "design" | "result">) {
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

// The drive solver can return a different rpm from the requested starting value.
export function performanceValues(d: Design, result: Result) {
  const design = { ...d, rpm: result.rpm };
  const { points: _, ...values } = result;
  return {
    ...values,
    speed: d.speed,
    pitch: d.pitch,
    ...indicators({ design, result }),
  };
}

// Mean crank torque over a revolution, not the peak load on either pedal.
export function pedalLoad({
  design,
  result,
}: Pick<CalculatedCase, "design" | "result">) {
  const drive = design.drive;
  if (drive?.kind !== "human" || result.power <= 0 || result.rpm <= 0) return;
  const cadence = result.rpm / drive.ratio;
  const power = result.power / (drive.efficiency / 100);
  return { cadence, power, torque: power / (2 * Math.PI * (cadence / 60)) };
}
