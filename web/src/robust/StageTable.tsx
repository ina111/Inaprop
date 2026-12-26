import { Plus, Trash2 } from "lucide-react";
import { Button } from "../components/ui/button";
import type { Plan, Stage } from "./plan";
export function StageTable({
  p,
  change,
}: {
  p: Plan;
  change: (patch: Partial<Plan>) => void;
}) {
  const unit = !p.drive
    ? "rpm"
    : p.drive.kind === "power"
      ? "W"
      : p.drive.kind === "torque"
        ? "N·m"
        : "%";
  const fields = [
    ["speed", "対気速度", "m/s"],
    ["altitude", "高度", "m"],
    [
      "setting",
      unit === "%"
        ? "特性倍率"
        : unit === "rpm"
          ? "回転数"
          : unit === "W"
            ? "軸動力"
            : "トルク",
      unit,
    ],
    ["demand", "必要推力", "N"],
    ["min", "時間", "min"],
  ] as const;
  function update(i: number, patch: Partial<Stage>) {
    change({
      stages: p.stages.map((s, j) => (j === i ? { ...s, ...patch } : s)),
    });
  }
  return (
    <section className="studyGroup">
      <div className="studyTitle">
        <h2>飛行条件</h2>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            change({
              stages: [
                ...p.stages,
                { ...p.stages.at(-1)!, name: "区間 " + (p.stages.length + 1) },
              ],
            })
          }
        >
          <Plus />
          区間を追加
        </Button>
      </div>
      <div className="studyScroll card">
        <table aria-label="飛行条件">
          <thead>
            <tr>
              <th>必須</th>
              <th>区間名</th>
              {fields.map(([k, label, u]) => (
                <th key={k}>
                  {label} <small>{u}</small>
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {p.stages.map((s, i) => (
              <tr key={i}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={"必須 " + (i + 1)}
                    checked={s.required}
                    onChange={(e) => update(i, { required: e.target.checked })}
                  />
                </td>
                <td>
                  <input
                    aria-label={"区間名 " + (i + 1)}
                    value={s.name}
                    onChange={(e) => update(i, { name: e.target.value })}
                  />
                </td>
                {fields.map(([key, label]) => (
                  <td key={key}>
                    <input
                      type="number"
                      step="any"
                      aria-label={label + " " + (i + 1)}
                      placeholder={
                        key === "altitude"
                          ? "基準"
                          : key === "demand"
                            ? "未指定"
                            : ""
                      }
                      value={
                        s[key] == null || !Number.isFinite(s[key]) ? "" : s[key]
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
                  </td>
                ))}
                <td>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={p.stages.length < 2}
                    aria-label={"区間を削除 " + (i + 1)}
                    onClick={() =>
                      change({ stages: p.stages.filter((_, j) => j !== i) })
                    }
                  >
                    <Trash2 />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        高度は空欄なら基準案の空気物性、指定時は標準大気。必須区間で制約と最悪値を判定します。
        {unit === "%" && "特性倍率は駆動側の出力またはトルクに適用します。"}
      </p>
    </section>
  );
}
