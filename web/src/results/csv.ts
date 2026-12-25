import { degrees, type CalculatedCase } from "../model";
export function serializeCsv(c: CalculatedCase) {
  const d = c.design,
    r = c.result;
  const lines = [
    ["Number of blades", d.blades],
    ["radius(m)", d.radius],
    ["thrust(N)", r.thrust],
    ["Power(W)", d.power],
    ["Efficiency(%)", r.efficiency],
    ["speed(m/s)", d.speed],
    ["rpm", d.rpm],
    ["hub rad.(m)", d.hub],
    ["air density(kg/m3)", d.rho],
    ["kinematic viscosity(m2/s)", d.nu],
    ["design METHOD", d.method],
    ["Output power(W)", r.power],
    ["Pitch change(deg)", d.pitch],
    ["Limited stations", r.limited],
    ["Viterna Cd90", d.cd90],
    ["Extrapolated stations", r.extrapolated],
    [
      "Polar model",
      d.method === "NAL"
        ? d.narrowBucket
          ? "NAL Fig.24 FX63-137"
          : "NAL Appendix B FX63-137"
        : d.polar
          ? d.polarName === "FX63-137"
            ? "NAL FX63-137"
            : "CSV"
          : "analytic",
    ],
    ["Cl search", !!(d.method === "Harada" && d.polar && d.optimizeCl)],
    ["===="],
    [
      "Position(m)",
      "chord(m)",
      "phi(deg)",
      "gamma",
      "Re",
      "CL",
      "CD",
      "Thickness(m)",
      "theta(deg)",
      "alpha(deg)",
    ],
    ...r.points.map((p) => [
      p.r,
      p.chord,
      p.phi * degrees,
      p.gamma,
      p.re,
      p.cl,
      p.cd,
      p.thickness * p.chord,
      p.theta * degrees,
      p.alpha * degrees,
    ]),
  ];
  return lines.map((l) => l.join(",")).join("\r\n");
}
export function downloadCsv(c: CalculatedCase) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([serializeCsv(c)], {
      type: "text/csv",
    }),
  );
  a.download = c.name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
