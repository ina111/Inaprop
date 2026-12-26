import { useMemo } from "react";
import type { CalculatedCase } from "../model";
import { useCurve } from "../solver/useCurve";
import { verticalAxis } from "./axis";
import { indicators } from "./performance";

// Plot in the units in which the source curve is piecewise linear.
export function DrivePlot({
  base,
  item,
}: {
  base: CalculatedCase;
  item: CalculatedCase;
}) {
  const d = item.design,
    drive = d.drive!;
  const torque = drive.kind === "motor" || drive.kind === "torque";
  const key = torque ? "torque" : "power";
  const load = torque ? indicators(item).torque : item.result.power;
  const supply =
    "value" in drive
      ? [
          [d.rpm * 0.75, drive.value],
          [d.rpm * 1.25, drive.value],
        ]
      : drive.curve.map(([n, v]) => [
          n * drive.ratio,
          (v * drive.efficiency) / 100 / (torque ? drive.ratio : 1),
        ]);
  const lo = supply[0][0],
    hi = supply.at(-1)![0];
  const fixed = useMemo(() => ({ ...d, drive: undefined }), [d]);
  const { rows, failure } = useCurve(base, fixed, "rpm", lo, hi, 13);
  const demand = rows.map((r) => [r.design.rpm, r.values?.[key]] as const);
  demand.push([d.rpm, load]);
  demand.sort((a, b) => a[0] - b[0]);
  const { y, ticks, exp } = verticalAxis([
    ...supply.map((p) => p[1]),
    ...demand.flatMap((p) => (p[1] === undefined ? [] : [p[1]])),
  ]);
  const x = (rpm: number) => (100 * (rpm - lo)) / (hi - lo);
  return (
    <section className="card sweep">
      <div className="curveTitle">
        <h3>運転点 · {torque ? "軸トルク N·m" : "軸動力 W"}</h3>
        <span style={{ display: "flex", gap: 16 }}>
          <b style={{ color: "var(--plot)" }}>プロペラ負荷</b>
          <b style={{ color: "var(--plot-secondary)" }}>駆動側の供給</b>
        </span>
      </div>
      {failure ? (
        <p role="alert">{failure}</p>
      ) : rows.length < 13 ? (
        <p role="status">負荷曲線を計算中…</p>
      ) : (
        <>
          <div
            className="plot curvePlot"
            style={{ cursor: "default" }}
            role="img"
            aria-label={"負荷と供給の交点 " + d.rpm.toFixed(2) + " rpm"}
          >
            {exp !== 0 && (
              <span className="axisScale">
                ×10<sup>{exp}</sup>
              </span>
            )}
            {ticks.map((t) => (
              <div key={t.label} className="hgrid" style={{ top: t.top + "%" }}>
                <span>{t.label}</span>
              </div>
            ))}
            {[0, 0.25, 0.5, 0.75, 1].map((t) => (
              <div key={t} className="vgrid" style={{ left: 100 * t + "%" }}>
                <span>{+(lo + (hi - lo) * t).toPrecision(5)}</span>
              </div>
            ))}
            <svg
              width="100%"
              height="100%"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              <polyline
                points={supply.map(([n, v]) => x(n) + "," + y(v)).join(" ")}
                fill="none"
                stroke="var(--plot-secondary)"
                vectorEffect="non-scaling-stroke"
                strokeWidth="2"
              />
              <path
                d={demand
                  .map(([n, v], i) =>
                    v == null
                      ? ""
                      : (demand[i - 1]?.[1] == null ? "M" : "L") +
                        x(n) +
                        " " +
                        y(v),
                  )
                  .join(" ")}
                fill="none"
                stroke="var(--plot)"
                vectorEffect="non-scaling-stroke"
                strokeWidth="2"
              />
            </svg>
            <b
              className="chosen"
              style={{ left: x(d.rpm) + "%", top: y(load) + "%" }}
            />
          </div>
          <div className="axis">
            プロペラ回転数 rpm · 交点 {d.rpm.toFixed(2)} rpm　{load.toFixed(2)}{" "}
            {torque ? "N·m" : "W"}
          </div>
          {rows.some((r) => r.error) && (
            <p>解析できない回転数では負荷曲線を切っています。</p>
          )}
        </>
      )}
    </section>
  );
}
