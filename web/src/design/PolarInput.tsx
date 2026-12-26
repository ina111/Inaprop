import { catalog, selectedFoil } from "./catalog";
import { NumberField } from "../components/ui/NumberField";
import { useState, useRef } from "react";
import { Button } from "../components/ui/button";
import type { Curve, Design } from "../model";
import { fx63137 } from "./fx63137";

function parse(text: string): Curve[] {
  const lines = text
    .replace(/^\uFEFF/, "")
    .trim()
    .split(/\r?\n/);
  if (lines.shift()?.replaceAll(" ", "").toLowerCase() !== "re,alpha_deg,cl,cd")
    throw Error("先頭行は Re,alpha_deg,Cl,Cd にしてください");
  const groups = new Map<number, Curve>();
  for (const [i, line] of lines.entries()) {
    const fields = line.split(",");
    const [re, alpha, cl, cd] = fields.map(Number);
    if (
      fields.length !== 4 ||
      fields.some((f) => !f.trim() || !Number.isFinite(Number(f))) ||
      re <= 0 ||
      cd < 0
    )
      throw Error(i + 2 + " 行目の数値を確認してください");
    if (!groups.has(re)) groups.set(re, { re, rows: [] });
    groups.get(re)!.rows.push([alpha, cl, cd]);
  }
  const curves = [...groups.values()].sort((a, b) => a.re - b.re);
  for (const curve of curves) curve.rows.sort((a, b) => a[0] - b[0]);
  if (
    !curves.length ||
    curves.some(
      (c) =>
        c.rows.length < 2 ||
        c.rows.length !== curves[0].rows.length ||
        c.rows.some(
          (row, i) =>
            row[0] !== curves[0].rows[i][0] ||
            (i > 0 && row[0] === c.rows[i - 1][0]),
        ),
    )
  )
    throw Error("各 Re に同じ迎角を重複なく 2 点以上指定してください");
  return curves;
}
export function PolarInput({
  design,
  update,
}: {
  design: Design;
  update: (d: Design) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const { polar, polarName } = design;
  const selected = selectedFoil(design);
  function set(grid: Curve[] | null, name: string, catalogThickness?: number) {
    setError("");
    update({
      ...design,
      catalogThickness,
      polar: grid,
      polarName: name,
      cd90: null,
    });
  }
  return (
    <div className="polar">
      <label>
        翼型特性
        <select
          value={
            selected
              ? polarName
              : polar
                ? polarName === "FX63-137"
                  ? "nal"
                  : "file"
                : "model"
          }
          onChange={(e) => {
            if (e.target.value === "nal") set(fx63137(), "FX63-137");
            else if (Object.hasOwn(catalog, e.target.value)) {
              const f = catalog[e.target.value];
              set(f.polar, e.target.value, f.thickness);
            } else set(null, "");
          }}
        >
          <option value="model">近似式（断面ごと）</option>
          <option value="nal">FX63-137（NAL TR-1071）</option>
          <optgroup label="NeuralFoil 推定値 · 翼厚比">
            {Object.entries(catalog).map(([name, f]) => (
              <option value={name} key={name}>
                {name}　{(100 * f.thickness).toFixed(1)}%
              </option>
            ))}
          </optgroup>
          {polar && !selected && polarName !== "FX63-137" && (
            <option value="file">{polarName}</option>
          )}
        </select>
      </label>
      {selected && (
        <div className="foilCard">
          <svg
            role="img"
            aria-label={polarName + " の翼型"}
            viewBox="-3 -25 206 47"
          >
            <polygon
              fill="var(--foil-fill)"
              stroke="var(--plot)"
              strokeWidth="1.3"
              points={[1, -1]
                .flatMap((sign) =>
                  selected.camber.map((_, j) => {
                    const i = sign === 1 ? j : 48 - j;
                    return [
                      100 * (1 - Math.cos((Math.PI * i) / 48)),
                      -200 *
                        (selected.camber[i] + (sign * selected.width[i]) / 2),
                    ].join(",");
                  }),
                )
                .join(" ")}
            />
          </svg>
          <b>NeuralFoil 推定 · 全断面</b>
          <br />
          Re 3万〜100万　迎角 −12°〜16°
        </div>
      )}
      <div className="flex items-center justify-between gap-2 mt-2">
        <small>
          {polar
            ? polar.length + " 系列 · " + polar[0].rows.length + " 迎角"
            : "Cl 線形・Cd 二次式"}
        </small>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => input.current?.click()}
        >
          CSV 読込
        </Button>
        <input
          ref={input}
          hidden
          type="file"
          aria-label="ポーラ CSV"
          accept=".csv,text/csv"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            try {
              set(parse(await file.text()), file.name);
            } catch (err) {
              setError(String(err));
            }
          }}
        />
      </div>
      {polar && (
        <>
          <label>
            表の迎角範囲外
            <select
              value={design.cd90 === null ? "clamp" : "viterna"}
              onChange={(e) =>
                update({
                  ...design,
                  cd90: e.target.value === "clamp" ? null : 1.8,
                })
              }
            >
              <option value="clamp">端の値を使用</option>
              <option value="viterna">Viterna 外挿（±90°まで）</option>
            </select>
          </label>
          {design.cd90 !== null && (
            <>
              <NumberField
                label="90°の抗力係数 Cd90"
                value={design.cd90}
                change={(cd90) => update({ ...design, cd90 })}
              />
              <p>
                初期値 1.8
                は仮定値です。失速付近まで測った表を使い、外挿結果は参考値としてください。
              </p>
            </>
          )}
        </>
      )}
      {error && <div role="alert">{error}</div>}
      {error && <p>CSV は Re,alpha_deg,Cl,Cd の4列です。</p>}
      {polar && !selected && (
        <p>全断面に適用します。Re 範囲外は端の値を使います。</p>
      )}
    </div>
  );
}
