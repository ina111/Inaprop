import { ShapeUtils, Vector2, Vector3 } from "three";
import type { Job, Station, XYZ } from "./geometry";

export function mesh(stations: Station[]) {
  const vertices: XYZ[] = [],
    faces: XYZ[] = [];
  const rings = stations.map(({ chord, points }) => {
    if (!chord) return [vertices.push(points[0]) - 1];
    return points.map((p) => vertices.push(p) - 1);
  });
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1],
      b = rings[i];
    for (let j = 0; j < Math.max(a.length, b.length); j++) {
      const p = a[j % a.length],
        q = a[(j + 1) % a.length],
        r = b[j % b.length],
        s = b[(j + 1) % b.length];
      if (p !== q) faces.push([p, q, r]);
      if (r !== s) faces.push([q, s, r]);
    }
  }
  for (const ring of [rings[0], rings.at(-1)!]) {
    if (ring.length === 1) continue;
    const contour = ring.map(
      (i) => new Vector2(vertices[i][1], vertices[i][2]),
    );
    const reverse = ShapeUtils.area(contour) > 0 === (ring === rings[0]);
    for (const [i, j, k] of ShapeUtils.triangulateShape(contour, [])) {
      faces.push([ring[i], ring[reverse ? k : j], ring[reverse ? j : k]]);
    }
  }
  const volume = faces.reduce(
    (v, [a, b, c]) =>
      v +
      new Vector3(...vertices[a]).dot(
        new Vector3(...vertices[b]).cross(new Vector3(...vertices[c])),
      ),
    0,
  );
  if (volume < 0) for (const face of faces) face.reverse();
  return { vertices, faces };
}

export function stl({ stations, blades }: Job) {
  const { vertices, faces } = mesh(stations);
  const edges = new Set<number>();
  for (const t of faces)
    for (let i = 0; i < 3; i++) {
      const edge = t[i] * vertices.length + t[(i + 1) % 3];
      if (edges.has(edge)) throw Error("メッシュの辺が重複しています。");
      edges.add(edge);
    }
  for (const id of edges)
    if (
      !edges.has(
        (id % vertices.length) * vertices.length +
          Math.floor(id / vertices.length),
      )
    )
      throw Error("メッシュが閉じていません。");
  const data = new DataView(new ArrayBuffer(84 + 50 * faces.length * blades));
  data.setUint32(80, faces.length * blades, true);
  let offset = 84;
  const write = (p: Vector3) => {
    for (const v of p) {
      data.setFloat32(offset, v, true);
      offset += 4;
    }
  };
  for (let b = 0; b < blades; b++) {
    const angle = (b * 2 * Math.PI) / blades;
    const points = vertices.map(
      ([x, y, z]) =>
        new Vector3(
          Math.fround(x * Math.cos(angle) - y * Math.sin(angle)),
          Math.fround(x * Math.sin(angle) + y * Math.cos(angle)),
          Math.fround(z),
        ),
    );
    for (const [a, b, c] of faces) {
      const normal = new Vector3()
        .subVectors(points[b], points[a])
        .cross(new Vector3().subVectors(points[c], points[a]));
      if (!(normal.lengthSq() > 0))
        throw Error("縮退した三角形があります。出力範囲を変更してください。");
      write(normal.normalize());
      write(points[a]);
      write(points[b]);
      write(points[c]);
      offset += 2;
    }
  }
  return new Blob([data.buffer], { type: "model/stl" });
}
