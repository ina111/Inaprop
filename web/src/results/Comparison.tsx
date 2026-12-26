import { useState } from "react";
import { Button } from "../components/ui/button";
import { Download } from "lucide-react";
import { downloadCsv } from "./csv";
import { colors } from "./Charts";
import type { CalculatedCase } from "../model";
import { indicators, signed } from "./performance";
export function Comparison({
  items,
  compare,
}: {
  items: CalculatedCase[];
  compare: boolean;
}) {
  const [id, choose] = useState<number>();
  const base = items.find((c) => c.id === id) ?? items[0];
  const d = base.design;
  const mismatch =
    compare &&
    items.some(
      ({ design: c }) =>
        c.speed !== d.speed ||
        c.rpm !== d.rpm ||
        c.rho !== d.rho ||
        c.nu !== d.nu ||
        c.power !== d.power,
    );
  return (
    <>
      <div className="curveTitle">
        <h2>{compare ? "設計点の比較" : "設計点と解析点"}</h2>
        {compare && items.length > 1 && (
          <label>
            差分の基準
            <select value={base.id} onChange={(e) => choose(+e.target.value)}>
              {items.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {mismatch && (
        <p className="limit">
          速度・回転数・大気条件・指定動力のいずれかが異なります。差分には条件の影響も含まれます。
        </p>
      )}
      <div className="card scroll comparison">
        <table>
          <thead>
            <tr>
              {[
                "設計案",
                "推力 N",
                "動力 W",
                "効率 %",
                "トルク N·m",
                "速度 m/s",
                "rpm",
                "直径 m",
                "増分 °",
                "ρ kg/m³",
                "ν m²/s",
                "CSV",
              ].map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((c, i) => {
              const cell = (v: number | null, b: number | null, unit = "") => (
                <td>
                  {v?.toFixed(2) ?? "—"}
                  {c !== base && v != null && b != null && (
                    <small>
                      {signed(v - b)}
                      {unit}
                    </small>
                  )}
                </td>
              );
              return (
                <tr key={c.id}>
                  <td>
                    <i style={{ background: colors[i % colors.length] }} />
                    {c.name}
                    <small>
                      {c.design.method === "NAL"
                        ? "FX63-137"
                        : c.design.polar
                          ? c.design.polarName +
                            (c.design.catalogThickness ? "（推定）" : "")
                          : "翼型近似式"}
                    </small>
                    <small>
                      {c.design.method}
                      {c === base ? " ・ 基準" : ""}
                      {c.result.limited ? " ・ 制限あり" : ""}
                    </small>
                  </td>
                  {cell(c.result.thrust, base.result.thrust)}
                  {cell(c.result.power, base.result.power)}
                  {cell(c.result.efficiency, base.result.efficiency, " pt")}
                  {cell(indicators(c).torque, indicators(base).torque)}
                  <td>{c.design.speed}</td>
                  <td>{Number(c.design.rpm.toPrecision(7))}</td>
                  <td>{c.design.radius * 2}</td>
                  <td>{c.design.pitch}</td>
                  <td>{Number(c.design.rho.toPrecision(6))}</td>
                  <td>{Number(c.design.nu.toPrecision(6))}</td>
                  <td>
                    <Button
                      title={c.name + " の CSV 出力"}
                      size="icon-sm"
                      variant="ghost"
                      onClick={() => downloadCsv(c)}
                    >
                      <Download />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
