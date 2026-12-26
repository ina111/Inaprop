import { Wind, Zap, Gauge, RotateCw } from "lucide-react";
import type { CalculatedCase } from "../model";
import { indicators, signed } from "./performance";
export function Metrics({
  details = false,
  item,
  base,
}: {
  details?: boolean;
  item: CalculatedCase;
  base?: CalculatedCase;
}) {
  const m = indicators(item),
    r = item.result;
  const stats = [
    {
      label: "推力",
      unit: "N",
      icon: Wind,
      value: r.thrust,
      ref: base?.result.thrust,
      caption: "推力係数 CT",
      data: m.CT.toFixed(4),
    },
    {
      label: "軸動力",
      unit: "W",
      icon: Zap,
      value: r.power,
      ref: base?.result.power,
      caption: "動力係数 CP",
      data: m.CP.toFixed(4),
    },
    {
      label: "推進効率",
      unit: "%",
      icon: Gauge,
      value: r.efficiency,
      ref: base?.result.efficiency,
      caption: "前進率 J",
      data: m.J.toFixed(3),
    },
    {
      label: "軸トルク",
      unit: "N·m",
      icon: RotateCw,
      value: m.torque,
      ref: base && indicators(base).torque,
      caption: "翼端周速",
      data: m.tip.toFixed(1) + " m/s",
    },
  ];
  return (
    <div className="metrics card">
      {stats.map(
        ({ label, unit, icon: Icon, value, caption, data, ref }, i) => (
          <div className={i === 3 ? "torque" : "metric"} key={label}>
            <h3>
              <Icon size={16} />
              {label}
            </h3>
            <div className="reading">
              <strong>{value?.toFixed(2) ?? "—"}</strong> <small>{unit}</small>
            </div>
            {base ? (
              <div className="subMetric">
                設計点との差{" "}
                <b>
                  {ref != null && value != null
                    ? signed(value - ref) + " " + (unit === "%" ? "pt" : unit)
                    : "—"}
                </b>
              </div>
            ) : null}
            {details && (
              <div className="subMetric">
                {caption} <b>{data}</b>
              </div>
            )}
          </div>
        ),
      )}
    </div>
  );
}
