import { useState } from "react";
import { Button } from "../components/ui/button";
import { saveCsv } from "../results/csv";
import { verticalAxis } from "../results/axis";
import { eligible, frontier, type Report, type Sample } from "./evaluatePlan";
import {
  hasDemand,
  stages,
  type Plan,
  type Variant,
  type Stress,
} from "./plan";
export const fmt = (v: number | null | undefined, n = 2) =>
  v == null ? "—" : v.toFixed(n);
function delta(n: number) {
  return (n > 0 ? "+" : "") + n;
}
export function changes(v: Variant) {
  return [
    v.chord && "翼弦 " + delta(v.chord) + "%",
    v.twist && "ねじり " + delta(v.twist) + "°",
    v.ratio && "変速比 " + delta(v.ratio) + "%",
  ]
    .filter(Boolean)
    .join(" / ");
}
function stress(s: Stress) {
  return (
    [
      s.angle && delta(s.angle) + "°",
      s.drag && "Cd +" + s.drag + "%",
      s.loss && "供給 −" + s.loss + "%",
    ]
      .filter(Boolean)
      .join(" / ") || "標準"
  );
}
function condition(a: Sample) {
  if (!a.reading) return a.error ?? "未評価";
  const { issues, limited } = a.reading;
  return (
    [...issues, ...(limited ? ["制限 " + limited + " 断面"] : [])].join(
      " · ",
    ) || "—"
  );
}
const csvText = (s: string) =>
  '"' + s.replace(/^([\s]*[=+@-])/, "'$1").replaceAll('"', '""') + '"';
export function exportStudy(
  reports: Report[],
  p: Plan,
  name: (a: Report) => string,
) {
  const rows = stages(p);
  saveCsv(
    "Inaprop-study",
    [
      "case,chord_delta_pct,tip_delta_deg,ratio_delta_pct,stage,required,speed_m_s,altitude_m,minutes,drive,setting,demand_N,twist_error_deg,Cd_increase_pct,source_loss_pct,rpm,source_rpm,power_W,thrust_N,efficiency_pct,reserve_N,limited,status",
      ...reports.flatMap((r) => {
        const prefix = [
          csvText(name(r)),
          r.variant.chord,
          r.variant.twist,
          r.variant.ratio,
        ];
        if (r.blocked)
          return [[...prefix, ...Array(18), csvText(r.blocked)].join(",")];
        return r.samples.map((a) => {
          const s = rows[a.stage],
            v = a.reading;
          return [
            ...prefix,
            csvText(s.name),
            s.required,
            s.speed,
            s.altitude,
            s.min,
            p.drive?.kind ?? "rpm",
            s.setting,
            s.demand,
            a.stress.angle,
            a.stress.drag,
            a.stress.loss,
            v?.rpm,
            v?.sourceRpm,
            v?.power,
            v?.thrust,
            v?.eta,
            v?.reserve,
            v?.limited,
            csvText(condition(a)),
          ].join(",");
        });
      }),
    ].join("\r\n"),
  );
}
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
  const [graph, showGraph] = useState(false);
  const [onlyFront, filter] = useState(false);
  const axisValue = (r: Report) => (energy ? r.energy! : r.mean!);
  const front = frontier(reports, energy),
    metric = hasDemand(p) ? "最小推力余裕 N" : "最低効率 %";
  const points = reports.filter((r) => r.mean != null && r.worst != null);
  const ax = verticalAxis(points.map(axisValue)),
    ay = verticalAxis(points.map((r) => r.worst!));
  const x = (r: Report) => 100 - ax.y(axisValue(r)),
    y = (r: Report) => ay.y(r.worst!);
  return (
    <section className="studyGroup">
      <div className="studyTitle">
        <h2>候補一覧</h2>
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
      {graph && points.length > 1 ? (
        <div className="card pareto">
          <div className="studyTitle">
            <b>{metric}</b>
            <span>
              青はパレート候補　 · 　{energy ? "左上" : "右上"}ほど良好
            </span>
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
                title={
                  name(r) +
                  " · " +
                  fmt(axisValue(r)) +
                  (energy ? " Wh · " : "% · ") +
                  metric +
                  " " +
                  fmt(r.worst)
                }
                aria-label={"グラフで選択 " + name(r)}
                style={{ left: x(r) + "%", top: y(r) + "%" }}
                onClick={() => select(reports.indexOf(r))}
              />
            ))}
          </div>
          <div className="axis">
            {energy ? "軸仕事 Wh" : "総合推進効率 %"}　 ·
            　灰色は他案が優位、橙色は制約違反
          </div>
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
                                  : "比較対象")}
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
      <p>
        一方の指標を維持してもう一方を改善できる別案がないものを、パレート候補と呼びます。
        {!graph && " * は翼型データの範囲外を含みます。"}
      </p>
    </section>
  );
}
export function Breakdown({
  r,
  p,
  inspect,
}: {
  r: Report;
  p: Plan;
  inspect?: (stage: number) => void;
}) {
  const [all, expand] = useState(false);
  if (r.blocked) return <p role="alert">{r.blocked}</p>;
  const rows = stages(p);
  const metric = (s: Sample) =>
    hasDemand(p) ? s.reading?.reserve : s.reading?.eta;
  const worst =
    r.worst == null
      ? null
      : r.samples.find((s) => rows[s.stage].required && metric(s) === r.worst);
  const samples = rows.flatMap((_, i) => {
    const group = r.samples.filter((a) => a.stage === i);
    if (all || group.length === 1) return group;
    const min = group.reduce((a, b) =>
      (metric(b) ?? -Infinity) < (metric(a) ?? -Infinity) ? b : a,
    );
    return group.filter(
      (s, j) => !j || s === min || s.error || s.reading?.issues.length,
    );
  });
  return (
    <>
      {worst && (
        <p>
          <b>最も厳しい条件</b>　{rows[worst.stage].name} ·{" "}
          {rows[worst.stage].speed.toFixed(2)} m/s · {stress(worst.stress)}
        </p>
      )}
      {r.samples.length > rows.length && <Sensitivity r={r} p={p} />}
      {r.samples.length > rows.length && (
        <label className="check">
          <input
            type="checkbox"
            checked={all}
            onChange={(e) => expand(e.target.checked)}
          />
          全変動を表示（通常は標準・最悪・異常点）
        </label>
      )}
      <div className="studyScroll card">
        <table aria-label="区間別の結果">
          <thead>
            <tr>
              <th>区間</th>
              <th>変動</th>
              <th>rpm</th>
              {p.drive && "ratio" in p.drive && (
                <th>
                  {p.drive.kind === "human" ? "ケイデンス" : "モーター"} rpm
                </th>
              )}
              <th>軸動力 W</th>
              <th>推力 N</th>
              <th>余裕 N</th>
              <th>効率 %</th>
              <th>制約・制限</th>
              {inspect && <th />}
            </tr>
          </thead>
          <tbody>
            {samples.map((a, i) => {
              const v = a.reading,
                s = rows[a.stage];
              return (
                <tr key={i} data-warn={!!(a.error || v?.issues.length)}>
                  <td>
                    {s.name}
                    {!s.required && "（参考）"}
                  </td>
                  <td>{stress(a.stress)}</td>
                  <td>{fmt(v?.rpm, 1)}</td>
                  {p.drive && "ratio" in p.drive && (
                    <td>{fmt(v?.sourceRpm, 1)}</td>
                  )}
                  <td>{fmt(v?.power, 1)}</td>
                  <td>{fmt(v?.thrust)}</td>
                  <td>{fmt(v?.reserve)}</td>
                  <td>{fmt(v?.eta)}</td>
                  <td className="issue">{condition(a)}</td>
                  {inspect && (
                    <td>
                      {v && stress(a.stress) === "標準" && (
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => inspect(a.stage)}
                        >
                          単点解析
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p>
        推力余裕 ＝ 推力 − 必要推力。必須条件の制約違反 {r.failures} 点、未評価{" "}
        {r.unknown} 点。翼型制限は全区間で {r.limited} 点。
      </p>
    </>
  );
}

function Sensitivity({ r, p }: { r: Report; p: Plan }) {
  const rows = stages(p);
  const effects = r.samples.filter(
    (s) =>
      s.stage === 0 && Object.values(s.stress).filter(Boolean).length === 1,
  );
  return (
    <details className="sensitivity">
      <summary>変動要因ごとの感度</summary>
      <p>
        必須区間に各変動を単独で適用したときの、標準条件からの最小差です。マイナスは悪化を表します。
      </p>
      <div className="studyScroll card">
        <table>
          <thead>
            <tr>
              <th>単独の変動</th>
              <th>推力差 N</th>
              <th>効率差 pt</th>
              <th>未評価</th>
            </tr>
          </thead>
          <tbody>
            {effects.map((e) => {
              const deltaT: number[] = [],
                deltaEta: number[] = [];
              let missing = 0;
              rows.forEach((row, i) => {
                if (!row.required) return;
                const group = r.samples.filter((s) => s.stage === i);
                const base = group[0].reading;
                const test = group.find((s) => s.stress === e.stress)?.reading;
                if (!base || !test || base.eta == null || test.eta == null) {
                  missing++;
                  return;
                }
                deltaT.push(test.thrust - base.thrust);
                deltaEta.push(test.eta - base.eta);
              });
              return (
                <tr key={stress(e.stress)}>
                  <td>{stress(e.stress)}</td>
                  <td>{missing ? "—" : fmt(Math.min(...deltaT))}</td>
                  <td>{missing ? "—" : fmt(Math.min(...deltaEta))}</td>
                  <td>{missing}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}
