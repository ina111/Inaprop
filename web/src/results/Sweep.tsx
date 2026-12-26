import { conditions } from "../design/weather";
import { PerformanceGuide } from "./PerformanceGuide";
import { HorizontalAxis } from "./HorizontalAxis";
import { drives, operatingLabel } from "../design/DriveFields";
import { verticalAxis } from "./axis";
import { Download } from "lucide-react";
import { Button } from "../components/ui/button";
import { analysisId, type CalculatedCase, type Design } from "../model";
import { useCurve } from "../solver/useCurve";
import { exportCurve } from "./csv";

import {
  axes,
  curveSize,
  selectedIndex,
  axisValue,
  environmental,
  operatingAxes,
  type RangeSettings,
} from "../solver/range";
const metrics = {
  rpm: "回転数 rpm",
  efficiency: "推進効率 %",
  thrust: "推力 N",
  power: "プロペラ軸動力 W",
  torque: "トルク N·m",
  CT: "推力係数 CT",
  CP: "動力係数 CP",
};
export type Metric = keyof typeof metrics;
function fmt(v: number) {
  return String(Number(v.toPrecision(5)));
}
type Props = {
  metric: Metric;
  show: (metric: Metric) => void;
  base: CalculatedCase;
  design: Design;
  range: RangeSettings;
  cursor?: number;
  selectValue: (v: number) => void;
  children: (selected: CalculatedCase) => React.ReactNode;
};
export function Sweep({
  metric: requested,
  show,
  base,
  design,
  range,
  cursor,
  selectValue,
  children,
}: Props) {
  const metric =
    requested === "rpm" && !design.drive ? "efficiency" : requested;
  const { axis, lower, upper } = range;
  const count = curveSize(design);
  const lo = +lower,
    hi = +upper;

  const { rows, failure, completed } = useCurve(
    base,
    design,
    axis,
    lo,
    hi,
    count,
  );
  const index = selectedIndex(range, cursor ?? axisValue(design, axis), count);
  function pick(i: number) {
    selectValue(axisValue(rows[i].design, axis));
  }
  const sample = rows[index],
    value = sample?.values;
  const selected = sample?.result
    ? {
        ...base,
        id: analysisId,
        name: "選択条件",
        design: sample.design,
        result: sample.result,
      }
    : undefined;
  const [name, unit] = axes[axis];
  const ys = rows.map((r) => r.values?.[metric]);
  const numbers = ys.filter((v): v is number => v != null);
  const { y, ticks, exp } = verticalAxis(numbers);
  const x = (i: number) => (100 * i) / (count - 1);
  const limited = rows.map((r) => !!r.values?.limited);
  const allLimited =
    numbers.length > 0 && ys.every((v, i) => v == null || limited[i]);
  const [label, suffix] = metrics[metric].split(" ");
  const reading = value?.[metric];
  const formatted =
    reading == null
      ? "—"
      : fmt(reading) + (metric === "CT" || metric === "CP" ? "" : " " + suffix);
  const position = sample && fmt(axisValue(sample.design, axis)) + " " + unit;
  const weather =
    environmental(axis) && sample?.design.weather
      ? conditions(sample.design.weather)
      : null;
  function select(i: number) {
    pick(Math.max(0, Math.min(count - 1, Math.round(i))));
  }
  function scrub(e: React.PointerEvent<HTMLDivElement>) {
    const bounds = e.currentTarget.getBoundingClientRect();
    select(((e.clientX - bounds.left) / bounds.width) * (count - 1));
  }
  // Break both paths across gaps. Flag segments touching a limited solution.
  const paths = ["", ""];
  const gaps: { start: number; end: number }[] = [];
  let previous = -1;
  for (let i = 1; i < ys.length; i++) {
    const a = ys[i - 1],
      b = ys[i];
    if (a == null || b == null) {
      const last = gaps.at(-1);
      if (last && a == null) last.end = i;
      else gaps.push({ start: i - 1, end: i });
      previous = -1;
      continue;
    }
    const warning = Number(!allLimited && (limited[i - 1] || limited[i]));
    if (previous !== warning) paths[warning] += "M" + x(i - 1) + " " + y(a);
    paths[warning] += "L" + x(i) + " " + y(b);
    previous = warning;
  }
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
          <select
            aria-label="表示指標"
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
          <Button
            variant="ghost"
            size="sm"
            disabled={!rows.length}
            onClick={() => exportCurve(base.name, rows, axis)}
          >
            <Download />
            曲線 CSV
          </Button>
        </div>
        <div className="sweepSummary">
          <span>
            {operatingAxes
              .filter((k) => k !== axis && (!design.drive || k !== "rpm"))
              .map((k) => axes[k][0] + " " + design[k] + " " + axes[k][1])
              .join("　")}
            {design.drive && "　" + drives[design.drive.kind]}
            {environmental(axis) ? (
              axis === "altitude" ? (
                "　標準大気・乾燥空気"
              ) : (
                "　現地気圧と" +
                (axis === "temperature" ? "相対湿度" : "気温") +
                "を固定"
              )
            ) : (
              <>　ρ {Number(design.rho.toPrecision(5))} kg/m³</>
            )}
          </span>
        </div>
        {failure ? (
          <p role="alert">{failure}</p>
        ) : rows.length !== count ? (
          <p className="curveProgress" role="status">
            性能曲線を計算中… {Math.floor((100 * completed) / count)}%
          </p>
        ) : (
          <>
            <div
              className="plot curvePlot interactiveCurve"
              role="slider"
              tabIndex={0}
              aria-label={name + "の選択"}
              aria-valuemin={lo}
              aria-valuemax={hi}
              aria-valuenow={axisValue(sample.design, axis)}
              aria-valuetext={position + "、" + label + " " + formatted}
              onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                scrub(e);
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e);
              }}
              onKeyDown={(e) => {
                const keys: Record<string, number> = {
                  ArrowLeft: index - 1,
                  ArrowDown: index - 1,
                  ArrowRight: index + 1,
                  ArrowUp: index + 1,
                  Home: 0,
                  End: count - 1,
                  PageUp: index + (count - 1) / 8,
                  PageDown: index - (count - 1) / 8,
                };
                if (Object.hasOwn(keys, e.key)) {
                  e.preventDefault();
                  select(keys[e.key]);
                }
              }}
            >
              {!numbers.length && (
                <span className="curveEmpty">
                  この範囲では{label}を表示できません
                </span>
              )}
              {exp !== 0 && (
                <span className="axisScale">
                  ×10<sup>{exp}</sup>
                </span>
              )}
              {!!numbers.length &&
                ticks.map(({ label, top }) => (
                  <div key={label} className="hgrid" style={{ top: top + "%" }}>
                    <span>{label}</span>
                  </div>
                ))}
              {numbers.length > 0 &&
                gaps.map(({ start, end }) => (
                  <div
                    key={start}
                    className="missingInterval"
                    style={{
                      left: x(start) + "%",
                      width: x(end - start) + "%",
                    }}
                  />
                ))}
              <HorizontalAxis lo={lo} hi={hi} />
              <svg
                width="100%"
                height="100%"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                {paths.map((path, i) => (
                  <path
                    key={i}
                    d={path}
                    vectorEffect="non-scaling-stroke"
                    fill="none"
                    stroke={i ? "var(--curve-warning)" : "var(--plot)"}
                    strokeDasharray={i ? "6 4" : undefined}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    strokeWidth="2.5"
                  />
                ))}
              </svg>
              {ys.map((v, i) =>
                v != null &&
                ys[i - 1] == null &&
                ys[i + 1] == null &&
                i !== index ? (
                  <b
                    key={i}
                    data-limited={!allLimited && limited[i]}
                    style={{ left: x(i) + "%", top: y(v) + "%" }}
                  />
                ) : null,
              )}
              <div
                className="cursorLine"
                style={{ left: x(index) + "%", top: 0 }}
              />
              {reading != null && (
                <b
                  className="chosen"
                  data-limited={!allLimited && limited[index]}
                  style={{ left: x(index) + "%", top: y(reading) + "%" }}
                />
              )}
            </div>
            <div className="axis">
              {name}（{unit}） · ドラッグで選択
            </div>
            <div className="sample">
              <div>
                <span>{name}</span>
                <strong>{position}</strong>
              </div>
              <div>
                <span>
                  {metric === "CT" || metric === "CP" ? metrics[metric] : label}
                </span>
                <b>{formatted}</b>
              </div>
              {value && (
                <div className="pairedLoad">
                  <span>{metric === "thrust" ? "軸動力" : "推力"}</span>
                  <b>
                    {metric === "thrust"
                      ? fmt(value.power) + " W"
                      : fmt(value.thrust) + " N"}
                  </b>
                </div>
              )}
            </div>
            {weather && (
              <div className="sweepSummary selectedAir">
                {axis !== "temperature" && (
                  <span>気温 {fmt(weather.temperature)} °C</span>
                )}
                {axis !== "humidity" && (
                  <span>相対湿度 {fmt(weather.humidity)} %</span>
                )}
                <span>現地気圧 {weather.pressure} hPa</span>
                <span>ρ {fmt(sample.design.rho)} kg/m³</span>
                <span>ν {sample.design.nu.toExponential(4)} m²/s</span>
              </div>
            )}
            <div className="curveNotes">
              {allLimited ? (
                <span className="curveWarning">
                  曲線全体に翼型データの制限・外挿あり
                </span>
              ) : (
                limited.some(Boolean) && (
                  <span className="curveWarning">
                    橙色の破線は翼型データの制限・外挿あり
                  </span>
                )
              )}
              {best >= 0 && (
                <button onClick={() => pick(best)}>
                  範囲内の最高効率 {rows[best].values?.efficiency?.toFixed(2)} %
                  を表示
                  {!allLimited && limited[best] ? "（制限あり）" : ""}
                </button>
              )}
            </div>
            {sample.error && <p role="alert">{sample.error}</p>}
            {numbers.length > 0 && numbers.length < count && (
              <div className="curveGap">
                斜線部は計算不能または{label}が未定義です。
              </div>
            )}
            {selected && (
              <PerformanceGuide item={selected} axis={axis} metric={metric} />
            )}
          </>
        )}
      </section>
      {selected && rows.length === count && (
        <>
          <h2 className="selectedTitle">
            解析結果　{name} {fmt(axisValue(selected.design, axis))} {unit}　
            {operatingLabel(selected.design)}
          </h2>
          {children(selected)}
        </>
      )}
    </>
  );
}
