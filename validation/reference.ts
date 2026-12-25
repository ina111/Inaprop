import type { Design } from "../web/src/model";
// Independent fixed-polar calculations. Integrate over the whole disk with
// inactive hub, at cell midpoints. Never read solver results or fitted zeta.
export function reference(d: Design, count = 4096) {
  const { speed: v, radius: R, hub, blades: B, rpm, rho } = d;
  const { cl, cdmin, k, at } = d.sections[0];
  const ratio = (cdmin + k * (cl - at) ** 2) / cl;
  const { reference: ref, exponent } = d.sections[0];
  const w = (rpm * Math.PI) / 30,
    dr = (R - hub) / count;
  const bem = d.method === "BEM";
  if (!bem && d.method !== "Larrabee") throw Error("unsupported method");
  function integrate(z: number) {
    let power = 0,
      thrust = 0;
    const tip = Math.atan(((1 + (bem ? z / 2 : 0)) * v) / (w * R));
    for (let i = 0; i < count; i++) {
      const r = hub + (i + 0.5) * dr,
        x = (w * r) / v;
      const F =
        (2 / Math.PI) *
        Math.acos(Math.exp((-B * (1 - r / R)) / (2 * Math.sin(tip))));
      // Eq. 16 and Larrabee Eq. 10 give Wc from circulation.
      const pitchRatio = (bem ? 1 + z / 2 : 1) / x;
      const re =
        (((4 * Math.PI * r * F * pitchRatio) / (1 + pitchRatio ** 2)) * v * z) /
        (cl * B * d.nu);
      const eps = ratio * (Math.max(re, 10000) / ref) ** exponent;
      if (bem) {
        // Adkins & Liebeck (1994), Eqs. 1, 7–8 and 18–21. Angular momentum,
        // not the J and I integrals from the production implementation.
        const phi = Math.atan((1 + z / 2) / x);
        const s = Math.sin(phi),
          c = Math.cos(phi);
        const a = (z / 2) * c * c * (1 - (eps * s) / c),
          swirl = (z / (2 * x)) * c * s * (1 + (eps * c) / s);
        const dm = rho * 2 * Math.PI * r * v * (1 + a) * dr;
        thrust += dm * 2 * v * F * a;
        power += dm * 2 * (w * r) ** 2 * F * swirl;
      } else {
        // Larrabee (1979), Eqs. 15–19, light-loading approximation.
        const G = (F * x * x) / (1 + x * x);
        const weight = 2 * Math.PI * r * dr * rho * v * v * z * G;
        thrust += weight * (1 - eps / x) * (1 - z / (2 * (1 + x * x)));
        power +=
          v * weight * (1 + eps * x) * (1 + (z * x * x) / (2 * (1 + x * x)));
      }
    }
    return { power, thrust, efficiency: (100 * thrust * v) / power };
  }
  let lo = 0,
    hi = 1;
  if (integrate(hi).power < d.power) throw Error("outside benchmark bracket");
  for (let n = 0; n < 45; n++) {
    const z = (lo + hi) / 2;
    if (integrate(z).power < d.power) lo = z;
    else hi = z;
  }
  const result = integrate((lo + hi) / 2);
  if (Math.abs(result.power - d.power) > 1e-7 * d.power)
    throw Error("reference power balance failed");
  return result;
}
