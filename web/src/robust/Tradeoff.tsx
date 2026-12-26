import { eligible, type Report } from "./evaluatePlan";
import { fmt, stress } from "./format";
import { stages, type Plan } from "./plan";
import { rank } from "./rank";

type Props = {
  reports: Report[];
  selected: Report;
  p: Plan;
  name: (r: Report) => string;
  select: (index: number) => void;
};

export function Tradeoff({ reports, selected, p, name, select }: Props) {
  const valid = rank(reports, "work");
  if (!valid.length) return null;
  const low = valid[0];
  const safe = rank(valid, "floor", true)[0];
  const small = valid.reduce((a, b) => (a.radius! <= b.radius! ? a : b));
  const rows = stages(p);
  const examples = [...new Set([low, safe, small, selected])].filter(eligible);
  const label = (r: Report) =>
    [r === low && "最小仕事", r === safe && "最大余裕", r === small && "最小径"]
      .filter(Boolean)
      .join("・") || "選択中";
  const delta = (n: number) => (n > 0 ? "+" : "") + fmt(n, 3);
  return (
    <section className="trade">
      <h2>飛行要求を満たす案の比較</h2>
      <p>
        {safe === low
          ? "軸仕事が最小の案で、出力余裕も最大です。"
          : "最小仕事の案から最大余裕の案に変えると、軸仕事が " +
            fmt(safe.energy! - low.energy!, 3) +
            " Wh 増え、最も厳しい条件での余裕が " +
            fmt(safe.worst! - low.worst!) +
            " W 増えます。"}
        {small.radius! < low.radius! &&
          " 直径を " +
            fmt(2 * (low.radius! - small.radius!), 3) +
            " m 小さくした最小径の案では、軸仕事が " +
            fmt(small.energy! - low.energy!, 3) +
            " Wh 増えます。"}
      </p>
      <div className="card studyScroll">
        <table aria-label="設計のトレードオフ">
          <thead>
            <tr>
              <th>選択</th>
              <th>直径 m</th>
              <th>設計 rpm</th>
              <th>軸仕事 Wh</th>
              <th>差 Wh</th>
              <th>最小余裕 W</th>
              <th>余裕を決める条件</th>
            </tr>
          </thead>
          <tbody>
            {examples.map((r) => {
              const limit = r.samples.find(
                (s) => rows[s.stage].required && s.reading?.margin === r.worst,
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
                  <td>{fmt(2 * r.radius!, 3)}</td>
                  <td>{fmt(r.designRpm, 1)}</td>
                  <td>{fmt(r.energy, 3)}</td>
                  <td>{delta(r.energy! - low.energy!)}</td>
                  <td>{fmt(r.worst)}</td>
                  <td>
                    {rows[limit.stage].name} · {stress(limit.stress)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p>
        差は最小仕事の案が基準です。最小径は同じ直径の中で軸仕事が最小の案です。微小な差は翼型データや製作精度の影響も考慮してください。
      </p>
    </section>
  );
}
