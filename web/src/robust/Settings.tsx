import { type Goal } from "./rank";
import { GoalField } from "./Choice";
import { drives, DriveFields } from "../design/DriveFields";
import { NumberField } from "../components/ui/NumberField";
import type { CalculatedCase } from "../model";
import type { Plan } from "./plan";
import { SearchGrid } from "./SearchGrid";
import { resolutions, stages, stresses, variants } from "./plan";
import { Button } from "../components/ui/button";
import { FolderOpen } from "lucide-react";
type Props = {
  p: Plan;
  goal: Goal;
  onGoal: (g: Goal) => void;
  results: boolean;
  exploring: boolean;
  edit: () => void;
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
  goal,
  onGoal,
  results,
  exploring,
  edit,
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
  const m = p.mission;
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
  if (results)
    return (
      <aside className="studyPanel">
        <div className="goalField">
          <GoalField p={p} goal={goal} onGoal={onGoal} />
          <p>優先する性能を変えると、条件を満たす案から自動で選び直します。</p>
        </div>
        <h2>比較条件</h2>
        <dl className="planSummary">
          <dt>基準案</dt>
          <dd>{base.name}</dd>
          <dt>駆動条件</dt>
          <dd>
            {m && p.drive?.kind === "power"
              ? "軸動力上限"
              : m && p.drive?.kind === "torque"
                ? "トルク上限"
                : drives[p.drive?.kind ?? "rpm"]}
          </dd>
          <dt>飛行区間</dt>
          <dd>{p.stages.length} 区間</dd>
          <dt>必要推力</dt>
          <dd>
            {p.stages.some((s) => s.demand != null)
              ? p.stages.filter((s) => s.demand != null).length + " 区間で指定"
              : "未指定"}
          </dd>
          {exploring && (
            <>
              <dt>探索の細かさ</dt>
              <dd>各軸 {p.levels ?? 3} 点</dd>
              {m ? (
                <>
                  <dt>半径</dt>
                  <dd>±{m.radius}%</dd>
                  <dt>設計回転数</dt>
                  <dd>±{m.rpm}%</dd>
                  {m.diameterLimit != null && (
                    <>
                      <dt>直径上限</dt>
                      <dd>{m.diameterLimit} m</dd>
                    </>
                  )}
                </>
              ) : (
                <>
                  <dt>翼弦長</dt>
                  <dd>±{p.chord}%</dd>
                  <dt>翼端ねじり</dt>
                  <dd>±{p.twist}°</dd>
                </>
              )}
              {p.drive && "ratio" in p.drive && (
                <>
                  <dt>変速比</dt>
                  <dd>±{p.ratio}%</dd>
                </>
              )}
            </>
          )}
          {p.maxPower != null && (
            <>
              <dt>軸動力上限</dt>
              <dd>{p.maxPower} W</dd>
            </>
          )}
          {p.maxRpm != null && (
            <>
              <dt>回転数上限</dt>
              <dd>{p.maxRpm} rpm</dd>
            </>
          )}
          {p.strict && (
            <>
              <dt>翼型範囲外</dt>
              <dd>除外</dd>
            </>
          )}
          <dt>評価点数</dt>
          <dd>各案 {stages(p).length * stresses(p).length} 点</dd>
        </dl>
        <Button variant="outline" onClick={edit}>
          条件を編集
        </Button>
        <div className="action">
          <Button className="backResults" onClick={back}>
            結果に戻る
          </Button>
        </div>
      </aside>
    );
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
      <div className="goalField">
        <GoalField p={p} goal={goal} onGoal={onGoal} />
        <p>
          {m
            ? "必要推力を出せる回転数で、供給上限と必要軸動力の差を比べます。"
            : "制約を満たす案の中から選びます。"}
          {!m &&
            (p.stages.some((s) => s.required && s.demand == null)
              ? "必須区間の必要推力をすべて入力すると、推力余裕や軸仕事でも選べます。"
              : "優先する性能は探索後も切り替えられます。")}
        </p>
      </div>
      <DriveFields
        d={{ ...d, drive: p.drive }}
        reference={d}
        capacity={!!m}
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
      <section className="shapeRange">
        <h2>候補の作り方</h2>
        <p>基準案からの変更幅を指定します。0 で固定します。</p>
        <div className="inputs">
          {m ? (
            <>
              <NumberField
                label="半径 ±"
                unit="%"
                value={m.radius}
                change={(radius) => change({ mission: { ...m, radius } })}
              />
              <NumberField
                label="設計回転数 ±"
                unit="%"
                value={m.rpm}
                change={(rpm) => change({ mission: { ...m, rpm } })}
              />
            </>
          ) : (
            <>
              {field("chord", "翼弦長 ±")}
              {field("twist", "翼端ねじり ±", "°")}
            </>
          )}
          {p.drive && "ratio" in p.drive && field("ratio", "変速比 ±")}
        </div>
        {m && (
          <label>
            搭載直径の上限
            <span className="field">
              <input
                type="number"
                step="any"
                aria-label="搭載直径の上限"
                placeholder="指定なし"
                value={m.diameterLimit ?? ""}
                onChange={(e) =>
                  change({
                    mission: {
                      ...m,
                      diameterLimit: e.target.value
                        ? e.target.valueAsNumber
                        : null,
                    },
                  })
                }
              />
              <small>m</small>
            </span>
          </label>
        )}
        <label>
          探索の細かさ
          <select
            aria-label="探索の細かさ"
            value={p.levels ?? 3}
            onChange={(e) =>
              change({ levels: Number(e.target.value) as Plan["levels"] })
            }
          >
            {resolutions.map((levels) => (
              <option key={levels} value={levels}>
                各軸 {levels} 点　·　{variants({ ...p, levels }).length} 案
              </option>
            ))}
          </select>
        </label>
        {!error && count > 1 && <SearchGrid plan={p} />}
        <p>
          {m
            ? "設計速度と設計軸動力を保ち、各案の翼弦と取付角を再計算します。飛行中は形状を固定します。"
            : "翼弦は全断面で同じ割合、ねじりはハブ端で 0° から翼端まで直線的に変えます。"}
        </p>
      </section>
      <details>
        <summary>
          動力・回転数の上限
          {p.maxPower || p.maxRpm || p.strict ? "（設定中）" : ""}
        </summary>
        <div className="inputs">
          {limit("maxPower", "軸動力上限", "W")}
          {limit("maxRpm", "回転数上限", "rpm")}
        </div>
        {check("strict", "翼型データの範囲外を除外")}
      </details>
      <details>
        <summary>
          製作誤差・性能低下
          {stresses(p).length > 1 || p.midpoints ? "（設定中）" : ""}
        </summary>
        <p>各案に誤差を加え、厳しい条件での性能も確認します。</p>
        <div className="inputs">
          {field("angle", "翼端ねじり誤差 ±", "°")}
          {field("drag", "抗力係数 +")}
          {p.drive && field("loss", "駆動出力の低下")}
        </div>
        {check("midpoints", "隣接区間の中間点も検証")}
        <p>
          標準を含めて各区間 {stresses(p).length}{" "}
          通り。中間点は両側が必須の場合に判定に含めます。
        </p>
      </details>

      <div className="action">
        {error ? (
          <div role="alert">{error}</div>
        ) : (
          <small>
            基準案を含む {count + others.length} 案 ×{" "}
            {stages(p).length * stresses(p).length} 条件
          </small>
        )}
        <Button
          disabled={!!error || count === 1}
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
