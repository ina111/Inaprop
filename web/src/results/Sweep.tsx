import { drives, operatingLabel } from "../design/DriveFields";
import { verticalAxis } from "./axis";
import { useEffect, useState } from "react";
import { ChartSpline, Download } from "lucide-react";
import { Button } from "../components/ui/button";
import type { CalculatedCase, Design } from "../model";
import type { Response } from "../solver/protocol";
import { indicators, signed } from "./performance";
import { saveCsv } from "./csv";

import { analysisId, type Result } from "../model";
import { axes, type RangeSettings, type Axis } from "../design/SweepFields";
const metrics = {
  rpm: "回転数 rpm",
  efficiency: "推進効率 %",
  thrust: "推力 N",
  power: "軸動力 W",
  torque: "トルク N·m",
  CT: "推力係数 CT",
  CP: "動力係数 CP",
};
export type Metric = keyof typeof metrics;
type Sample = {
  design: Design;
  error?: string;
  result?: Result;
  values?: { rpm: number } & ReturnType<typeof indicators> &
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
          d.drive && !v ? "" : d.rpm,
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
export function useCurve(
  base: CalculatedCase,
  design: Design,
  axis: Axis,
  lo: number,
  hi: number,
  count: number,
) {
  const [rows, set] = useState<Sample[]>([]);
  const [failure, fail] = useState("");
  useEffect(() => {
    set([]);
    fail("");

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
          d.rpm = data.result.rpm;
          samples.push({
            design: d,
            result: data.result,
            values: {
              rpm: d.rpm,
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
  }, [base, design, axis, lo, hi, count]);
  return { rows, failure };
}
function fmt(v: number) {
  return String(Number(v.toPrecision(5)));
}
type Props = {
  metric: Metric;
  show: (metric: Metric) => void;
  base: CalculatedCase;
  design: Design;
  range: RangeSettings;
  apply: (c: CalculatedCase) => void;
  children: (selected: CalculatedCase) => React.ReactNode;
};
export function Sweep({
  metric: requested,
  show,
  base,
  design,
  range,
  apply,
  children,
}: Props) {
  const metric =
    requested === "rpm" && !design.drive ? "efficiency" : requested;
  const { axis, count, lower, upper } = range;
  const lo = +lower,
    hi = +upper;

  const [chosen, pick] = useState<number>();
  const { rows, failure } = useCurve(base, design, axis, lo, hi, count);
  const index =
    chosen ??
    Math.max(
      0,
      Math.min(
        count - 1,
        Math.round(((design[axis] - lo) / (hi - lo)) * (count - 1)),
      ),
    );
  const sample = rows[index],
    value = sample?.values;
  const selected = sample?.result
    ? {
        ...base,
        id: analysisId,
        name: "選択点",
        design: sample.design,
        result: sample.result,
      }
    : undefined;
  const [name, unit] = axes[axis];
  const ys = rows.map((r) => r.values?.[metric]);
  const numbers = ys.filter((v): v is number => v != null);
  const { y, ticks, exp } = verticalAxis(numbers);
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
      <section className="card sweep">
        <div className="curveTitle">
          <h2>
            <ChartSpline size={18} />
            {name}と{metrics[metric].split(" ")[0]}の関係
          </h2>
          <label>
            表示指標
            <select
              value={metric}
              onChange={(e) => show(e.target.value as Metric)}
            >
              {Object.entries(metrics)
                .filter(([k]) => k !== "rpm" || design.drive)
                .map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <div className="sweepSummary">
          <b>
            {name} {lower} 〜 {upper} {unit} · {count} 点
          </b>
          <span>
            <b>固定条件</b>{" "}
            {(Object.keys(axes) as Axis[])
              .filter((k) => k !== axis && (!design.drive || k !== "rpm"))
              .map((k) => axes[k][0] + " " + design[k] + " " + axes[k][1])
              .join("　")}
            {design.drive && "　" + drives[design.drive.kind]}
            {"　"}ρ {Number(design.rho.toPrecision(5))} kg/m³
          </span>
        </div>
        {failure ? (
          <p role="alert">{failure}</p>
        ) : rows.length !== count ? (
          <p className="curveProgress" role="status">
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
                {exp !== 0 && (
                  <span className="axisScale">
                    ×10<sup>{exp}</sup>
                  </span>
                )}
                {ticks.map(({ label, top }) => (
                  <div key={label} className="hgrid" style={{ top: top + "%" }}>
                    <span>{label}</span>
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
                    stroke="var(--plot)"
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
                      data-limited={!!rows[i].values?.limited}
                      style={{
                        left: x(i) + "%",
                        top: y(v) + "%",
                      }}
                    />
                  ),
                )}
              </div>
            ) : (
              <p>この範囲では指標を表示できません。</p>
            )}
            <div className="axis">
              {name}（{unit}） · グラフまたはスライダーで点を選択
            </div>
            <input
              type="range"
              aria-label="性能曲線の評価点"
              min={0}
              max={count - 1}
              value={index}
              onChange={(e) => pick(+e.target.value)}
            />
            <div className="sample">
              <span>
                選択点 {index + 1} / {count}
              </span>
              <strong>
                {fmt(sample.design[axis])} {unit}
              </strong>
              {value ? (
                <span>
                  {metrics[metric].split(" ")[0]}{" "}
                  {value[metric] == null
                    ? "—"
                    : fmt(value[metric]!) +
                      " " +
                      (metric === "CT" || metric === "CP"
                        ? ""
                        : metrics[metric].split(" ")[1])}
                </span>
              ) : (
                <span role="alert">{sample.error}</span>
              )}
              <Button
                disabled={!selected}
                onClick={() => selected && apply(selected)}
              >
                この点を単点解析へ
              </Button>
              <Button
                variant="outline"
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
                  最高効率の点を選択{"　"}
                  {rows[best].values?.efficiency?.toFixed(2)} %
                  {rows[best].values?.limited ? "（制限あり）" : ""}
                </button>
              )}
            </div>
            {limited > 0 && (
              <p>
                橙色のひし形は翼型データの制限・外挿を含む点です（{limited} /{" "}
                {count} 点）。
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
      </section>
      {selected && rows.length === count && (
        <>
          <h2 className="selectedTitle">
            選択点の詳細　{name} {fmt(selected.design[axis])} {unit}　
            {operatingLabel(selected.design)}
          </h2>
          {children(selected)}
        </>
      )}
    </>
  );
}
