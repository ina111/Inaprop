import { useId, useState } from "react";
import { degrees, type CalculatedCase, type Point } from "../model";
import { ChartSpline, TableProperties } from "lucide-react";
export const colors = [
  "#087cbb",
  "#00907f",
  "#8b5cf6",
  "#e9822c",
  "#d44282",
  "#0087ae",
];
const fields: [keyof Point, string, string, number][] = [
  ["chord", "翼弦長", "mm", 1000],
  ["theta", "取付角", "°", degrees],
  ["phi", "流入角", "°", degrees],
  ["gamma", "循環", "m²/s", 1],
  ["re", "レイノルズ数", "×10³", 0.001],
  ["cl", "揚力係数", "Cl", 1],
  ["cd", "抗力係数", "Cd", 1],
  ["alpha", "迎角", "°", degrees],
];
const fmt = (n: number) => Number(n.toPrecision(4));
function Chart({
  items,
  field,
  index,
  relative,
  station,
  pick,
}: {
  items: CalculatedCase[];
  field: (typeof fields)[number];
  index: number;
  relative: boolean;
  station?: number;
  pick?: (n: number) => void;
}) {
  const [key, title, unit, factor] = field,
    id = useId();
  const [hover, show] = useState<number | null>(null);
  const data = items.map((item) =>
    item.result.points.map((p) => [
      relative ? p.r / item.design.radius : p.r,
      p[key] * factor,
    ]),
  );
  const maxX = relative ? 1 : Math.max(...items.map((c) => c.design.radius));
  const ys = data.flat().map((p) => p[1]);
  const min = Math.min(0, ...ys),
    max = Math.max(0, ...ys);
  const magnitude = 10 ** Math.floor(Math.log10((max - min || 1) / 4));
  const step = Math.ceil((max - min || 1) / 4 / magnitude) * magnitude;
  const bottom = Math.floor(min / step) * step,
    top = Math.max(bottom + step, Math.ceil(max / step) * step);
  const x = (v: number) => (100 * v) / maxX,
    y = (v: number) => (100 * (top - v)) / (top - bottom);
  const color = (i: number) =>
    colors[(items.length === 1 ? index : i) % colors.length];
  const ticks = Math.round((top - bottom) / step);
  const selected = station === undefined ? undefined : data[0][station];
  return (
    <section className="chart card">
      <h3>
        <i style={{ background: color(0) }} />
        {title} <small>{unit}</small>
        {selected && (
          <b style={{ color: color(0) }}>
            {fmt(selected[1])} {unit}
          </b>
        )}
      </h3>
      <div
        className="plot"
        onClick={(e) => {
          if (!pick) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const target = ((e.clientX - rect.left) / rect.width) * maxX;
          pick(
            data[0].reduce(
              (a, b, i) =>
                Math.abs(b[0] - target) < Math.abs(data[0][a][0] - target)
                  ? i
                  : a,
              0,
            ),
          );
        }}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          show(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)));
        }}
        onPointerLeave={() => show(null)}
      >
        {Array.from({ length: ticks + 1 }, (_, i) => (
          <div
            className="hgrid"
            key={i}
            style={{ top: (i / ticks) * 100 + "%" }}
          >
            <span>{fmt(top - i * step)}</span>
          </div>
        ))}
        {Array.from({ length: 5 }, (_, i) => (
          <div className="vgrid" key={i} style={{ left: i * 25 + "%" }}>
            <span>{fmt((maxX * i) / 4)}</span>
          </div>
        ))}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute w-full h-full overflow-visible"
        >
          <defs>
            <linearGradient id={id} x2="0" y2="1">
              <stop stopColor={color(0)} stopOpacity=".16" />
              <stop offset="100%" stopColor={color(0)} stopOpacity=".01" />
            </linearGradient>
          </defs>
          {data.map((rows, i) => {
            if (!rows.length) return null;
            const pts = rows.map(([r, v]) => x(r) + "," + y(v)).join(" ");
            return (
              <g key={i}>
                {items.length === 1 && (
                  <polygon
                    points={pts + " 100,100 " + x(rows[0][0]) + ",100"}
                    fill={`url(#${id})`}
                  />
                )}
                <polyline
                  points={pts}
                  fill="none"
                  stroke={color(i)}
                  strokeWidth="2.3"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            );
          })}
        </svg>
        {selected && (
          <span
            className="selectedLine"
            style={{ left: x(selected[0]) + "%", color: color(0) }}
          >
            <span style={{ top: y(selected[1]) + "%" }} />
          </span>
        )}
        {hover !== null && (
          <div className="cursorLine" style={{ left: hover * 100 + "%" }}>
            <div style={hover > 0.5 ? { right: 6 } : { left: 6 }}>
              {data.map((rows, i) => {
                if (!rows.length) return null;
                const [r, v] = rows.reduce((a, b) =>
                  Math.abs(a[0] / maxX - hover) < Math.abs(b[0] / maxX - hover)
                    ? a
                    : b,
                );
                return (
                  <div key={i}>
                    <i style={{ background: color(i) }} />
                    {items[i].name} · {fmt(r)} {relative ? "R" : "m"}
                    <br />
                    {fmt(v)} {unit}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      <div className="axis">{relative ? "半径比 r/R" : "半径 r (m)"}</div>
    </section>
  );
}
export function Charts({
  items,
  station,
  pick,
}: {
  items: CalculatedCase[];
  station?: number;
  pick?: (n: number) => void;
}) {
  const [relative, normalize] = useState(true);
  const [more, expand] = useState(false);
  const [table, set] = useState(false);
  return (
    <>
      <div className="chartHeader">
        <h2>半径方向の分布</h2>
        {!table && (
          <div className="switch axisSwitch">
            {["r/R", "r (m)"].map((label, i) => (
              <button
                key={i}
                className={relative === !i ? "active" : ""}
                onClick={() => normalize(!i)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="switch">
          {[ChartSpline, TableProperties].map((Icon, i) => (
            <button
              key={i}
              className={table === !!i ? "active" : ""}
              onClick={() => set(!!i)}
            >
              <Icon size={15} />
              {i ? "表" : "グラフ"}
            </button>
          ))}
        </div>
      </div>
      {table ? (
        items.map((item) => (
          <div className="card scroll" key={item.id}>
            <table>
              <caption>{item.name}</caption>
              <thead>
                <tr>
                  <th>r/R</th>
                  <th>r (m)</th>
                  {fields.map((f) => (
                    <th key={f[0]}>
                      {f[1]} ({f[2]})
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {item.result.points.map((p, i) => (
                  <tr
                    className={i === station ? "chosen" : ""}
                    onClick={() => pick?.(i)}
                    key={i}
                  >
                    <td>{fmt(p.r / item.design.radius)}</td>
                    <td>{fmt(p.r)}</td>
                    {fields.map(([key, , , factor]) => (
                      <td key={key}>{fmt(p[key] * factor)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))
      ) : (
        <div className="charts">
          {fields.slice(0, more ? fields.length : 2).map((field, i) => (
            <Chart
              station={station}
              pick={pick}
              relative={relative}
              key={i}
              items={items}
              field={field}
              index={i}
            />
          ))}
        </div>
      )}
      {!table && (
        <button
          type="button"
          className="chartDetails"
          aria-expanded={more}
          onClick={() => expand(!more)}
        >
          {more
            ? "詳細グラフを閉じる"
            : "詳細グラフを表示（迎角・Re・揚抗力係数など）"}
        </button>
      )}
    </>
  );
}
