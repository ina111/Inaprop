import { useState } from "react";
import { Button } from "../components/ui/button";
import type { Report, Sample } from "./evaluatePlan";
import { hasDemand, stages, type Plan } from "./plan";
import { fmt, stress, condition } from "./format";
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
    p.mission
      ? s.reading?.margin
      : hasDemand(p)
        ? s.reading?.reserve
        : s.reading?.eta;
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
              {p.mission && p.drive?.kind === "human" && <th>ペダル W</th>}
              {p.mission && <th>供給上限 W</th>}
              <th>軸動力 W</th>
              <th>推力 N</th>
              <th>{p.mission ? "余裕 W" : "余裕 N"}</th>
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
                  {p.mission && p.drive?.kind === "human" && (
                    <td>
                      {v ? fmt((100 * v.power) / p.drive.efficiency, 1) : "—"}
                    </td>
                  )}
                  {p.mission && <td>{fmt(v?.availablePower, 1)}</td>}
                  <td>{fmt(v?.power, 1)}</td>
                  <td>{fmt(v?.thrust)}</td>
                  <td>{fmt(p.mission ? v?.margin : v?.reserve)}</td>
                  <td>{fmt(v?.eta)}</td>
                  <td className="issue">{condition(a)}</td>
                  {inspect && (
                    <td>
                      {v &&
                        !a.stress.angle &&
                        !a.stress.drag &&
                        !a.stress.loss && (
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
        {p.mission
          ? "軸動力余裕 ＝ 供給上限 − 必要軸動力。"
          : "推力余裕 ＝ 推力 − 必要推力。"}
        必須条件の制約違反 {r.failures} 点、未評価 {r.unknown}{" "}
        点。翼型制限は全区間で {r.limited} 点。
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
              <th>{p.mission ? "余裕差 W" : "推力差 N"}</th>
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
                deltaT.push(
                  p.mission
                    ? test.margin! - base.margin!
                    : test.thrust - base.thrust,
                );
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
