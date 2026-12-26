import { eligible, type Report } from "./evaluatePlan";
import { hasDemand, type Plan } from "./plan";
import { fmt } from "./Report";
export type Goal = "efficiency" | "floor" | "work";
export function GoalField({
  goal,
  p,
  onGoal,
}: {
  goal: Goal;
  p: Plan;
  onGoal: (g: Goal) => void;
}) {
  const demand = hasDemand(p);
  return (
    <label>
      優先する性能
      <select
        aria-label="比較軸"
        value={goal}
        onChange={(e) => onGoal(e.target.value as Goal)}
      >
        <option value="efficiency">全区間の総合効率を高く</option>
        <option value="floor">
          {demand ? "最小の推力余裕を大きく" : "最も低い効率を高く"}
        </option>
        <option value="work" disabled={!demand}>
          必要な軸仕事を少なく
        </option>
      </select>
    </label>
  );
}
export function rank(reports: Report[], goal: Goal) {
  const score = (r: Report) =>
    Number(
      (goal === "work"
        ? -r.energy!
        : goal === "floor"
          ? r.worst!
          : r.mean!
      ).toPrecision(6),
    );
  return reports
    .filter(eligible)
    .sort(
      (a, b) =>
        score(b) - score(a) ||
        (goal === "floor" ? b.mean! - a.mean! : b.worst! - a.worst!),
    );
}
export function Metrics({
  r,
  refCase,
  p,
}: {
  r: Report;
  refCase?: Report;
  p: Plan;
}) {
  const demand = hasDemand(p);
  const stats: [
    string,
    number | null,
    string,
    number | null | undefined,
    string,
  ][] = [
    ["総合推進効率", r.mean, "% ", refCase?.mean, "pt"],
    [
      demand ? "最小推力余裕" : "最低推進効率",
      r.worst,
      demand ? "N" : "%",
      refCase?.worst,
      demand ? "N" : "pt",
    ],
    ["軸仕事", r.energy, "Wh", refCase?.energy, "Wh"],
    [
      r.unknown ? "未評価の条件" : "制約違反",
      r.unknown || r.failures,
      "点",
      null,
      "",
    ],
  ];
  return (
    <div className="card metrics">
      {stats.map(([label, value, unit, reference, du], i) => {
        const delta =
          reference != null && value != null ? value - reference : null;
        return (
          <div key={label} className="metric">
            <h3>{label}</h3>
            <div className="reading">
              <strong>{i === 3 ? value : fmt(value)}</strong>{" "}
              <small>{unit}</small>
            </div>
            {refCase && (
              <div className="subMetric">
                {i === 3
                  ? r.unknown
                    ? "判定を保留"
                    : r.failures
                      ? "条件を確認"
                      : "指定した制約内"
                  : delta == null
                    ? "差を計算できません"
                    : "基準との差 " +
                      (delta >= 0.005 ? "+" : "") +
                      fmt(Math.abs(delta) < 0.005 ? 0 : delta) +
                      " " +
                      du}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
