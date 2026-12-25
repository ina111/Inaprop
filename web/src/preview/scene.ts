import * as T from "three";
import type { CalculatedCase, Point } from "../model";

function blade(points: Point[], radius: number) {
  const mesh = new T.BufferGeometry(),
    vertices: number[] = [],
    indices: number[] = [];
  const n = 48;
  points.forEach(({ r, chord, theta, thickness }, i) => {
    for (let j = 0; j < n; j++) {
      const a = (j * 2 * Math.PI) / n,
        x = (1 - Math.cos(a)) / 2;
      // Symmetric thickness envelope with a small camber for visualization only.
      const h =
        5 *
          (thickness || 0.12) *
          (0.2969 * Math.sqrt(x) -
            0.126 * x -
            0.3516 * x * x +
            0.2843 * x ** 3 -
            0.1036 * x ** 4) *
          Math.sign(Math.sin(a)) +
        0.08 * x * (1 - x);
      const y = x - 0.45;
      vertices.push(
        r / radius,
        (chord / radius) * (y * Math.cos(theta) - h * Math.sin(theta)),
        (chord / radius) * (y * Math.sin(theta) + h * Math.cos(theta)),
      );
      if (i) {
        const p = i * n + j,
          q = i * n + ((j + 1) % n);
        indices.push(p - n, p, q, q, q - n, p - n);
      }
    }
  });
  for (let j = 1; j < n - 1; j++) {
    const end = (points.length - 1) * n;
    indices.push(end, end + j, end + j + 1, 0, j + 1, j);
  }
  mesh.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return mesh;
}
export function sceneFor(c: CalculatedCase) {
  const scene = new T.Scene(),
    pivot = new T.Group(),
    rotor = new T.Group();
  scene.add(pivot);
  pivot.add(rotor);
  const { radius, blades, hub } = c.design;
  const geometry = blade(c.result.points, radius);
  const metal = new T.MeshPhongMaterial({
    color: 0xbacde3,
    side: T.DoubleSide,
    specular: 0xeef8ff,
    shininess: 30,
  });
  for (let i = 0; i < blades; i++) {
    const b = new T.Mesh(geometry, metal);
    b.rotation.z = (2 * Math.PI * i) / blades;
    rotor.add(b);
  }
  const size = Math.max(0.079, hub / radius);
  function disc(
    r: number,
    h: number,
    z: number,
    color: number,
    x = 0,
    y = 0,
    n = 80,
  ) {
    const obj = new T.Mesh(
      new T.CylinderGeometry(r, r, h, n),
      new T.MeshPhongMaterial({ color, shininess: 28, specular: 0x99aacc }),
    );
    obj.rotation.x = Math.PI / 2;
    obj.position.set(x, y, z);
    rotor.add(obj);
  }
  disc(size, 0.107, 0, 0x637892);
  disc(size * 1.035, 0.018, 0.049, 0xc6d4e1);
  disc(size * 1.035, 0.014, -0.05, 0x9cb5cc);
  disc(size * 0.53, 0.026, 0.068, 0x4c6076);
  disc(size * 0.46, 0.015, 0.087, 0xcbd8e3);
  disc(size * 0.24, 0.016, 0.088, 0x101e31);
  for (let j = 0; j < 6; j++) {
    const a = (j * Math.PI) / 3,
      x = 0.76 * size * Math.cos(a),
      y = 0.76 * size * Math.sin(a);
    disc(0.009, 0.009, 0.061, 0x344861, x, y);
    disc(0.007, 0.009, 0.064, 0xd5e2ed, x, y, 6);
  }
  const ring = new T.Line(
    new T.BufferGeometry().setFromPoints(
      Array.from(
        { length: 257 },
        (_, i) =>
          new T.Vector3(
            Math.cos((i * Math.PI) / 128),
            Math.sin((i * Math.PI) / 128),
            0,
          ),
      ),
    ),
    new T.LineDashedMaterial({
      color: 0x729cce,
      dashSize: 0.022,
      gapSize: 0.018,
      transparent: true,
      opacity: 0.58,
    }),
  );
  ring.computeLineDistances();
  pivot.add(ring);
  for (const axis of [
    [1, 0],
    [0, 1],
  ]) {
    const [a, b] = axis;
    const guide = new T.Line(
      new T.BufferGeometry().setFromPoints([
        new T.Vector3(-a, -b, 0),
        new T.Vector3(a, b, 0),
      ]),
      new T.LineDashedMaterial({
        color: 0x97c2fc,
        dashSize: 0.012,
        gapSize: 0.012,
        transparent: true,
        opacity: 0.3,
      }),
    );
    guide.computeLineDistances();
    pivot.add(guide);
  }
  scene.add(new T.HemisphereLight(0xd7ebff, 0x7c9bbe, 1.55));
  for (const [x, y, z, intensity] of [
    [-2, 3, 3, 1.85],
    [2, -1, 1, 1.35],
    [1, 1, -2, 2.65],
    [-2, -3, 1, 1.1],
  ]) {
    const light = new T.DirectionalLight(0xfafcff, intensity);
    light.position.set(x, y, z);
    scene.add(light);
  }
  return { scene, pivot, rotor };
}
