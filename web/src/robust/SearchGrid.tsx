import { grid, type Plan } from "./plan";

export function SearchGrid({ plan }: { plan: Plan }) {
  const { chords, twists, ratios } = grid(plan);
  const axes = [
    ["翼弦長", chords, "%"],
    ["翼端ねじり", twists, "°"],
    ["変速比", ratios, "%"],
  ] as const;
  return (
    <div className="gridPreview">
      <svg viewBox="-6 -6 92 92" width="80" height="80" aria-hidden="true">
        <path d="M0 40H80M40 0V80" stroke="var(--line)" />
        {chords.map((c) =>
          twists.map((t) => (
            <circle
              key={c + ":" + t}
              cx={40 + (c ? (40 * c) / plan.chord : 0)}
              cy={40 - (t ? (40 * t) / plan.twist : 0)}
              r={c || t ? 2.6 : 4.5}
              fill={c || t ? "var(--plot)" : "var(--ink)"}
            />
          )),
        )}
      </svg>
      <div>
        <b>横に翼弦長、縦に翼端ねじり</b>
        {axes.map(
          ([label, values, unit]) =>
            values.length > 1 && (
              <div key={label}>
                {label}　{values.length} 点（
                {Number(((2 * values[2]) / (values.length - 1)).toPrecision(6))}
                {unit} 刻み）
              </div>
            ),
        )}
      </div>
    </div>
  );
}
