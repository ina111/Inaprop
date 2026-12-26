import * as T from "three";
import type { Layout } from "../cad/geometry";
import type { CalculatedCase, Point } from "../model";
import { trails } from "./flight";
import { sceneFor } from "./scene";

export type Pose = {
  id: number;
  flight: boolean;
  scale: number;
  tilt: number;
  angle: number;
  revolutions: number;
};

// Each mounted canvas owns one renderer, observer and animation loop.
export function mountViewer(
  el: HTMLDivElement,
  label: HTMLDivElement | null,
  item: CalculatedCase,
  layout: Layout,
  flight: boolean,
  keep: Pose | null,
  onDrag: () => void,
) {
  let renderer: T.WebGLRenderer;
  try {
    renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return;
  }
  const { showSpar, scene, pivot, rotor, mark, marker, ring, arrow } = sceneFor(
    item,
    layout,
  );
  const trail = flight ? trails(item, layout, rotor, pivot) : null;
  if (trail) {
    marker.visible = false;
    ring.material.opacity = 0.22;
    arrow.setLength(0.93, 0.14, 0.09);
  }
  const oblique = flight ? -1.09 : -1.29;
  let revolutions = keep?.revolutions ?? 0,
    compact = false;
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 30);
  camera.position.z = 6;
  el.appendChild(renderer.domElement);
  let scale = keep?.scale ?? 1,
    tilt = keep?.tilt ?? oblique,
    angle = keep?.angle ?? 0.38,
    spin = false,
    frame = 0,
    last = 0;
  function draw() {
    const side = tilt === -Math.PI / 2;
    const roll = flight ? (side ? -Math.PI / 2 : -1.43) : side ? 0 : 0.21;
    pivot.rotation.set(tilt, 0, tilt === 0 ? 0 : roll, "ZYX");
    rotor.rotation.z = angle;
    trail?.update(revolutions);
    pivot.position
      .set(0, 0, trail ? trail.length * (compact ? 0.3 : 0.37) : 0)
      .applyEuler(pivot.rotation);
    camera.zoom = scale;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);

    if (label) {
      const projected = new T.Vector3(0, 0, flight ? 0.93 : 0.33)
        .applyEuler(pivot.rotation)
        .add(pivot.position)
        .project(camera);
      const z = Math.cos(tilt);
      const text =
        Math.abs(z) > 0.97
          ? z > 0
            ? "⊙ 進行方向・手前"
            : "⊗ 進行方向・奥"
          : "進行方向";
      if (label.textContent !== text) label.textContent = text;
      const x = ((projected.x + 1) * el.clientWidth) / 2,
        y = ((1 - projected.y) * el.clientHeight) / 2;
      label.style.left = Math.min(el.clientWidth - 36, Math.max(36, x)) + "px";
      label.style.top =
        Math.max(
          46,
          Math.min(
            el.clientHeight - 60,
            Math.abs(z) > 0.97 ? y - 28 : y + (projected.y >= 0 ? -16 : 16),
          ),
        ) + "px";
    }
  }
  function resize() {
    const w = el.clientWidth,
      h = el.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h);
    fit(w, h);
  }
  function fit(w: number, h: number) {
    if (!w || !h) return;
    compact = w < 520;
    const length = Math.abs((trail?.length ?? 0) * Math.sin(tilt));
    const k = flight
      ? Math.min(
          w / (compact ? 2.7 + length * 0.8 : 3 + length * 1.14),
          (h - 85) / (2.2 + length * 0.12),
        )
      : Math.min(
          w * 0.46,
          h * Math.min(0.98, 0.4 / Math.hypot(Math.cos(tilt), 0.23)),
        );
    camera.right = w / 2 / k;
    camera.left = -camera.right;
    camera.top = h / 2 / k;
    camera.bottom = -camera.top;
    draw();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(el);
  resize();
  const zoom = (n: number) => {
    scale = T.MathUtils.clamp(scale * n, 0.35, 5);
    draw();
  };
  function tick(t: number) {
    if (!spin) return;
    const delta = Math.min(t - last, 80) * (flight ? 0.0025 : 0.001);
    revolutions += delta / (2 * Math.PI);
    angle += (layout.clockwise ? -1 : 1) * delta;
    last = t;
    draw();
    frame = requestAnimationFrame(tick);
  }
  el.onpointerdown = (e) => {
    onDrag();
    el.setPointerCapture(e.pointerId);
  };
  el.onpointermove = (e) => {
    if (el.hasPointerCapture(e.pointerId)) {
      angle += e.movementX * 0.012;
      tilt += e.movementY * 0.012;
      fit(el.clientWidth, el.clientHeight);
    }
  };
  el.onwheel = (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * 0.01));
    }
  };
  return {
    showSpar: (visible: boolean) => {
      showSpar(visible);
      draw();
    },
    mark: (p: Point) => {
      mark(p);
      draw();
    },
    view: (t: number) => {
      tilt = t;
      angle = 0;
      scale = 1;
      resize();
    },
    zoom,
    reset: () => {
      scale = 1;
      tilt = oblique;
      angle = 0.38;
      resize();
    },
    spin: (b: boolean) => {
      spin = b;
      cancelAnimationFrame(frame);
      if (b) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    },

    dispose(): Pose {
      observer.disconnect();
      cancelAnimationFrame(frame);
      el.onpointerdown = el.onpointermove = el.onwheel = null;
      scene.traverse((obj) => {
        if (obj instanceof T.Mesh || obj instanceof T.Line) {
          obj.geometry.dispose();
          obj.material.dispose();
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
      return { id: item.id, flight, scale, tilt, angle, revolutions };
    },
  };
}
