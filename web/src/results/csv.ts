import { environmental, type Axis } from "../solver/range";
import type { Sample } from "../solver/useCurve";
import { download } from "../download";
import { conditions } from "../design/weather";
import { indicators } from "./performance";
import { degrees, type CalculatedCase } from "../model";
export function serializeCsv(c: CalculatedCase) {
  const d = c.design,
    r = c.result;
  const { torque, J, CT, CP } = indicators(c);
  const w = d.weather && !d.directAir ? conditions(d.weather) : null;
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
    ...(w
      ? [
          [
            "altitude(m)",
            d.weather?.temperature === null &&
            d.weather.pressure === null &&
            w.humidity === 0
              ? w.altitude
              : "",
          ],
          ["temperature(C)", w.temperature],
          ["relative humidity(%)", w.humidity],
          ["pressure(hPa)", w.pressure],
        ]
      : []),
    ["design METHOD", d.method],
    ["Output power(W)", r.power],
    ["Torque(N m)", torque],
    ["J", J],
    ["CT", CT],
    ["CP", CP],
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
          ? d.catalogThickness
            ? "NeuralFoil 0.4.3 " + d.polarName
            : d.polarName === "FX63-137"
              ? "NAL FX63-137"
              : "CSV"
          : "analytic",
    ],
    ...(d.drive
      ? [
          ["Drive", d.drive.kind],
          ...("value" in d.drive
            ? [
                [
                  d.drive.kind === "power"
                    ? "Shaft power(W)"
                    : "Shaft torque(N m)",
                  d.drive.value,
                ],
              ]
            : [
                ["Speed ratio", d.drive.ratio],
                ["Transmission efficiency(%)", d.drive.efficiency],
                ["Source rpm", d.rpm / d.drive.ratio],
                ["rpm", d.drive.kind === "human" ? "Power(W)" : "Torque(N m)"],
                ...d.drive.curve,
              ]),
        ]
      : []),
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
  saveCsv(c.name, serializeCsv(c));
}
export function saveCsv(name: string, content: string) {
  download(new Blob([content], { type: "text/csv" }), name + ".csv");
}
export function exportCurve(name: string, rows: Sample[], axis: Axis) {
  const air = environmental(axis);
  function weatherColumns(d: CalculatedCase["design"]) {
    if (!air || !d.weather) return [];
    const w = conditions(d.weather);
    return [
      axis === "altitude" ? w.altitude : "",
      w.temperature,
      w.humidity,
      w.pressure,
    ];
  }
  saveCsv(
    name + "-curve",
    [
      "speed(m/s),rpm,pitch(deg),rho,nu,thrust(N),power(W),efficiency(%),torque(N m),J,CT,CP,limited,extrapolated," +
        (air ? "altitude(m),temperature(C),humidity(%),pressure(hPa)," : "") +
        "status",
      ...rows.map(({ design: d, values: v }) =>
        [
          d.speed,
          d.drive && !v ? "" : d.rpm,
          d.pitch,
          d.rho,
          d.nu,
          v?.thrust,
          v?.power,
          v?.efficiency,
          v?.torque,
          v?.J,
          v?.CT,
          v?.CP,
          v?.limited,
          v?.extrapolated,
          ...weatherColumns(d),
          v ? "ok" : "failed",
        ].join(","),
      ),
    ].join("\r\n"),
  );
}
