import { Button } from "../components/ui/button";
import { Download } from "lucide-react";
import { downloadCsv } from "./csv";
import { colors } from "./Charts";
import type { CalculatedCase } from "../model";
export function Comparison({ items }: { items: CalculatedCase[] }) {
  return (
    <div className="card scroll">
      <table>
        <thead>
          <tr>
            <th>設計案</th>
            <th>手法</th>
            <th>m/s</th>
            <th>rpm</th>
            <th>推力 N</th>
            <th>軸動力 W</th>
            <th>効率 %</th>
            <th>CSV</th>
          </tr>
        </thead>
        <tbody>
          {items.map((c, i) => (
            <tr key={c.id}>
              <td>
                <i
                  style={{
                    background: colors[i % colors.length],
                  }}
                />
                {c.name}
              </td>
              <td>{c.design.method}</td>
              <td>{c.design.speed}</td>
              <td>{c.design.rpm}</td>
              <td>{c.result.thrust.toFixed(2)}</td>
              <td>{c.result.power.toFixed(2)}</td>
              <td>{c.result.efficiency?.toFixed(2) ?? "—"}</td>
              <td>
                <Button
                  title="CSV 出力"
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
  );
}
