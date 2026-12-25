import { useEffect, useState } from "react";
import { ChartSpline, Download } from "lucide-react";
import { Button } from "../components/ui/button";
import type { CalculatedCase, Design } from "../model";
import type { Response } from "../solver/protocol";
import { indicators, signed } from "./performance";
import { saveCsv } from "./csv";

const axes = { speed: "速度 m/s", rpm: "回転 rpm", pitch: "取付角増分 °" };
type Axis = keyof typeof axes;
const metrics = {
  efficiency: "推進効率 %",
  thrust: "推力 N",
  power: "軸動力 W",
  torque: "トルク N·m",
  CT: "推力係数 CT",
  CP: "動力係数 CP",
};
type Metric = keyof typeof metrics;
type Sample = {
  design: Design;
  error?: string;
  values?: ReturnType<typeof indicators> &
    Pick<
      CalculatedCase["result"],
      "power" | "thrust" | "efficiency" | "limited" | "extrapolated"
    >;
};
function exportCurve(name: string, rows: Sample[]) {
  saveCsv(
    name + "-curve",
    [
      "speed(m/s),rpm,pitch(deg),rho,nu,thrust(N),power(W),efficiency(%),torque(N m),J,CT,CP,limited,extrapolated,status",
      ...rows.map(({ design: d, values: v }) =>
        [
          d.speed,
          d.rpm,
          d.pitch,
          d.rho,
          d.nu,
          v?.thrust,
          v?.power,
          v?.efficiency,
          v?.torque,
          v?.J,
          v?.CT,
          v?.CP,
          v?.limited,
          v?.extrapolated,
          v ? "ok" : "failed",
        ].join(","),
      ),
    ].join("\r\n"),
  );
}
function useCurve(
  base: CalculatedCase,
  design: Design,
  axis: Axis,
  lo: number,
  hi: number,
  count: number,
  valid: boolean,
) {
  const [rows, set] = useState<Sample[]>([]);
  const [failure, fail] = useState("");
  useEffect(() => {
    set([]);
    fail("");
    if (!valid) return;
    let worker: Worker | undefined;
    const abort = () => {
      worker?.terminate();
      fail("性能曲線を計算できませんでした。");
    };
    const samples: Sample[] = [];
    function next() {
      const x = lo + (hi - lo) * (samples.length / (count - 1));
      const d = { ...design, [axis]: x };
      if (!worker) return;
      worker.onmessage = ({ data }: MessageEvent<Response>) => {
        if ("error" in data) samples.push({ design: d, error: data.error });
        else {
          const { power, thrust, efficiency, limited, extrapolated } =
            data.result;
          samples.push({
            design: d,
            values: {
              power,
              thrust,
              efficiency,
              limited,
              extrapolated,
              ...indicators({ ...base, design: d, result: data.result }),
            },
          });
        }
        set([...samples]);
        if (samples.length < count) next();
        else worker?.terminate();
      };
      worker.postMessage({ ...d, analysis: base.result.points });
    }
    const timer = setTimeout(() => {
      try {
        worker = new Worker(new URL("../solver/worker.ts", import.meta.url), {
          type: "module",
        });
        worker.onerror = abort;
        worker.onmessageerror = abort;
        next();
      } catch {
        abort();
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [base, design, axis, lo, hi, count, valid]);
  return { rows, failure };
}
function fmt(v: number) {
  return String(Number(v.toPrecision(5)));
}
type Props = {
  base: CalculatedCase;
  design: Design;
  disabled: boolean;
  apply: (design: Design) => void;
};
export function Sweep(props: Props) {
  const [axis, change] = useState<Axis>("speed");
  return (
    <section className="card sweep">
      <div className="curveTitle">
        <h2>
          <ChartSpline size={18} />
          性能曲線
        </h2>
        <small>形状固定で再解析 · 上の条件から1項目を変更</small>
      </div>
      <RangePanel {...props} axis={axis} change={change} key={axis} />
    </section>
  );
}
function RangePanel({
  base,
  design,
  disabled,
  apply,
  axis,
  change,
}: Props & { axis: Axis; change: (a: Axis) => void }) {
  const center = design[axis],
    span = axis === "pitch" ? 4 : center * 0.4;
  const [lower, min] = useState(fmt(center - span)),
    [upper, max] = useState(fmt(center + span));
  const [count, size] = useState(9),
    [metric, show] = useState<Metric>("efficiency");
  const [chosen, pick] = useState<number>();
  const lo = Number(lower),
    hi = Number(upper),
    valid =
      !!lower &&
      !!upper &&
      Number.isFinite(hi - lo) &&
      lo < hi &&
      (axis === "pitch" || lo > 0);
  const { rows, failure } = useCurve(base, design, axis, lo, hi, count, valid);
  useEffect(() => pick(undefined), [design]);
  const index =
    chosen ??
    Math.max(
      0,
      Math.min(
        count - 1,
        Math.round(((center - lo) / (hi - lo)) * (count - 1)),
      ),
    );
  const sample = rows[index],
    value = sample?.values;
  const ys = rows.map((r) => r.values?.[metric]);
  const numbers = ys.filter((v): v is number => v != null);
  const low = Math.min(...numbers),
    high = Math.max(...numbers),
    pad = (high - low || Math.abs(high) || 1) * 0.1;
  const y = (v: number) => (100 * (high + pad - v)) / (high - low + 2 * pad);
  const x = (i: number) => (100 * i) / (count - 1);
  const limited = rows.filter((r) => r.values?.limited).length;
  const best = rows.reduce<number>(
    (a, row, i) =>
      (row.values?.efficiency ?? -Infinity) >
      (rows[a]?.values?.efficiency ?? -Infinity)
        ? i
        : a,
    -1,
  );
  return (
    <>
      <div className="rangeFields">
        <label>
          変化させる条件
          <select value={axis} onChange={(e) => change(e.target.value as Axis)}>
            {Object.entries(axes).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          下限
          <input
            type="number"
            step="any"
            value={lower}
            onChange={(e) => {
              min(e.target.value);
              pick(undefined);
            }}
          />
        </label>
        <label>
          上限
          <input
            type="number"
            step="any"
            value={upper}
            onChange={(e) => {
              max(e.target.value);
              pick(undefined);
            }}
          />
        </label>
        <label>
          点数
          <select
            aria-label="点数"
            value={count}
            onChange={(e) => {
              size(+e.target.value);
              pick(undefined);
            }}
          >
            {[5, 9, 17, 33].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          表示指標
          <select
            value={metric}
            onChange={(e) => show(e.target.value as Metric)}
          >
            {Object.entries(metrics).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!valid ? (
        <p role="alert">
          下限は上限より小さく、速度と回転は正の値にしてください。
        </p>
      ) : failure ? (
        <p role="alert">{failure}</p>
      ) : rows.length !== count ? (
        <p role="status">
          計算中 {rows.length} / {count}
        </p>
      ) : (
        <>
          {numbers.length ? (
            <div
              className="plot curvePlot"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                pick(
                  Math.max(
                    0,
                    Math.min(
                      count - 1,
                      Math.round(
                        ((e.clientX - r.left) / r.width) * (count - 1),
                      ),
                    ),
                  ),
                );
              }}
            >
              {(high === low ? [0] : [0, 1, 2, 3, 4]).map((i) => (
                <div
                  key={i}
                  className="hgrid"
                  style={{ top: y(high - ((high - low) * i) / 4) + "%" }}
                >
                  <span>{fmt(high - ((high - low) * i) / 4)}</span>
                </div>
              ))}
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="vgrid" style={{ left: i * 25 + "%" }}>
                  <span>{fmt(lo + ((hi - lo) * i) / 4)}</span>
                </div>
              ))}
              <svg
                width="100%"
                height="100%"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                <path
                  d={ys
                    .map((v, i) =>
                      v == null
                        ? ""
                        : (ys[i - 1] == null ? "M" : "L") + x(i) + " " + y(v),
                    )
                    .join(" ")}
                  vectorEffect="non-scaling-stroke"
                  fill="none"
                  stroke="#00897d"
                  strokeWidth="2.5"
                />
              </svg>
              <div
                className="cursorLine"
                style={{ left: x(index) + "%", top: 0 }}
              />
              {ys.map((v, i) =>
                v == null ? null : (
                  <b
                    key={i}
                    className={i === index ? "chosen" : ""}
                    style={{
                      left: x(i) + "%",
                      top: y(v) + "%",
                      background: rows[i].values?.limited
                        ? "#bc690c"
                        : "#00897d",
                    }}
                  />
                ),
              )}
            </div>
          ) : (
            <p>この範囲では指標を表示できません。</p>
          )}
          <input
            type="range"
            aria-label="性能曲線の評価点"
            min={0}
            max={count - 1}
            value={index}
            onChange={(e) => pick(+e.target.value)}
          />
          <div className="sample">
            <strong>
              {fmt(sample.design[axis])} {axes[axis].split(" ")[1]}
            </strong>
            {value ? (
              <>
                <span>
                  効率{" "}
                  {value.efficiency == null
                    ? "—"
                    : value.efficiency.toFixed(2) + " %"}
                </span>
                <span>推力 {value.thrust.toFixed(2)} N</span>
                <span>軸動力 {value.power.toFixed(1)} W</span>
                {!["power", "thrust", "efficiency"].includes(metric) && (
                  <span>
                    {metrics[metric]} {fmt(value[metric]!)}
                  </span>
                )}
              </>
            ) : (
              sample.error
            )}
            <Button
              disabled={!value || disabled}
              onClick={() => apply(sample.design)}
            >
              この点で解析
            </Button>
            <Button
              variant="outline"
              disabled={disabled}
              onClick={() => exportCurve(base.name, rows)}
            >
              <Download />
              曲線 CSV
            </Button>
          </div>
          <div className="curveNotes">
            {value && (
              <span>
                設計点からの動力差{" "}
                <b>{signed(value.power - base.result.power, 1)} W</b>
              </span>
            )}
            {best >= 0 && (
              <button onClick={() => pick(best)}>
                計算した点の最高効率へ　
                {rows[best].values?.efficiency?.toFixed(2)} %
                {rows[best].values?.limited ? "（制限あり）" : ""}
              </button>
            )}
          </div>
          {limited > 0 && (
            <p>
              橙色は翼型データの制限・外挿を含む点です（{limited} / {count}{" "}
              点）。
            </p>
          )}
          {numbers.length < count && (
            <p>
              計算失敗または指標が未定義の {count - numbers.length}{" "}
              点は線を切って表示します。
            </p>
          )}
        </>
      )}
    </>
  );
}
