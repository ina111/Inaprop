import { useEffect, useRef, useState } from "react";
import * as T from "three";
import {
  Box,
  Maximize,
  Minimize,
  Minus,
  Plus,
  RotateCcw,
  Play,
  Pause,
} from "lucide-react";
import type { CalculatedCase, Point } from "../model";
import { sceneFor } from "./scene";
export function Preview({
  item,
  point,
}: {
  item: CalculatedCase;
  point: Point;
}) {
  const ref = useRef<HTMLDivElement>(null),
    host = useRef<HTMLDivElement>(null);
  const [playing, play] = useState(false),
    [full, expand] = useState(false),
    [fallback, fail] = useState(false);
  const api = useRef({
    mark: (_p: Point) => {},
    view: (_t: number) => {},
    zoom: (_n: number) => {},
    reset: () => {},
    spin: (_b: boolean) => {},
  });
  useEffect(() => {
    const el = host.current!;
    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      fail(true);
      return;
    }
    const { scene, pivot, rotor, mark } = sceneFor(item);
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 30);
    camera.position.z = 6;
    el.appendChild(renderer.domElement);
    let scale = 1,
      tilt = -1.29,
      angle = 0.38,
      spin = false,
      frame = 0,
      last = 0;
    function draw() {
      pivot.rotation.set(
        tilt,
        0,
        tilt === 0 || tilt === -Math.PI / 2 ? 0 : 0.21,
        "ZYX",
      );
      rotor.rotation.z = angle;
      camera.zoom = scale;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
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
      const k = Math.min(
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
      angle += Math.min(t - last, 60) * 0.001;
      last = t;
      draw();
      frame = requestAnimationFrame(tick);
    }
    api.current = {
      mark: (p) => {
        mark(p);
        draw();
      },
      view: (t) => {
        tilt = t;
        angle = 0;
        scale = 1;
        resize();
      },
      zoom,
      reset: () => {
        scale = 1;
        tilt = -1.29;
        angle = 0.38;
        resize();
      },
      spin: (b) => {
        spin = b;
        cancelAnimationFrame(frame);
        if (b) frame = requestAnimationFrame(tick);
      },
    };
    el.onpointerdown = (e) => el.setPointerCapture(e.pointerId);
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
    return () => {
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
    };
  }, [item.result]);
  useEffect(() => api.current.mark(point), [point, item.result]);
  useEffect(() => api.current.spin(playing), [playing, item.result]);
  useEffect(() => {
    const f = () => expand(document.fullscreenElement === ref.current);
    document.addEventListener("fullscreenchange", f);
    return () => document.removeEventListener("fullscreenchange", f);
  }, []);
  const { radius, blades } = item.design;
  return (
    <div ref={ref} className="preview">
      <div
        className="absolute inset-0 touch-none cursor-grab active:cursor-grabbing"
        ref={host}
      />
      {fallback && (
        <svg
          viewBox="-1.2 -0.6 2.4 1.2"
          className="absolute inset-0 w-full h-full"
        >
          {Array.from({ length: blades }, (_, i) => (
            <polygon
              key={i}
              transform={`rotate(-18) scale(1 .55) rotate(${(i * 360) / blades})`}
              fill="#c8dcee"
              points={[
                ...item.result.points.map((p) => [
                  p.r / radius,
                  p.chord / 2 / radius,
                ]),
                ...item.result.points
                  .slice()
                  .reverse()
                  .map((p) => [p.r / radius, -p.chord / 2 / radius]),
              ].join(" ")}
            />
          ))}
          <circle r=".065" fill="#7996ba" />
        </svg>
      )}
      <div className="viewerTitle">
        <Box size={17} />
        {fallback ? "平面図" : "3D 形状"}
      </div>
      <div className="tools">
        {!fallback && (
          <>
            <button
              title={playing ? "一時停止" : "回転"}
              onClick={() => play(!playing)}
            >
              {playing ? <Pause /> : <Play />}
            </button>
            <button title="縮小" onClick={() => api.current.zoom(0.82)}>
              <Minus />
            </button>
            <button title="拡大" onClick={() => api.current.zoom(1 / 0.82)}>
              <Plus />
            </button>
            <button
              title="視点をリセット"
              onClick={() => {
                play(false);
                api.current.reset();
              }}
            >
              <RotateCcw />
            </button>
          </>
        )}
        <button
          title="全画面"
          onClick={() =>
            full ? document.exitFullscreen() : ref.current?.requestFullscreen()
          }
        >
          {full ? <Minimize /> : <Maximize />}
        </button>
      </div>
      <div className="viewerInfo">
        {!fallback && <span>●</span>} r/R {(point.r / radius).toFixed(3)}
      </div>
      {!fallback && (
        <div className="viewAngles">
          <button
            onClick={() => {
              play(false);
              api.current.reset();
            }}
          >
            斜視
          </button>
          <button
            onClick={() => {
              play(false);
              api.current.view(0);
            }}
          >
            正面
          </button>
          <button
            onClick={() => {
              play(false);
              api.current.view(-Math.PI / 2);
            }}
          >
            側面
          </button>
        </div>
      )}
      <div className="viewerHint">
        {fallback ? "WebGL 無効" : "ドラッグで回転"}
      </div>
    </div>
  );
}
