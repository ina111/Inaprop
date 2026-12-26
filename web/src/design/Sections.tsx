import { PolarInput } from "./PolarInput";
import { Button } from "../components/ui/button";
import { NumberField } from "../components/ui/NumberField";
import { useState } from "react";
import { Layers, ChevronDown, Plus, Trash2 } from "lucide-react";
import type { Design, foil } from "../model";
const sectionFields = {
  cl: "設計 Cl",
  thickness: "翼厚比",
  zero: "零揚力角 (rad)",
  slope: "dCl / dα",
  min: "最小 Cl",
  max: "最大 Cl",
  cdmin: "最小 Cd",
  at: "最小 Cd 時の Cl",
  k: "dCd / dCl²",
  reference: "基準 Re",
  exponent: "Re 指数",
  cm: "Cm",
  mcrit: "臨界マッハ数",
};
export function Sections({
  design: d,
  update,
}: {
  design: Design;
  update: (v: Design) => void;
}) {
  const [selected, pick] = useState(0);
  const s = d.sections,
    i = Math.min(selected, s.length - 1),
    section = s[i];
  const patch = (v: Partial<typeof foil>) =>
    update({ ...d, sections: s.map((a, j) => (i === j ? { ...a, ...v } : a)) });
  function add() {
    let j = 1;
    for (let k = 2; k < s.length; k++)
      if (s[k].pos - s[k - 1].pos > s[j].pos - s[j - 1].pos) j = k;
    const next = s.slice();
    next.splice(j, 0, { ...s[j - 1], pos: (s[j].pos + s[j - 1].pos) / 2 });
    update({ ...d, sections: next });
    pick(j);
  }
  return (
    <section className="foilSection">
      <h2>
        <Layers />
        翼型<small>{d.polar ? "全断面に適用" : "断面ごとに設定"}</small>
      </h2>
      <PolarInput design={d} update={update} />
      <details>
        <summary>
          断面ごとの設定 <small>{s.length} 断面</small>
          <ChevronDown />
        </summary>

        {d.method === "Harada" && d.polar && (
          <label className="mb-3 block">
            循環に応じた設計 Cl
            <select
              value={d.optimizeCl ? "search" : "fixed"}
              onChange={(e) =>
                update({ ...d, optimizeCl: e.target.value === "search" })
              }
            >
              <option value="fixed">断面の指定値を使用</option>
              <option value="search">指定値から抗力最小を探索</option>
            </select>
          </label>
        )}
        <div className="flex gap-2 mb-3">
          <select
            aria-label="翼断面"
            value={i}
            onChange={(e) => pick(+e.target.value)}
          >
            {s.map((a, j) => (
              <option key={j} value={j}>
                {d.polar ? d.polarName : a.name} · 翼幅比 = {a.pos}
              </option>
            ))}
          </select>
          <Button
            size="icon"
            variant="outline"
            title="断面を追加"
            onClick={add}
          >
            <Plus />
          </Button>
          <Button
            size="icon"
            variant="outline"
            title="断面を削除"
            disabled={!i || i === s.length - 1}
            onClick={() => {
              update({ ...d, sections: s.filter((_, j) => j !== i) });
              pick(0);
            }}
          >
            <Trash2 />
          </Button>
        </div>
        <div className="inputs">
          {!d.polar && (
            <label>
              翼型名（ラベル）
              <input
                value={section.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
          )}
          <NumberField
            label="翼幅比 (0〜1)"
            value={section.pos}
            disabled={!i || i === s.length - 1}
            change={(pos) => patch({ pos })}
          />
          {(Object.keys(sectionFields) as (keyof typeof sectionFields)[]).map(
            (k) =>
              (!d.polar ||
                k === "cl" ||
                (k === "thickness" && !d.catalogThickness)) && (
                <NumberField
                  key={k}
                  label={sectionFields[k]}
                  value={section[k]}
                  change={(n) => patch({ [k]: n })}
                />
              ),
          )}
        </div>
        <p>
          翼幅比はハブ端で 0、翼端で 1 です。
          {d.catalogThickness
            ? "翼厚比は選択した翼型で固定します。"
            : "翼厚比 0 の場合は表示にのみ 12% を使います。"}
        </p>
      </details>
    </section>
  );
}
