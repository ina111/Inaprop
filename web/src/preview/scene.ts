import { section, sections, type Layout } from "../cad/geometry";
import * as T from "three";
import type { CalculatedCase, Point } from "../model";

import { mesh } from "../cad/mesh";
function blade(item: CalculatedCase, layout: Layout) {
  const { vertices, faces } = mesh(sections(item, layout));
  const geometry = new T.BufferGeometry();
  const scale = item.design.radius * 1000;
  geometry.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      vertices.flat().map((n) => n / scale),
      3,
    ),
  );
  geometry.setIndex(faces.flat());
  geometry.computeVertexNormals();
  return geometry;
}
export function sceneFor(c: CalculatedCase, layout: Layout) {
  const scene = new T.Scene(),
    pivot = new T.Group(),
    rotor = new T.Group();
  scene.add(pivot);
  pivot.add(rotor);
  const { radius, blades, hub } = c.design;
  const geometry = blade(c, layout);
  const metal = new T.MeshPhongMaterial({
    color: 0xd2e4ed,
    side: T.DoubleSide,
    specular: 0xeef8ff,
    shininess: 30,
  });
  const spar = c.design.smooth?.spar;
  const rods = new T.Group();
  rotor.add(rods);
  if (spar) {
    const r = spar.diameter / (2000 * radius);
    const length = ((1 - hub / radius) * spar.end) / 100;
    const tube = new T.CylinderGeometry(r, r, length, 40);
    tube.rotateZ(-Math.PI / 2);
    tube.translate(hub / radius + length / 2, 0, 0);
    const finish = new T.MeshPhongMaterial({
      color: 0xdf955b,
      specular: 0x4a3225,
      shininess: 18,
    });
    for (let i = 0; i < blades; i++) {
      const rod = new T.Mesh(tube, finish);
      rod.rotation.z = (2 * Math.PI * i) / blades;
      rods.add(rod);
    }
  }
  function showSpar(visible: boolean) {
    rods.visible = visible;
    metal.transparent = visible;
    metal.opacity = visible ? 0.29 : 1;
    metal.depthWrite = !visible;
    metal.needsUpdate = true;
  }
  showSpar(false);
  for (let i = 0; i < blades; i++) {
    const b = new T.Mesh(geometry, metal);
    b.rotation.z = (2 * Math.PI * i) / blades;
    rotor.add(b);
  }
  // The design defines a radius, not a mounting interface.
  if (hub > 0) {
    const edge = new T.LineLoop(
      new T.BufferGeometry().setFromPoints(
        Array.from(
          { length: 96 },
          (_, i) =>
            new T.Vector3(
              (Math.cos((i * Math.PI) / 48) * hub) / radius,
              (Math.sin((i * Math.PI) / 48) * hub) / radius,
              0,
            ),
        ),
      ),
      new T.LineBasicMaterial({
        color: 0x84b1c8,
        transparent: true,
        opacity: 0.7,
      }),
    );
    pivot.add(edge);
  }
  const arrow = new T.ArrowHelper(
    new T.Vector3(0, 0, 1),
    new T.Vector3(),
    0.33,
    0xb5dcff,
    0.065,
    0.035,
  );
  pivot.add(arrow);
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
      color: 0x64adf2,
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
  const marker = new T.Group();
  rotor.add(marker);
  const band = new T.Mesh(
    new T.BoxGeometry(0.012, 1, 0.008),
    new T.MeshBasicMaterial({ color: 0xe8a471, depthTest: false }),
  );
  band.renderOrder = 5;
  marker.add(band);
  const dot = new T.Mesh(
    new T.SphereGeometry(0.019),
    new T.MeshBasicMaterial({ color: 0xe8a471, depthTest: false }),
  );
  dot.renderOrder = 6;
  marker.add(dot);
  function mark(point: Point) {
    marker.position.x = point.r / radius;
    const sign = layout.clockwise ? -1 : 1;
    marker.rotation.x = sign * point.theta;
    const ring = section(point, c.design, layout).points;
    marker.position.y = (ring[0][1] + ring[48][1]) / (2000 * radius);
    marker.position.z = (ring[0][2] + ring[48][2]) / (2000 * radius);
    band.scale.y = point.chord / radius + 0.05;
    dot.position.y = sign * band.scale.y * 0.5;
  }
  return { showSpar, scene, pivot, rotor, mark, marker, ring, arrow };
}
