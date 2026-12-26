import { PolarInput } from "./PolarInput";
import { NumberField } from "../components/ui/NumberField";
import type { Design, foil } from "../model";
import { ChevronDown } from "lucide-react";

type Section = typeof foil;
const modelFields = {
  zero: "零揚力角 (rad)",
  slope: "揚力傾斜 (1/rad)",
  min: "最小 Cl",
  max: "最大 Cl",
  cdmin: "最小 Cd",
  at: "最小 Cd 時の Cl",
  k: "抗力係数 k",
  reference: "基準 Re",
  exponent: "Re 指数",
};
const keys = Object.keys(modelFields) as (keyof typeof modelFields)[];

export function AirfoilSettings({
  design: d,
  update,
}: {
  design: Design;
  update: (v: Design) => void;
}) {
  const section = d.sections[0];
  const smooth = d.method === "Harada" && (d.polar?.length ?? 0) > 1;
  const search = d.method === "Harada" && d.polar && d.optimizeCl;
  function patch(v: Partial<Section>) {
    update({ ...d, sections: d.sections.map((a) => ({ ...a, ...v })) });
  }
  return (
    <section className="foilSection">
      <h2>翼型の選択</h2>
      <PolarInput design={d} update={update} />
      {d.method === "Harada" && d.polar && (
        <label className="check">
          <input
            type="checkbox"
            checked={d.optimizeCl}
            onChange={(e) => update({ ...d, optimizeCl: e.target.checked })}
          />
          循環に合わせて Cl を自動選択
        </label>
      )}
      {!search && (
        <div className="inputs">
          <NumberField
            label={smooth ? "目標 Cl" : "設計 Cl"}
            value={section.cl}
            invalid={
              !(section.cl > 0) ||
              (!d.polar &&
                (section.cl < section.min || section.cl > section.max))
            }
            change={(cl) => patch({ cl })}
          />
        </div>
      )}
      {search && (
        <p>
          翼型の特性表から、各位置の循環に対して抵抗の小さい Cl を求めます。
        </p>
      )}
      {smooth && <p>翼弦長と取付角を滑らかに整え、指定動力で再計算します。</p>}
      {!search &&
        d.sections.some(
          (a) =>
            a.cl !== section.cl ||
            (!d.polar && keys.some((k) => a[k] !== section[k])),
        ) && (
          <p>
            位置別の設定を読み込みました。ハブ端の値を表示し、変更した項目だけ全翼に適用します。
          </p>
        )}
      {!d.polar && (
        <details className="modelDetails">
          <summary>
            揚力・抗力の近似式
            <ChevronDown />
          </summary>
          <p>翼型名は記録用です。</p>
          <div className="inputs">
            <label className="wide">
              翼型名
              <input
                value={section.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            {keys.map((k) => (
              <NumberField
                key={k}
                label={modelFields[k]}
                value={section[k]}
                change={(n) => patch({ [k]: n })}
              />
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
