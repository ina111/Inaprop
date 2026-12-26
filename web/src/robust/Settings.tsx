import { DriveFields } from "../design/DriveFields";
import { NumberField } from "../components/ui/NumberField";
import type { CalculatedCase } from "../model";
import type { Plan } from "./plan";
import { stages, stresses, variants } from "./plan";
import { Button } from "../components/ui/button";
import { FolderOpen } from "lucide-react";
type Props = {
  p: Plan;
  base: CalculatedCase;
  cases: CalculatedCase[];
  others: number[];
  toggle: (id: number) => void;
  select: (c: CalculatedCase) => void;
  change: (patch: Partial<Plan>) => void;
  back: () => void;
  error?: string;
  start: () => void;
  running: boolean;
  stop: () => void;
};
export function Settings({
  p,
  base,
  cases,
  others,
  toggle,
  select,
  change,
  back,
  error,
  start,
  running,
  stop,
}: Props) {
  const d = base.design;
  function field(
    k: "drag" | "angle" | "loss" | "chord" | "twist" | "ratio",
    label: string,
    unit = "%",
  ) {
    return (
      <NumberField
        label={label}
        unit={unit}
        value={p[k]}
        change={(x) => change({ [k]: x })}
      />
    );
  }
  function limit(k: "maxPower" | "maxRpm", label: string, unit: string) {
    return (
      <label>
        {label}
        <span className="field">
          <input
            type="number"
            step="any"
            aria-label={label}
            placeholder="指定なし"
            value={p[k] ?? ""}
            onChange={(e) =>
              change({ [k]: e.target.value ? e.target.valueAsNumber : null })
            }
          />
          <small>{unit}</small>
        </span>
      </label>
    );
  }
  function check(k: "strict" | "midpoints", label: string) {
    return (
      <label className="check">
        <input
          type="checkbox"
          checked={p[k]}
          onChange={(e) => change({ [k]: e.target.checked })}
        />
        {label}
      </label>
    );
  }
  const count = variants(p).length;
  return (
    <aside className="studyPanel">
      <h2>
        <FolderOpen />
        基準案
      </h2>
      <select
        aria-label="基準案"
        value={base.id}
        onChange={(e) => select(cases.find((c) => c.id === +e.target.value)!)}
      >
        {cases.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      {cases.length > 1 && (
        <details>
          <summary>同じ条件で比較する案（{others.length}）</summary>
          {cases
            .filter((c) => c.id !== base.id)
            .map((c) => (
              <label className="check" key={c.id}>
                <input
                  type="checkbox"
                  checked={others.includes(c.id)}
                  onChange={() => toggle(c.id)}
                />
                {c.name}
              </label>
            ))}
        </details>
      )}
      <DriveFields
        d={{ ...d, drive: p.drive }}
        reference={d}
        perStage
        set={(drive) => {
          const changed = drive?.kind !== p.drive?.kind;
          const setting = !drive ? d.rpm : "value" in drive ? drive.value : 100;
          change({
            drive,
            ...(changed
              ? {
                  stages: p.stages.map((s) => ({
                    ...s,
                    prior:
                      Number.isFinite(s.setting) && s.setting > 0
                        ? { ...s.prior, [p.drive?.kind ?? "rpm"]: s.setting }
                        : s.prior,
                    setting: s.prior?.[drive?.kind ?? "rpm"] ?? setting,
                  })),
                }
              : {}),
          });
        }}
      />
      <h2>運転の制約</h2>
      <div className="inputs">
        {limit("maxPower", "軸動力上限", "W")}
        {limit("maxRpm", "回転数上限", "rpm")}
      </div>
      {check("strict", "翼型データの範囲外を除外")}
      <details open>
        <summary>ばらつきの評価</summary>
        <div className="inputs">
          {field("angle", "翼端ねじり ±", "°")}
          {field("drag", "抗力係数 +")}
          {p.drive && field("loss", "駆動出力の低下")}
        </div>
        {check("midpoints", "隣接区間の中間点も検証")}
        <p>
          基準を含む {stresses(p).length}{" "}
          通りを各点で評価。中間点は時間集計から除き、両側が必須なら判定に含めます。
        </p>
      </details>
      <details open>
        <summary>探索する形状と駆動系</summary>
        <div className="inputs">
          {field("chord", "翼弦長 ±")}
          {field("twist", "翼端ねじり ±", "°")}
          {p.drive && "ratio" in p.drive && field("ratio", "変速比 ±")}
        </div>
        <p>
          翼弦は全体を拡大・縮小し、ねじりの変更量はハブ端でゼロ、翼端まで線形に変化します。0
          で固定。
        </p>
      </details>
      <div className="action">
        {error ? (
          <div role="alert">{error}</div>
        ) : (
          <small>
            {count} 案 × {stages(p).length * stresses(p).length} 条件
          </small>
        )}
        <Button
          disabled={!!error}
          size="sm"
          className="panelSearch"
          onClick={
            running
              ? stop
              : () => {
                  start();
                  back();
                }
          }
        >
          {running ? "探索を停止" : "候補を探索"}
        </Button>
        <Button className="backResults" onClick={back}>
          結果に戻る
        </Button>
      </div>
    </aside>
  );
}
