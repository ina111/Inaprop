import { defaultLayout, type Layout } from "../cad/geometry";
import { useEffect, useMemo, useRef, useState } from "react";
import * as T from "three";
import {
  Orbit,
  RotateCw,
  Maximize,
  Minimize,
  Minus,
  Plus,
  RotateCcw,
  Focus,
  Play,
  Pause,
} from "lucide-react";
import type { CalculatedCase, Point } from "../model";
import { trails } from "./flight";
import { indicators } from "../results/performance";
import { sceneFor } from "./scene";

export function Preview({
  item,
  point,
  layout: override,
  setClockwise,
}: {
  item: CalculatedCase;
  point: Point;
  layout?: Layout;
  setClockwise?: (cw: boolean) => void;
}) {
  const stack = item.design.smooth?.spar?.position ?? defaultLayout.stack;
  const layout = useMemo(
    () => override ?? { stack, clockwise: !!item.clockwise },
    [override, item.clockwise, stack],
  );
  const [flight, setFlight] = useState(false);
  const J = indicators(item).J;
  const [view, selectView] = useState("斜視");
  const direction = useRef<HTMLDivElement>(null);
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
  const pose = useRef<{
    id: number;
    flight: boolean;
    scale: number;
    tilt: number;
    angle: number;
    revolutions: number;
  } | null>(null);
  useEffect(() => {
    const previous = pose.current;
    const keep =
      previous?.id === item.id && previous.flight === flight ? previous : null;
    if (!keep) selectView("斜視");
    const el = host.current!;
    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      fail(true);
      return;
    }
    const { scene, pivot, rotor, mark, marker, ring, arrow } = sceneFor(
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
      pivot.rotation.set(
        tilt,
        0,
        tilt === 0
          ? 0
          : flight
            ? tilt === -Math.PI / 2
              ? -Math.PI / 2
              : -1.43
            : tilt === -Math.PI / 2
              ? 0
              : 0.21,
        "ZYX",
      );
      rotor.rotation.z = angle;
      trail?.update(revolutions);
      pivot.position
        .set(0, 0, trail ? trail.length * (compact ? 0.3 : 0.37) : 0)
        .applyEuler(pivot.rotation);
      camera.zoom = scale;
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      const label = direction.current;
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
        label.style.left =
          Math.min(el.clientWidth - 36, Math.max(36, x)) + "px";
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
        tilt = oblique;
        angle = 0.38;
        resize();
      },
      spin: (b) => {
        spin = b;
        cancelAnimationFrame(frame);
        if (b) {
          last = performance.now();
          frame = requestAnimationFrame(tick);
        }
      },
    };
    el.onpointerdown = (e) => {
      selectView("");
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
    return () => {
      pose.current = { id: item.id, flight, scale, tilt, angle, revolutions };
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
  }, [item.result, layout, flight]);
  useEffect(
    () => api.current.mark(point),
    [point, item.result, layout, flight],
  );
  useEffect(
    () => api.current.spin(playing),
    [playing, item.result, layout, flight],
  );
  useEffect(() => {
    const f = () => expand(document.fullscreenElement === ref.current);
    document.addEventListener("fullscreenchange", f);
    return () => document.removeEventListener("fullscreenchange", f);
  }, []);
  const { radius, blades } = item.design;
  return (
    <div ref={ref} className={flight ? "preview inFlight" : "preview"}>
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
          {item.design.hub > 0 && (
            <circle
              r={item.design.hub / radius}
              stroke="#86afc1"
              strokeWidth=".004"
              fill="none"
            />
          )}
        </svg>
      )}
      {!fallback && <div className="flightLabel" ref={direction} />}
      <div className="viewerTitle">
        {fallback ? (
          "平面図"
        ) : (
          <>
            <button
              aria-pressed={!flight}
              onClick={() => {
                if (flight) {
                  setFlight(false);
                  play(false);
                }
              }}
            >
              3D 形状
            </button>
            <button
              aria-pressed={flight}
              title="前進率 J に応じた翼端軌跡をスロー再生"
              onClick={() => {
                setFlight(true);
                play(true);
              }}
            >
              <Orbit size={15} />
              翼端軌跡
            </button>
          </>
        )}
      </div>
      <div className="tools">
        {!fallback && (
          <>
            <button
              title={playing ? "一時停止" : flight ? "軌跡を再生" : "回転"}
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
                selectView("斜視");
                api.current.reset();
              }}
            >
              <Focus />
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
        {flight ? (
          <div title="前進率 J × 直径（スロー再生）">
            <span>J {J.toFixed(3)}</span>{" "}
            <span className="travel">
              {(J * 2 * radius).toFixed(2)} m / 回転
            </span>
          </div>
        ) : (
          <>
            {!fallback && <span>●</span>} r/R {(point.r / radius).toFixed(3)}
          </>
        )}
      </div>
      {!fallback && (
        <div className="viewAngles">
          <button
            aria-pressed={view === "斜視"}
            onClick={() => {
              if (!flight) play(false);
              selectView("斜視");
              api.current.reset();
            }}
          >
            斜視
          </button>
          <button
            aria-pressed={view === "正面"}
            onClick={() => {
              if (!flight) play(false);
              selectView("正面");
              api.current.view(0);
            }}
          >
            正面
          </button>
          <button
            aria-pressed={view === "側面"}
            onClick={() => {
              if (!flight) play(false);
              selectView("側面");
              api.current.view(-Math.PI / 2);
            }}
          >
            側面
          </button>
        </div>
      )}
      {!fallback && setClockwise && (
        <div
          className="rotationChoice"
          role="group"
          aria-label="正面（+Z 側）から見た回転方向"
        >
          <small>正面から</small>
          {[RotateCcw, RotateCw].map((Icon, i) => {
            const cw = i === 1;
            const label = cw ? "時計回り" : "反時計回り";
            return (
              <button
                key={label}
                type="button"
                aria-pressed={layout.clockwise === cw}
                aria-label={label}
                title={`正面（+Z 側）から${label} · CAD 出力にも反映`}
                onClick={() => {
                  if (cw !== layout.clockwise) setClockwise(cw);
                }}
              >
                <Icon size={15} />
                <span>{cw ? "CW" : "CCW"}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
