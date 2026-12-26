import { readOutline, type Outline } from "./outline";
import { hasFX } from "../preview/profile";
import { stl } from "./mesh";
import { useEffect, useRef, useState, useMemo } from "react";
import { Box, Download, LoaderCircle, X } from "lucide-react";
import { Button } from "../components/ui/button";
import type { CalculatedCase } from "../model";
import { Preview } from "../preview/Preview";
import {
  bladeRange,
  coordinates,
  defaultLayout,
  sections,
  type Job,
} from "./geometry";

const formats = {
  step: ["STEP", "CADで編集する独立した翼ソリッド"],
  stl: ["STL", "三角形メッシュ・バイナリ形式"],
  dxf: ["DXF", "3D閉曲線と前縁・後縁ガイド"],
  csv: ["XYZ CSV", "ロフト用の断面別座標と取付角"],
};
function download(file: Blob, name: string) {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(file);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function CadExport({
  item,
  close,
  setClockwise,
}: {
  item: CalculatedCase;
  close: () => void;
  setClockwise: (cw: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    worker = useRef<Worker | null>(null);
  const [format, select] = useState<Job["format"]>("step");
  const [all, assembly] = useState(false),
    [ruled, rule] = useState(false);
  const clockwise = item.clockwise ?? defaultLayout.clockwise;
  const [stack, setStack] = useState(
    String(item.design.smooth?.spar?.position ?? defaultLayout.stack),
  );
  const [custom, load] = useState<{ name: string; shape: Outline }>();
  const [reading, read] = useState(false);
  const [importError, importWarn] = useState("");
  const pts = item.result.points;
  const limits = bladeRange(pts);
  const [start, root] = useState(limits.start),
    [end, tip] = useState(limits.end);
  const [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [done, finish] = useState("");
  const validStack = stack !== "" && +stack >= 0 && +stack <= 100;
  const layout = useMemo(
    () => ({
      clockwise,
      custom: custom?.shape,
      stack: validStack ? +stack : defaultLayout.stack,
    }),
    [custom, clockwise, stack, validStack],
  );
  const blades = all ? item.design.blades : 1;
  const preview = useMemo(
    () => ({
      ...item,
      design: { ...item.design, blades },
      result: { ...item.result, points: pts.slice(start, end + 1) },
    }),
    [item, blades, pts, start, end],
  );
  const stations = useMemo(() => sections(preview, layout), [preview, layout]);
  const solid = format === "step";
  const invalid =
    importError ||
    (stations.slice(1, -1).some((s) => s.chord <= 0)
      ? "途中に翼弦長ゼロの断面があります。範囲を変更してください。"
      : "") ||
    (!validStack
      ? "基準位置は0〜100%で指定してください。"
      : stations.filter((s) => s.chord > 0).length < 2
        ? "翼弦長が正の断面を2つ以上選んでください。"
        : "");
  function reset() {
    warn("");
    finish("");
  }
  function stop() {
    worker.current?.terminate();
    worker.current = null;
    wait(false);
  }
  useEffect(() => {
    dialog.current?.showModal();
    return () => worker.current?.terminate();
  }, []);
  function run() {
    reset();
    const job: Job = { stations, format, blades, ruled };
    const name =
      item.name.replace(/[\\/:*?"<>|]/g, "_") +
      "-" +
      (all ? "rotor" : "blade") +
      "-" +
      (clockwise ? "CW" : "CCW") +
      "-mm." +
      format;
    function save(file: Blob) {
      download(file, name);
      finish(name);
    }
    if (format === "stl") {
      try {
        save(stl(job));
      } catch (e) {
        warn(String(e));
      }
      return;
    }
    if (!solid) {
      save(
        new Blob([coordinates(job)], {
          type: format === "csv" ? "text/csv" : "application/dxf",
        }),
      );
      return;
    }
    wait(true);
    const fail = () => {
      stop();
      warn(
        "CAD の計算モジュールを読み込めません。再読み込みしてお試しください。",
      );
    };
    try {
      const w = new Worker(new URL("./worker.ts", import.meta.url), {
        type: "module",
      });
      worker.current = w;
      w.onerror = fail;
      w.onmessageerror = fail;
      w.onmessage = ({ data }) => {
        if (worker.current !== w) return;
        stop();
        if (data.error) warn(data.error);
        else save(data.file);
      };
      w.postMessage(job);
    } catch {
      fail();
    }
  }
  return (
    <dialog
      ref={dialog}
      className="cadDialog"
      aria-labelledby="cadTitle"
      onClose={close}
    >
      <div className="cadHead">
        <h2 id="cadTitle">
          <Box />
          CAD 出力
        </h2>
        <Button size="icon" variant="ghost" aria-label="閉じる" onClick={close}>
          <X />
        </Button>
      </div>
      <div className="cadBody">
        <div className="cadView">
          <Preview
            item={preview}
            layout={layout}
            point={pts[Math.round((start + end) / 2)]}
          />
          <h3>{item.name}</h3>
          <div className="cadStats">
            <span>
              半径 {stations[0].radius.toFixed(1)} 〜{" "}
              {stations.at(-1)!.radius.toFixed(1)} mm
            </span>
            <span>{stations.length} 断面</span>
            <span>{blades} 枚</span>
          </div>
          <p>
            原点は回転中心。+X は1枚目の翼端方向、+Z
            は進行方向です。ハブ・取付部は含みません。
          </p>
          {item.design.smooth?.spar && (
            <p className="cadWarning">
              {custom
                ? "翼型を差し替えたため、桁位置の厚みを再確認してください。"
                : "桁位置の翼厚は設計断面で評価しています。"}
              桁の通りと断面間の余裕は CAD で確認してください。
            </p>
          )}
          {!custom && !hasFX(item.design) && !item.design.catalogThickness && (
            <p className="cadWarning">
              断面は近似形状です。翼型座標がないため、翼厚比{" "}
              {pts.some((p) => !p.thickness)
                ? "未指定部分は12%として"
                : "の指定値から"}
              生成します。
            </p>
          )}
          <details className="datOptions">
            <summary>詳細 · 翼型座標の差し替え</summary>
            <div className="datControls">
              <label>
                翼型座標（任意）
                <input
                  type="file"
                  accept=".dat,.txt"
                  disabled={busy || reading}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    reset();
                    read(true);
                    try {
                      if (file.size > 1024 * 1024)
                        throw Error("1 MB 以下のファイルを指定してください。");
                      load({
                        name: file.name,
                        shape: readOutline(await file.text()),
                      });
                      importWarn("");
                    } catch (err) {
                      importWarn(
                        err instanceof Error
                          ? err.message
                          : "ファイルを確認してください。",
                      );
                    } finally {
                      read(false);
                    }
                  }}
                />
              </label>
              {(custom || importError) && (
                <button
                  disabled={busy || reading}
                  onClick={() => {
                    load(undefined);
                    importWarn("");
                    reset();
                  }}
                >
                  元に戻す
                </button>
              )}
            </div>
            <p>
              {custom
                ? custom.name + " を全断面に適用中。"
                : "Selig DAT · 上面後縁から始まる正規化座標。"}{" "}
              後縁は上下の中点で閉じます。
            </p>
          </details>
          {custom && <small>適用中 · {custom.name}</small>}
        </div>
        <fieldset
          disabled={busy || reading}
          className="cadFields"
          onChange={reset}
        >
          <h3>ファイル形式</h3>
          <div className="cadFormats">
            {(Object.keys(formats) as Job["format"][]).map((f) => (
              <button
                type="button"
                key={f}
                aria-pressed={format === f}
                onClick={() => {
                  select(f);
                  reset();
                }}
              >
                {formats[f][0]}
              </button>
            ))}
          </div>
          <p>{formats[format][1]} · mm 単位</p>
          <label>
            出力する翼
            <select
              value={all ? "all" : "one"}
              onChange={(e) => assembly(e.target.value === "all")}
            >
              <option value="one">1枚のみ</option>
              <option value="all">
                全翼（{item.design.blades} 枚を等間隔に配置）
              </option>
            </select>
          </label>
          <label>
            正面（+Z 側）から見た回転方向
            <select
              value={clockwise ? "cw" : "ccw"}
              onChange={(e) => setClockwise(e.target.value === "cw")}
            >
              <option value="ccw">反時計回り · CCW</option>
              <option value="cw">時計回り · CW</option>
            </select>
          </label>
          <label>
            翼弦の基準位置（前縁から）
            <span className="field">
              <input
                type="number"
                min={0}
                max={100}
                step="any"
                aria-label="翼弦の基準位置"
                value={stack}
                onChange={(e) => setStack(e.target.value)}
              />
              <small>%</small>
            </span>
          </label>
          <div className="inputs">
            {[true, false].map((first) => (
              <label key={String(first)}>
                {first ? "開始半径" : "終了半径"}
                <select
                  value={first ? start : end}
                  onChange={(e) => (first ? root : tip)(+e.target.value)}
                >
                  {pts.map((p, i) => (
                    <option
                      key={i}
                      value={i}
                      disabled={
                        i < limits.start ||
                        i > limits.end ||
                        (first ? i >= end : i <= start)
                      }
                    >
                      {(p.r * 1000).toFixed(2)} mm
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {solid && (
            <label>
              断面間のロフト
              <select
                value={ruled ? "linear" : "smooth"}
                onChange={(e) => rule(e.target.value === "linear")}
              >
                <option value="smooth">滑らかに補間</option>
                <option value="linear">断面間を直線で接続</option>
              </select>
            </label>
          )}
        </fieldset>
      </div>
      <div className="cadFoot">
        {invalid || error ? (
          <div role="alert">{invalid || error}</div>
        ) : (
          <span role="status">
            {busy
              ? "ソリッドを生成・検査中…"
              : done
                ? "出力済み　" + done
                : "出力設定は空力計算に影響しません。"}
          </span>
        )}
        {busy ? (
          <Button onClick={stop} variant="outline">
            <LoaderCircle className="animate-spin" />
            中止
          </Button>
        ) : (
          <Button onClick={run} disabled={!!invalid || reading}>
            <Download />
            {formats[format][0]} を保存
          </Button>
        )}
      </div>
    </dialog>
  );
}
