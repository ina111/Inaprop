import { useState } from "react";
import { verticalAxis } from "../results/axis";
import { dominates, eligible, frontier, type Report } from "./evaluatePlan";
import { hasDemand, type Plan } from "./plan";
import { fmt, changes } from "./format";
type Props = {
  energy: boolean;
  reports: Report[];
  p: Plan;
  selected: Report;
  select: (n: number) => void;
  name: (a: Report) => string;
};
export function Candidates({
  energy,
  reports,
  p,
  selected,
  select,
  name,
}: Props) {
  const [graph, showGraph] = useState(true);
  const [onlyFront, filter] = useState(false);
  const axisValue = (r: Report) => (energy ? r.energy! : r.mean!);
  const front = frontier(reports, energy),
    metric = hasDemand(p) ? "最小推力余裕 N" : "最低効率 %";
  const points = reports.filter((r) => r.mean != null && r.worst != null);
  const superior = front.find((r) => dominates(r, selected, energy));
  const plotted = graph && points.length > 1;
  const xLabel = energy ? "軸仕事" : "総合効率";
  const yLabel = hasDemand(p) ? "最小推力余裕" : "最低効率";
  const reading = (r: Report) =>
    xLabel +
    " " +
    fmt(axisValue(r), 4) +
    (energy ? " Wh" : "%") +
    " ／ " +
    yLabel +
    " " +
    fmt(r.worst, 4) +
    (hasDemand(p) ? " N" : "%");
  const ax = verticalAxis(points.map(axisValue)),
    ay = verticalAxis(points.map((r) => r.worst!));
  const x = (r: Report) => 100 - ax.y(axisValue(r)),
    y = (r: Report) => ay.y(r.worst!);
  return (
    <section className="studyGroup">
      <div className="studyTitle">
        <h2>パレート前線　{front.length} 案</h2>
        {points.length > 1 && (
          <div className="switch viewSwitch">
            <button aria-pressed={!graph} onClick={() => showGraph(false)}>
              表
            </button>
            <button aria-pressed={graph} onClick={() => showGraph(true)}>
              パレート図
            </button>
          </div>
        )}
      </div>
      <p className="frontSummary">
        {front.length === 1
          ? name(front[0]) +
            " が" +
            xLabel +
            "と" +
            yLabel +
            "の両方で最良です。"
          : front.length > 1
            ? xLabel +
              "と" +
              yLabel +
              "の一方を保って他方を改善できる別案がない候補です。"
            : "条件を満たす案がありません。"}
        {reports.length > points.length &&
          " 図に表示できない案 " + (reports.length - points.length) + " 件。"}
      </p>
      {plotted ? (
        <div className="card pareto">
          <div className="studyTitle">
            <b>{metric}</b>
            <span>{energy ? "左上" : "右上"}ほど良好</span>
          </div>
          <div className="plot">
            {ay.ticks.map((t) => (
              <div key={t.label} className="hgrid" style={{ top: t.top + "%" }}>
                <span>
                  {t.label}
                  {ay.exp ? "e" + ay.exp : ""}
                </span>
              </div>
            ))}
            {ax.ticks.map((t) => (
              <div
                key={t.label}
                className="vgrid"
                style={{ left: 100 - t.top + "%" }}
              >
                <span>
                  {t.label}
                  {ax.exp ? "e" + ax.exp : ""}
                </span>
              </div>
            ))}
            <svg
              width="100%"
              height="100%"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              <polyline
                strokeDasharray="4 4"
                points={front.map((r) => x(r) + "," + y(r)).join(" ")}
                fill="none"
                stroke="var(--plot)"
                strokeWidth="2"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {points.map((r) => (
              <button
                key={reports.indexOf(r)}
                className="dot"
                data-front={front.includes(r)}
                data-bad={!eligible(r)}
                aria-pressed={r === selected}
                title={name(r) + " " + changes(r.variant) + " · " + reading(r)}
                aria-label={"グラフで選択 " + name(r) + " " + reading(r)}
                style={{ left: x(r) + "%", top: y(r) + "%" }}
                onClick={() => select(reports.indexOf(r))}
              />
            ))}
          </div>
          <div className="axis">{energy ? "軸仕事 Wh" : "総合推進効率 %"}</div>
        </div>
      ) : (
        <>
          <label className="check frontOnly">
            <input
              type="checkbox"
              checked={onlyFront}
              onChange={(e) => filter(e.target.checked)}
            />
            パレート候補のみ表示（{front.length} / {reports.length} 案）
          </label>
          <div className="studyScroll card candidateList">
            <table aria-label="探索候補">
              <thead>
                <tr>
                  <th>選択</th>
                  <th>基準案からの変更</th>
                  <th>総合効率 %</th>
                  <th>{metric}</th>
                  <th>軸仕事 Wh</th>
                  <th>判定</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((r, i) =>
                  onlyFront && !front.includes(r) ? null : (
                    <tr
                      key={i}
                      data-active={selected === r}
                      onClick={() => select(i)}
                    >
                      <td>
                        <button aria-pressed={selected === r}>{name(r)}</button>
                      </td>
                      <td>{changes(r.variant) || "—"}</td>
                      <td data-label="総合効率 %">{fmt(r.mean)}</td>
                      <td data-label={metric}>{fmt(r.worst)}</td>
                      <td data-label="軸仕事 Wh">{fmt(r.energy)}</td>
                      <td>
                        {r.blocked ||
                          (r.unknown
                            ? "未評価あり"
                            : r.failures
                              ? "制約違反"
                              : !eligible(r)
                                ? "集計不可"
                                : front.includes(r)
                                  ? "パレート候補"
                                  : "他案が優位")}
                        {r.limited > 0 ? " *" : ""}
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
      <div className="frontDetail" aria-live="polite">
        <strong>{name(selected)}</strong>
        {selected.mean != null && selected.worst != null && (
          <span>{reading(selected)}</span>
        )}
        {front.includes(selected) ? (
          "パレート候補"
        ) : superior ? (
          <button onClick={() => select(reports.indexOf(superior))}>
            {name(superior)} が優位　{reading(superior)} →
          </button>
        ) : (
          "制約違反または未評価のため、判定対象外です。"
        )}
      </div>
      <p>
        {plotted ? (
          <span className="frontLegend">
            <span>パレート候補</span>
            <span>他案が優位</span>
            {points.some((r) => !eligible(r)) && <span>判定対象外</span>}
          </span>
        ) : (
          "＊ は翼型データの範囲外を含みます。"
        )}
        判定は計算した案に限ります。
      </p>
    </section>
  );
}
