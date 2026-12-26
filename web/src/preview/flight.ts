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
  const bead = new T.SphereGeometry(0.022, 16, 12);
  const trail = new T.TubeGeometry(path, 360, 0.009, 8, false);
  const fade = [];
  for (let i = 0; i < trail.attributes.uv.count; i++) {
    const t = trail.attributes.uv.getX(i);
    fade.push(1, 1, 1, (1 - t) ** 1.6);
  }
  trail.setAttribute("color", new T.Float32BufferAttribute(fade, 4));
  for (let i = 0; i < count; i++) {
    const arm = new T.Group();
    arm.rotation.z = (tau * i) / count;
    const color = [0x91b6df, 0xd9ad8c, 0x85cfc3, 0xb9aad7][i % 4];
    arm.add(
      new T.Mesh(
        trail,
        new T.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.64,
          vertexColors: true,
          depthWrite: false,
        }),
      ),
    );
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
      color: 0x98caff,
      transparent: true,
      opacity: 0.14,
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
