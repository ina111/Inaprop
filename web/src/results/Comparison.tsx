import { useState } from "react";
import { Button } from "../components/ui/button";
import { Download, TriangleAlert } from "lucide-react";
import { downloadCsv } from "./csv";
import { colors } from "./Charts";
import { airfoilLabel, type CalculatedCase, type Design } from "../model";
import { indicators, signed } from "./performance";

const conditions = [
  ["speed", "速度", "m/s"],
  ["rpm", "回転数", "rpm"],
  ["pitch", "取付角増分", "°"],
  ["radius", "直径", "m"],
  ["blades", "翼枚数", "枚"],
  ["rho", "密度", "kg/m³"],
  ["nu", "動粘度", "m²/s"],
] as const;
function conditionValue(d: Design, key: (typeof conditions)[number][0]) {
  return Number((key === "radius" ? d.radius * 2 : d[key]).toPrecision(7));
}

export function Comparison({
  items,
  compare,
  referenceIndex = 0,
  onReference,
  openDesign,
}: {
  openDesign?: (c: CalculatedCase) => void;
  referenceIndex?: number;
  onReference?: (id: number) => void;
  items: CalculatedCase[];
  compare: boolean;
}) {
  const [expanded, expand] = useState(false);
  const base = items[referenceIndex];
  const differs = (key: keyof Design) =>
    items.some((c) => c.design[key] !== base.design[key]);
  const mismatch = conditions
    .filter(([key]) => key !== "radius" && key !== "blades" && differs(key))
    .map(([, name]) => String(name));
  if (differs("power")) mismatch.push("指定動力");
  const changed = conditions.filter(
    ([key]) => differs(key) && key !== "nu" && key !== "rho",
  );
  const visible = expanded ? conditions : [];
  const headers = ["推力 N", "軸動力 W", "推進効率 %", "トルク N·m"];
  const values = (c: CalculatedCase) => [
    c.result.thrust,
    c.result.power,
    c.result.efficiency,
    indicators(c).torque,
  ];
  const reference = values(base);
  return (
    <>
      <div className="curveTitle compareTools">
        {compare && <h2>{items.length} 案を表示</h2>}
        {compare && items.length > 1 && (
          <label>
            差分の基準
            <select
              value={base.id}
              onChange={(e) => onReference?.(+e.target.value)}
            >
              {items.map((c) => (
                <option key={c.id} value={c.id}>
                  {openDesign ? (
                    <button
                      className="caseLink"
                      title="設計で開く"
                      onClick={() => openDesign(c)}
                    >
                      {c.name || "名称未設定"}
                    </button>
                  ) : (
                    c.name
                  )}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          className="detailToggle"
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          {compare
            ? expanded
              ? "条件を隠す"
              : "条件を表示"
            : expanded
              ? "比較表を閉じる"
              : "設計点と解析点を表で比較"}
        </button>
      </div>
      {compare && mismatch.length > 0 && (
        <p className="limit">
          <TriangleAlert size={15} />
          {mismatch.join("・")} が異なります。差分には条件の影響も含まれます。
        </p>
      )}
      <div className="card scroll comparison" hidden={!compare && !expanded}>
        <table>
          <thead>
            <tr>
              <th>設計案</th>
              {headers.map((label) => (
                <th key={label}>{label}</th>
              ))}
              {visible.map(([key, label, unit]) => (
                <th key={key}>
                  {label} {unit}
                </th>
              ))}
              <th>CSV</th>
            </tr>
          </thead>
          <tbody>
            {items.map((c, i) => (
              <tr key={c.id}>
                <td>
                  <i style={{ background: colors[i % colors.length] }} />
                  {openDesign ? (
                    <button
                      className="caseLink"
                      title="設計で開く"
                      onClick={() => openDesign(c)}
                    >
                      {c.name || "名称未設定"}
                    </button>
                  ) : (
                    c.name
                  )}
                  {c === base && <strong>基準</strong>}
                  {compare && !expanded && changed.length > 0 && (
                    <small>
                      {changed
                        .map(
                          ([key, , unit]) =>
                            (key === "radius"
                              ? "Ø "
                              : key === "pitch"
                                ? "Δβ "
                                : "") +
                            conditionValue(c.design, key) +
                            " " +
                            unit,
                        )
                        .join(" · ")}
                    </small>
                  )}
                  {c.result.limited > 0 && (
                    <small className="limited">
                      {c.result.limited} 断面で制限あり
                    </small>
                  )}
                  {expanded && (
                    <small>
                      {c.design.method} · {airfoilLabel(c.design)}
                    </small>
                  )}
                </td>
                {values(c).map((value, j) => {
                  const b = reference[j];
                  const delta =
                    c !== base && value != null && b != null ? value - b : null;
                  return (
                    <td key={headers[j]} data-label={headers[j]}>
                      {value?.toFixed(2) ?? "—"}
                      {delta != null && (
                        <small
                          className={
                            Math.abs(delta) < 0.005 ? "unchanged" : "difference"
                          }
                        >
                          {Math.abs(delta) < 0.005 ? "±0.00" : signed(delta)}
                          {j === 2 ? " pt" : ""}
                        </small>
                      )}
                    </td>
                  );
                })}
                {visible.map(([key, label, unit]) => (
                  <td key={key} data-label={label + " " + unit}>
                    {conditionValue(c.design, key)}
                  </td>
                ))}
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
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
