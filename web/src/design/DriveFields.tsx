import { useRef } from "react";
import { NumberField } from "../components/ui/NumberField";
import { Button } from "../components/ui/button";
import { humanDrive, type Drive, type Design } from "../model";
export const drives = {
  rpm: "回転数一定",
  power: "軸動力一定",
  torque: "軸トルク一定",
  human: "人力特性",
  motor: "モーター特性",
};
export function DriveFields({
  d,
  reference,
  perStage = false,
  capacity = false,
  set,
}: {
  d: Design;
  reference: Design;
  perStage?: boolean;
  capacity?: boolean;
  set: (drive?: Drive) => void;
}) {
  const a = d.drive;
  const cache = useRef(new Map<string, Drive>());
  function select(k: string) {
    if (a) cache.current.set(a.kind, a);
    const saved = cache.current.get(k);
    if (saved) return set(saved);
    const d = reference;
    const torque = (d.power * 30) / Math.PI / d.rpm;
    if (k === "rpm") return set();
    if (k === "torque" || k === "power")
      return set({
        kind: k,
        value: k === "power" ? d.power : +torque.toPrecision(5),
      });
    if (k === "human") return set(humanDrive());
    const n = Math.max(1, Math.round(d.rpm * 3));
    const ratio = +(d.rpm / n).toPrecision(6);
    const y = (torque * ratio) / 0.95;
    set({
      kind: "motor",
      ratio,
      efficiency: 95,
      curve: [0.6, 1, 1.4].map((x, i) => [
        +(x * n).toPrecision(6),
        +(y * [1.5, 1, 0.5][i]).toPrecision(5),
      ]),
    });
  }
  const human = a?.kind === "human";
  return (
    <section className="driveFields">
      <label>
        {capacity ? "供給できる動力の上限" : "駆動条件"}
        <select
          aria-label="駆動条件"
          value={a?.kind ?? "rpm"}
          onChange={(e) => select(e.target.value)}
        >
          {Object.entries(drives)
            .filter(([k]) => !capacity || k !== "rpm")
            .map(([k, v]) => (
              <option key={k} value={k}>
                {capacity && k === "power"
                  ? "軸動力上限"
                  : capacity && k === "torque"
                    ? "軸トルク上限"
                    : v}
              </option>
            ))}
        </select>
      </label>
      {a && (
        <>
          {"value" in a ? (
            perStage ? null : (
              <NumberField
                label={a.kind === "power" ? "供給軸動力" : "供給軸トルク"}
                unit={a.kind === "power" ? "W" : "N·m"}
                value={a.value}
                change={(value) => set({ ...a, value })}
              />
            )
          ) : (
            <>
              <div className="inputs">
                <NumberField
                  label="変速比"
                  value={a.ratio}
                  precision={6}
                  change={(ratio) => set({ ...a, ratio })}
                />
                <NumberField
                  label="伝達効率"
                  unit="%"
                  value={a.efficiency}
                  change={(efficiency) => set({ ...a, efficiency })}
                />
              </div>
              <CurveEditor
                compact={perStage}
                title={
                  (human ? "ペダル出力" : "トルク特性") +
                  "　" +
                  a.curve.length +
                  " 点"
                }
              >
                <p>
                  変速比 ＝ プロペラ回転数 ÷{" "}
                  {human ? "ケイデンス" : "モーター回転数"}。
                  {human
                    ? "初期値は約223 W（90 rpm）の例です。巡航には目標時間にわたって維持できる出力を使ってください。"
                    : "初期値は例です。実測値に置き換えてください。"}
                </p>
                <div className="driveCurve">
                  <span>{human ? "ペダル" : "モーター"} rpm</span>
                  <span>{human ? "出力 W" : "トルク N·m"}</span>
                  <span />
                  {a.curve.map((row, i) => (
                    <div key={i} style={{ display: "contents" }}>
                      {row.map((v, j) => (
                        <input
                          key={j}
                          aria-label={
                            (j ? (human ? "出力" : "トルク") : "駆動回転数") +
                            (i + 1)
                          }
                          type="number"
                          step="any"
                          value={Number.isFinite(v) ? v : ""}
                          onChange={(e) =>
                            set({
                              ...a,
                              curve: a.curve.map((r, k) =>
                                k === i
                                  ? r.map((u, l) =>
                                      l === j ? e.target.valueAsNumber : u,
                                    )
                                  : r,
                              ),
                            })
                          }
                        />
                      ))}
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={a.curve.length <= 2}
                        aria-label={i + 1 + "行目を削除"}
                        onClick={() =>
                          set({
                            ...a,
                            curve: a.curve.filter((_, k) => k !== i),
                          })
                        }
                      >
                        ×
                      </Button>
                    </div>
                  ))}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const [n, y] = a.curve.at(-1)!;
                    set({ ...a, curve: [...a.curve, [Math.ceil(n * 1.1), y]] });
                  }}
                >
                  特性点を追加
                </Button>
                <p>
                  回転数は昇順に入力します。表の範囲内だけで直線補間し、運転点を求めます。
                </p>
              </CurveEditor>
            </>
          )}
        </>
      )}
      {!capacity && a && "value" in a && (
        <p>負荷と供給が釣り合う回転数を自動計算します。</p>
      )}
    </section>
  );
}
export function operatingLabel(d: Design) {
  const a = d.drive;
  if (!a) return "";
  return (
    "運転点 " +
    d.rpm.toFixed(2) +
    " rpm" +
    ("ratio" in a
      ? "　" +
        (a.kind === "human" ? "ケイデンス" : "モーター") +
        " " +
        (d.rpm / a.ratio).toFixed(1) +
        " rpm"
      : "")
  );
}

function CurveEditor({
  compact,
  title,
  children,
}: {
  compact: boolean;
  title: string;
  children: React.ReactNode;
}) {
  if (!compact) return <>{children}</>;
  return (
    <details className="driveData">
      <summary>{title}</summary>
      {children}
    </details>
  );
}
