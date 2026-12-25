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
  function set(grid: Curve[] | null, name: string) {
    setError("");
    update({ ...design, polar: grid, polarName: name });
  }
  return (
    <div className="polar">
      <label>
        翼型特性
        <select
          value={polar ? (polarName === "FX63-137" ? "nal" : "file") : "model"}
          onChange={(e) => {
            if (e.target.value === "nal") set(fx63137(), "FX63-137");
            else set(null, "");
          }}
        >
          <option value="model">近似式（断面ごと）</option>
          <option value="nal">FX63-137（NAL TR-1071）</option>
          {polar && polarName !== "FX63-137" && (
            <option value="file">{polarName}</option>
          )}
        </select>
      </label>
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
      {error && <div role="alert">{error}</div>}
      <p>
        CSV は Re,alpha_deg,Cl,Cd
        の4列です。実測表は全断面に適用し、範囲外は端の値を使います。
      </p>
    </div>
  );
}
