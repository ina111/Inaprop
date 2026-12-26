import type { Outline } from "./outline";
import { profile } from "../preview/profile";
import type { CalculatedCase, Design, Point } from "../model";

export type XYZ = [number, number, number];
export type Layout = { custom?: Outline; clockwise: boolean; stack: number };
export const defaultLayout: Layout = { clockwise: false, stack: 45 };
export type Station = {
  radius: number;
  chord: number;
  angle: number;
  points: XYZ[];
};
export type Job = {
  stations: Station[];
  blades: number;
  format: "step" | "stl" | "csv" | "dxf";
  ruled: boolean;
};
// Right-handed axes, millimetres. Blade 1 follows +X. +Z is flight direction.
// On a CCW rotor the leading edge travels in +Y at blade 1.
export function section(p: Point, d: Design, layout: Layout): Station {
  const radius = p.r * 1000,
    chord = p.chord * 1000,
    c = Math.cos(p.theta),
    s = Math.sin(p.theta);
  const points: XYZ[] = Array.from({ length: 96 }, (_, i) => {
    const [x, h] = profile((i * Math.PI) / 48, p.thickness, d, layout.custom);
    const v = layout.stack / 100 - x;
    return [
      radius,
      (layout.clockwise ? -1 : 1) * chord * (v * c - h * s),
      chord * (v * s + h * c),
    ];
  });
  return { radius, chord, angle: (p.theta * 180) / Math.PI, points };
}
export function bladeRange(points: Point[]) {
  const start = Math.max(0, points.findIndex((p) => p.chord > 0) - 1);
  let end = points.length - 1;
  while (end > start && !points[end].chord && !points[end - 1].chord) end--;
  return { start, end };
}
export function sections(item: CalculatedCase, layout: Layout) {
  const { start, end } = bladeRange(item.result.points);
  return item.result.points
    .slice(start, end + 1)
    .map((p) => section(p, item.design, layout));
}
function rotate([x, y, z]: XYZ, a: number): XYZ {
  return [
    x * Math.cos(a) - y * Math.sin(a),
    x * Math.sin(a) + y * Math.cos(a),
    z,
  ];
}
const mm = (v: number) => Number(v.toFixed(7));
export function coordinates({ stations, blades, format }: Job) {
  const csv = format === "csv";
  const lines = csv
    ? ["blade,section,point,r_mm,chord_mm,theta_deg,x_mm,y_mm,z_mm"]
    : [
        "0",
        "SECTION",
        "2",
        "HEADER",
        "9",
        "$ACADVER",
        "1",
        "AC1015",
        "9",
        "$INSUNITS",
        "70",
        "4",
        "0",
        "ENDSEC",
        "0",
        "SECTION",
        "2",
        "ENTITIES",
      ];
  for (let b = 0; b < blades; b++) {
    const a = (2 * Math.PI * b) / blades;
    function polyline(name: string, points: XYZ[], closed: boolean) {
      const layer = "B" + (b + 1) + "_" + name;
      lines.push(
        "0",
        "POLYLINE",
        "8",
        layer,
        "66",
        "1",
        "10",
        "0",
        "20",
        "0",
        "30",
        "0",
        "70",
        closed ? "9" : "8",
      );
      for (const pt of points) {
        const [x, y, z] = rotate(pt, a).map(mm);
        lines.push(
          "0",
          "VERTEX",
          "8",
          layer,
          "10",
          String(x),
          "20",
          String(y),
          "30",
          String(z),
          "70",
          "32",
        );
      }
      lines.push("0", "SEQEND", "8", layer);
    }
    stations.forEach(({ points, radius, chord, angle }, i) => {
      if (csv) {
        const loop = chord > 0 ? [...points, points[0]] : [points[0]];
        loop.forEach((pt, k) =>
          lines.push(
            [b + 1, i + 1, k, radius, chord, angle, ...rotate(pt, a)]
              .map(mm)
              .join(","),
          ),
        );
      } else if (chord > 0)
        polyline("SEC_" + String(i + 1).padStart(3, "0"), points, true);
    });
    if (!csv) {
      polyline(
        "LE",
        stations.map((s) => s.points[0]),
        false,
      );
      polyline(
        "TE",
        stations.map((s) => s.points[48]),
        false,
      );
    }
  }
  if (!csv) lines.push("0", "ENDSEC", "0", "EOF");
  return lines.join("\r\n") + "\r\n";
}
