import {
  assembleWire,
  Edge,
  makeFace,
  Face,
  makeSolid,
  setOC,
  measureVolume,
  exportSTEP,
  importSTEP,
} from "replicad";
import type init from "replicad-opencascadejs";
import type { Job, Station } from "./geometry";
type Kernel = Awaited<ReturnType<typeof init>>;
// Natural cubic interpolant at the shared cosine-grid indices.
// Uniform knots keep matching chord positions aligned along the span.
function poles(v: number[]) {
  const n = v.length - 1,
    q = v.slice(),
    diag = [1];
  for (let i = 1; i < n; i++) {
    const f = i === 1 ? 1 : 1 / diag[i - 1];
    diag[i] = 4 - (i === 1 ? 0 : f);
    q[i] = 6 * v[i] - f * q[i - 1];
  }
  for (let i = n - 1; i > 0; i--) q[i] = (q[i] - q[i + 1]) / diag[i];
  return [
    v[0],
    (2 * v[0] + q[1]) / 3,
    ...q.slice(1, n),
    (2 * v[n] + q[n - 1]) / 3,
    v[n],
  ];
}
function wire(oc: Kernel, { points }: Station) {
  const loop = [...points.slice(48), ...points.slice(0, 49)];
  const [x, y, z] = [0, 1, 2].map((k) => poles(loop.map((p) => p[k])));
  const coords = new oc.NCollection_Array1_gp_Pnt(1, x.length);
  const knots = new oc.NCollection_Array1_double(1, loop.length);
  const mult = new oc.NCollection_Array1_int(1, loop.length);
  for (let i = 0; i < x.length; i++) {
    const p = new oc.gp_Pnt(x[i], y[i], z[i]);
    coords.SetValue(i + 1, p);
    p.delete();
  }
  for (let i = 0; i < loop.length; i++) {
    knots.SetValue(i + 1, i);
    mult.SetValue(i + 1, i === 0 || i === loop.length - 1 ? 4 : 1);
  }
  const curve = new oc.Geom_BSplineCurve(coords, knots, mult, 3, false);
  const edge = new Edge(new oc.BRepBuilderAPI_MakeEdge(curve).Edge());
  return assembleWire([edge]);
}
export async function solid(oc: Kernel, { stations, blades, ruled }: Job) {
  setOC(oc);
  const first = stations[0],
    last = stations[stations.length - 1];
  const valid = stations.filter((s) => s.chord > 0);
  if (
    valid.length < 2 ||
    valid.length !==
      stations.length - Number(!first.chord) - Number(!last.chord)
  )
    throw Error("翼弦長が正の連続した断面を2つ以上選んでください。");

  const blade = surfaceLoft(oc, stations, ruled);
  if (measureVolume(blade) < 0) blade.wrapped.Reverse();
  function check(shape: import("replicad").Shape3D) {
    const analyzer = new oc.BRepCheck_Analyzer(shape.wrapped, true);
    const ok = analyzer.IsValid();
    analyzer.delete();
    if (!ok || !(measureVolume(shape) > 0))
      throw Error(
        "形状検査に失敗しました。断面範囲やロフト方法を変更してください。",
      );
  }
  check(blade);
  const [[x0], [x1]] = blade.boundingBox.bounds;
  if (Math.abs(x0 - first.radius) > 0.05 || Math.abs(x1 - last.radius) > 0.05)
    throw Error(
      "半径の誤差が 0.05 mm を超えています。断面間を直線で接続してください。",
    );
  const parts = Array.from({ length: blades }, (_, i) => ({
    name: "Blade " + (i + 1),
    shape: blade.clone().rotate((360 * i) / blades, [0, 0, 0], [0, 0, 1]),
  }));
  const file = exportSTEP(parts, { unit: "MM", modelUnit: "MM" });
  const reread = await importSTEP(file);
  const solids = reread.solids;
  if (solids.length !== blades)
    throw Error("STEP のソリッド数が一致しません。");
  for (const part of solids) {
    check(part);
    if (Math.abs(measureVolume(part) / measureVolume(blade) - 1) > 0.001)
      throw Error("STEP の読み戻しで体積が一致しません。");
  }
  return file;
}
// Tensor product surface. A separate span parameter prevents chord variation
// near a pointed tip from pulling the surface beyond the specified radius.
function surfaceLoft(oc: Kernel, stations: Station[], ruled: boolean) {
  const rows = stations.map(({ points }) => {
    const loop = [...points.slice(48), ...points.slice(0, 49)];
    return [0, 1, 2].map((k) => poles(loop.map((p) => p[k])));
  });
  const n = stations.length;
  const nv = ruled ? n : n + 2;
  const grid = new oc.NCollection_Array2_gp_Pnt(1, 99, 1, nv);
  for (let i = 0; i < 99; i++) {
    const [x, y, z] = [0, 1, 2].map((k) => {
      const values = rows.map((row) => row[k][i]);
      return ruled ? values : poles(values);
    });
    for (let j = 0; j < nv; j++) {
      const p = new oc.gp_Pnt(x[j], y[j], z[j]);
      grid.SetValue(i + 1, j + 1, p);
      p.delete();
    }
  }
  function axis(count: number, deg: number) {
    const knots = new oc.NCollection_Array1_double(1, count);
    const mult = new oc.NCollection_Array1_int(1, count);
    for (let i = 0; i < count; i++) {
      knots.SetValue(i + 1, i);
      mult.SetValue(i + 1, i === 0 || i === count - 1 ? deg + 1 : 1);
    }
    return { knots, mult };
  }
  const degree = ruled ? 1 : 3;
  const u = axis(97, 3),
    v = axis(n, degree);
  const surface = new oc.Geom_BSplineSurface(
    grid,
    u.knots,
    v.knots,
    u.mult,
    v.mult,
    3,
    degree,
    false,
    false,
  );
  const faces = [0, 48].map(
    (start) =>
      new Face(
        new oc.BRepBuilderAPI_MakeFace(
          surface,
          start,
          start + 48,
          0,
          n - 1,
          1e-6,
        ).Face(),
      ),
  );
  for (const station of [stations[0], stations[n - 1]])
    if (station.chord > 0) faces.push(makeFace(wire(oc, station)));
  return makeSolid(faces);
}
