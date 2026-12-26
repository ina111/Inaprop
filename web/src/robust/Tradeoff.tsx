import { eligible, type Report } from "./evaluatePlan";
import { fmt, stress } from "./format";
import { axes, axisNames, stages, type Plan } from "./plan";
import { rank } from "./rank";

type Props = {
  reports: Report[];
  selected: Report;
  p: Plan;
  name: (r: Report) => string;
  select: (index: number) => void;
  showTable: boolean;
};

export function Tradeoff({
  reports,
  selected,
  p,
  name,
  select,
  showTable,
}: Props) {
  const valid = rank(reports, "work");
  if (!valid.length) return null;
  const low = valid[0];
  const safe = rank(valid, "floor")[0];
  const small = valid.reduce((a, b) => (a.radius! <= b.radius! ? a : b));
  const variedRadius = valid.some((r) => r.radius !== small.radius);
  const columns: [string, (r: Report) => number | undefined, number][] = [
    ["設計速度 m/s", (r) => r.designSpeed, 3],
    ["設計軸動力 W", (r) => r.designPower, 1],
    ["直径 m", (r) => 2 * r.radius!, 3],
    ["設計 rpm", (r) => r.designRpm, 1],
    [
      "変速比",
      (r) =>
        "ratio" in p.drive
          ? p.drive.ratio * (1 + r.variant.ratio / 100)
          : undefined,
      4,
    ],
  ];
  const varying = columns.filter(([, get]) =>
    valid.some((r) => get(r) !== get(low)),
  );
  const edges = axes
    .filter((k) => p[k] > 0 && Math.abs(selected.variant[k]) === p[k])
    .map((k) => axisNames[k] + (selected.variant[k] > 0 ? "上限" : "下限"));
  const rows = stages(p);
  const examples = [...new Set([low, safe, small, selected])].filter(eligible);
  const label = (r: Report) =>
    [
      r === low && "最小仕事",
      r === safe && "最大余裕",
      variedRadius && r === small && "最小径",
    ]
      .filter(Boolean)
      .join("・") || "選択中";
  const delta = (n: number) => (n > 0 ? "+" : "") + fmt(n, 3);
  return (
    <section className="trade">
      <p>
        {safe === low
          ? "軸仕事が最小の案で、出力余裕も最大です。"
          : "出力余裕を優先すると、軸仕事は " +
            fmt(safe.energy! - low.energy!, 3) +
            " Wh 増え、最小余裕は " +
            fmt(safe.worst! - low.worst!) +
            " W 増えます。"}
        {showTable &&
          small.radius! < low.radius! &&
          " 直径を " +
            fmt(2 * (low.radius! - small.radius!), 3) +
            " m 小さくした最小径の案では、軸仕事が " +
            fmt(small.energy! - low.energy!, 3) +
            " Wh 増えます。"}
      </p>
      {eligible(selected) && edges.length > 0 && (
        <p className="rangeNote">
          選択案は探索範囲の{edges.join("・")}
          にあります。搭載条件が許せば範囲を広げて再探索してください。
        </p>
      )}
      {showTable && (
        <>
          <div className="card studyScroll tradeTable">
            <table aria-label="設計のトレードオフ">
              <thead>
                <tr>
                  <th>選択</th>
                  {varying.map(([title]) => (
                    <th key={title}>{title}</th>
                  ))}
                  <th>軸仕事 Wh</th>
                  <th>差 Wh</th>
                  <th>最小余裕 W</th>
                  <th>余裕を決める条件</th>
                </tr>
              </thead>
              <tbody>
                {examples.map((r) => {
                  const limit = r.samples.find(
                    (s) =>
                      rows[s.stage].required && s.reading?.margin === r.worst,
                  )!;
                  return (
                    <tr key={reports.indexOf(r)} data-active={r === selected}>
                      <td>
                        <button
                          aria-pressed={r === selected}
                          onClick={() => select(reports.indexOf(r))}
                        >
                          {name(r)} · {label(r)}
                        </button>
                      </td>
                      {varying.map(([title, get, places]) => (
                        <td key={title} data-label={title}>
                          {fmt(get(r), places)}
                        </td>
                      ))}
                      <td data-label="軸仕事 Wh">{fmt(r.energy, 3)}</td>
                      <td data-label="差 Wh">
                        {delta(r.energy! - low.energy!)}
                      </td>
                      <td data-label="最小余裕 W">{fmt(r.worst)}</td>
                      <td data-label="余裕を決める条件">
                        {rows[limit.stage].name} · {stress(limit.stress)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p>
            差は最小仕事の案が基準です。
            {variedRadius && "最小径は同じ直径の中で軸仕事が最小の案です。"}
            微小な差は翼型データや製作精度の影響も考慮してください。
          </p>
        </>
      )}
    </section>
  );
}
