import { axisNames, grid, type Plan } from "./plan";

export function SearchGrid({ plan }: { plan: Plan }) {
  const dimensions = grid(plan);
  const [x, y] = dimensions;
  if (!x) return null;
  return (
    <div className="gridPreview">
      <svg viewBox="-6 -6 92 92" width="80" height="80" aria-hidden="true">
        <path d="M0 40H80M40 0V80" stroke="var(--line)" />
        {x.values.map((c) =>
          (y?.values ?? [0]).map((t) => (
            <circle
              key={c + ":" + t}
              cx={40 + (c ? (40 * c) / x.span : 0)}
              cy={40 - (t ? (40 * t) / y.span : 0)}
              r={c || t ? 2.6 : 4.5}
              fill={c || t ? "var(--plot)" : "var(--ink)"}
            />
          )),
        )}
      </svg>
      <div>
        <b>
          横に{axisNames[x.key]}
          {y && "、縦に" + axisNames[y.key]}
        </b>
        {dimensions.map(({ key, span }) => (
          <div key={key}>
            {axisNames[key]}　{plan.levels} 点（
            {+((2 * span) / (plan.levels - 1)).toPrecision(5)}% 刻み）
          </div>
        ))}
      </div>
    </div>
  );
}
