import * as T from "three";
import { bladeRange, type Layout } from "../cad/geometry";
import type { CalculatedCase } from "../model";
import { indicators } from "../results/performance";

const tau = Math.PI * 2;

// In the tracking camera, a point laid down u revolutions ago is
// u * J diameters behind today's rotor and u turns behind its phase.
export function tipPath(
  radius: number,
  pitch: number,
  clockwise: boolean,
  turns: number,
) {
  const phase = (clockwise ? 1 : -1) * tau * turns;
  return new T.Vector3(
    radius * Math.cos(phase),
    radius * Math.sin(phase),
    -pitch * turns,
  );
}

export function trails(
  item: CalculatedCase,
  layout: Layout,
  rotor: T.Group,
  pivot: T.Group,
) {
  const { points } = item.result;
  const radius = points[bladeRange(points).end].r / item.design.radius;
  const pitch = 2 * indicators(item).J; // scene units are radii
  const turns = Math.min(3, 6 / Math.abs(pitch));
  const path = new T.CatmullRomCurve3(
    Array.from({ length: 241 }, (_, i) =>
      tipPath(radius, pitch, layout.clockwise, (turns * i) / 240),
    ),
  );
  const count = item.design.blades;
  const bead = new T.SphereGeometry(0.032, 16, 12);
  // Shared tubes rotate rigidly with the blades. Only the axial scenery moves.
  const layers = [0.012, 0.036, 0.075].map((width, layer) => {
    const geometry = new T.TubeGeometry(path, 360, width, 8, false);
    const fade = [];
    for (let i = 0; i < geometry.attributes.uv.count; i++) {
      const t = geometry.attributes.uv.getX(i);
      fade.push(1, 1, 1, (1 - t) ** 1.45 * [1, 0.16, 0.045][layer]);
    }
    geometry.setAttribute("color", new T.Float32BufferAttribute(fade, 4));
    return geometry;
  });
  for (let i = 0; i < count; i++) {
    const arm = new T.Group();
    arm.rotation.z = (tau * i) / count;
    const color = [0x48ffdf, 0x68acff, 0xffb96a, 0xcf97ff][i % 4];
    for (const layer of layers) {
      arm.add(
        new T.Mesh(
          layer,
          new T.MeshBasicMaterial({
            color,
            transparent: true,
            vertexColors: true,
            depthWrite: false,
            blending: T.AdditiveBlending,
          }),
        ),
      );
    }
    const tip = new T.Mesh(bead, new T.MeshBasicMaterial({ color }));
    tip.position.x = radius;
    arm.add(tip);
    rotor.add(arm);
  }
  const coords = new T.BufferAttribute(new Float32Array(96 * 6), 3);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", coords);
  const streaks = new T.LineSegments(
    geometry,
    new T.LineBasicMaterial({
      color: 0x98eaff,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    }),
  );
  streaks.frustumCulled = false;
  pivot.add(streaks);
  return {
    length: pitch * turns,
    update(revolutions: number) {
      for (let i = 0; i < coords.count / 2; i++) {
        const a = i * 2.4,
          r = 1.12 + ((i * 0.317) % 1);
        const x = r * Math.cos(a),
          y = r * Math.sin(a);
        const z =
          T.MathUtils.euclideanModulo(i * 7.13 - revolutions * pitch, 12) - 9;
        coords.setXYZ(i * 2, x, y, z);
        coords.setXYZ(i * 2 + 1, x, y, z + 0.04 + (i % 6) * 0.025);
      }
      coords.needsUpdate = true;
    },
  };
}
