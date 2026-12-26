import { Plus, Trash2, ChevronDown } from "lucide-react";
import { useState } from "react";
import { Button } from "../components/ui/button";
import type { Plan, Stage } from "./plan";
import type { Report } from "./evaluatePlan";
import { fmt } from "./format";

export function StageTable({
  p,
  change,
  base,
}: {
  p: Plan;
  change: (patch: Partial<Plan>) => void;
  base?: Report;
}) {
  const [expanded, more] = useState(() =>
    p.stages.some((s) => s.altitude != null || s.min !== 1 || !s.required),
  );
  const unit = !p.drive
    ? "rpm"
    : p.drive.kind === "power"
      ? "W"
      : p.drive.kind === "torque"
        ? "N·m"
        : "%";
  const label =
    unit === "%"
      ? p.mission
        ? "供給上限"
        : "特性倍率"
      : unit === "rpm"
        ? "回転数"
        : unit === "W"
          ? p.mission
            ? "軸動力上限"
            : "軸動力"
          : p.mission
            ? "トルク上限"
            : "トルク";
  const fields = [
    ["speed", "対気速度", "m/s"],
    ["setting", label, unit],
    ["demand", "必要推力", "N"],
    ["altitude", "高度", "m"],
    ["min", "時間", "min"],
  ] as const;
  const visible = fields.slice(0, expanded ? 5 : 3);
  function update(i: number, patch: Partial<Stage>) {
    change({
      stages: p.stages.map((s, j) => (j === i ? { ...s, ...patch } : s)),
    });
  }
  const append = () =>
    change({
      stages: [
        ...p.stages,
        { ...p.stages.at(-1)!, name: "区間 " + (p.stages.length + 1) },
      ],
    });
  return (
    <section className="studyGroup flightPlan">
      <div className="studyTitle">
        <h2>飛行条件</h2>
        <button
          type="button"
          className="planMore"
          aria-expanded={expanded}
          onClick={() => more(!expanded)}
        >
          高度・時間・必須区分
          <ChevronDown size={15} />
        </button>
      </div>
      <p>
        {p.mission ? (
          "必要推力と時間を入力すると、必要な回転数と軸動力を求めます。"
        ) : (
          <>
            区間ごとに速度と{label}を指定してください。
            {unit === "%"
              ? "特性倍率は駆動側の出力またはトルクに適用します。"
              : ""}
            必要推力が分かる場合は、機体がその速度で飛ぶための推力を入力します。
          </>
        )}
        {p.mission &&
          unit === "%" &&
          "供給上限は駆動特性表の値に対する割合です。"}
      </p>
      <div className="card stageEditor">
        <table aria-label="飛行条件">
          <thead>
            <tr>
              <th>区間名</th>
              {visible.map(([key, title, u]) => (
                <th key={key}>
                  {title} <small>{u}</small>
                </th>
              ))}
              {expanded && <th>必須</th>}
              <th className="computed">
                {p.mission ? "必要軸動力 W" : "基準案の推力 N"}
              </th>
              <th className="computed">
                効率 <small>%</small>
              </th>
              <th />
            </tr>
          </thead>
          <tbody>
            {p.stages.map((s, i) => {
              const a = base?.samples.find((v) => v.stage === i),
                v = a?.reading;
              return (
                <tr key={i}>
                  <td className="stageName">
                    <input
                      aria-label={"区間名 " + (i + 1)}
                      value={s.name}
                      onChange={(e) => update(i, { name: e.target.value })}
                    />
                    {!expanded && !s.required && <small>参考</small>}
                  </td>
                  {visible.map(([key, title, u]) => (
                    <td key={key}>
                      <label>
                        <span>
                          {title} {u}
                        </span>
                        <input
                          type="number"
                          step="any"
                          aria-label={title + " " + (i + 1)}
                          placeholder={
                            key === "altitude"
                              ? "基準"
                              : key === "demand"
                                ? p.mission
                                  ? "必須"
                                  : "任意"
                                : ""
                          }
                          value={
                            s[key] == null || !Number.isFinite(s[key])
                              ? ""
                              : s[key]
                          }
                          onChange={(e) =>
                            update(i, {
                              [key]:
                                !e.target.value &&
                                (key === "demand" || key === "altitude")
                                  ? null
                                  : e.target.valueAsNumber,
                            })
                          }
                        />
                      </label>
                    </td>
                  ))}
                  {expanded && (
                    <td>
                      <label>
                        <span>必須</span>
                        <input
                          type="checkbox"
                          aria-label={"必須 " + (i + 1)}
                          checked={s.required}
                          onChange={(e) =>
                            update(i, { required: e.target.checked })
                          }
                        />
                      </label>
                    </td>
                  )}
                  <td className="computed">
                    <span>{p.mission ? "必要軸動力 W" : "基準案の推力 N"}</span>
                    {a?.error
                      ? "未評価"
                      : fmt(p.mission ? v?.power : v?.thrust)}
                    {v?.margin != null && (
                      <small data-short={v.margin < 0}>
                        {v.margin < 0 ? "不足 " : "余裕 "}
                        {fmt(Math.abs(v.margin), 1)} W
                      </small>
                    )}
                    {v?.reserve != null && (
                      <small data-short={v.reserve < 0}>
                        {v.reserve < 0 ? "不足 " : "余裕 "}
                        {fmt(Math.abs(v.reserve))} N
                      </small>
                    )}
                  </td>
                  <td className="computed">
                    <span>効率 %</span>
                    {fmt(v?.eta)}
                  </td>
                  <td className="deleteStage">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      disabled={p.stages.length === 1}
                      aria-label={"区間を削除 " + (i + 1)}
                      onClick={() =>
                        change({ stages: p.stages.filter((_, j) => i !== j) })
                      }
                    >
                      <Trash2 />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="stageFooter">
        <Button size="sm" variant="ghost" onClick={append}>
          <Plus />
          区間を追加
        </Button>
        <small>
          {p.stages.length} 区間 · 合計{" "}
          {+p.stages.reduce((n, s) => n + (s.min || 0), 0).toFixed(2)} 分
        </small>
      </div>
      {expanded && (
        <p>
          高度は空欄で基準案と同じ空気物性、指定すると標準大気を使います。必須を外すと効率と軸仕事の集計だけに使います。
        </p>
      )}
    </section>
  );
}
