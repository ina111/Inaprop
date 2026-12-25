import { Wind, Zap, Gauge } from "lucide-react";
import type { CalculatedCase } from "../model";
export function Metrics({ item }: { item: CalculatedCase }) {
  const r = item.result;
  const metrics: [string, number | null, string, typeof Wind][] = [
    ["推力", r.thrust, "N", Wind],
    ["軸動力", r.power, "W", Zap],
    ["推進効率", r.efficiency, "%", Gauge],
  ];
  return (
    <div className="metrics">
      {metrics.map(([title, v, unit, Icon], i) => (
        <div key={i} className="card metric">
          <div className={"badge b" + i}>
            <Icon />
          </div>
          <div>
            <h3>{title}</h3>
            <strong>{v?.toFixed(2) ?? "—"}</strong> <small>{unit}</small>
          </div>
        </div>
      ))}
    </div>
  );
}
