import { defaultLayout, type Layout } from "../cad/geometry";
import { useEffect, useMemo, useRef, useState } from "react";
import { mountViewer, type Pose } from "./viewer";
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
import { indicators } from "../results/performance";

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
  const [sparVisible, showSpar] = useState(false);
  const [flight, setFlight] = useState(false);
  const J = indicators(item).J;
  const [view, selectView] = useState("斜視");
  const direction = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLDivElement>(null),
    host = useRef<HTMLDivElement>(null);
  const [playing, play] = useState(false),
    [full, expand] = useState(false),
    [fallback, fail] = useState(false);
  const api = useRef<ReturnType<typeof mountViewer>>(undefined);
  const pose = useRef<Pose | null>(null);
  useEffect(() => {
    const previous = pose.current;
    const keep =
      previous?.id === item.id && previous.flight === flight ? previous : null;
    if (!keep) selectView("斜視");
    const viewer = mountViewer(
      host.current!,
      direction.current,
      item,
      layout,
      flight,
      keep,
      () => selectView(""),
    );
    api.current = viewer;
    fail(!viewer);
    return () => {
      pose.current = viewer?.dispose() ?? null;
      api.current = undefined;
    };
  }, [item.result, layout, flight]);
  useEffect(
    () => api.current?.showSpar(sparVisible && !!item.design.smooth?.spar),
    [sparVisible, item.result, layout, flight],
  );
  useEffect(
    () => api.current?.mark(point),
    [point, item.result, layout, flight],
  );
  useEffect(
    () => api.current?.spin(playing),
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
      <div hidden={fallback} className="flightLabel" ref={direction} />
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
            {item.design.smooth?.spar && (
              <button
                aria-pressed={sparVisible}
                title="桁を透かして表示"
                onClick={() => showSpar(!sparVisible)}
              >
                桁
              </button>
            )}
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
            <button title="縮小" onClick={() => api.current?.zoom(0.82)}>
              <Minus />
            </button>
            <button title="拡大" onClick={() => api.current?.zoom(1 / 0.82)}>
              <Plus />
            </button>
            <button
              title="視点をリセット"
              onClick={() => {
                play(false);
                selectView("斜視");
                api.current?.reset();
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
              api.current?.reset();
            }}
          >
            斜視
          </button>
          <button
            aria-pressed={view === "正面"}
            onClick={() => {
              if (!flight) play(false);
              selectView("正面");
              api.current?.view(0);
            }}
          >
            正面
          </button>
          <button
            aria-pressed={view === "側面"}
            onClick={() => {
              if (!flight) play(false);
              selectView("側面");
              api.current?.view(-Math.PI / 2);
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
