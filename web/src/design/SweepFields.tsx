import type { Design } from "../model";
export const axes = {
  speed: ["飛行速度", "m/s"],
  rpm: ["回転数", "rpm"],
  pitch: ["取付角の増分", "°"],
} as const;
export type Axis = keyof typeof axes;
export type RangeSettings = {
  axis: Axis;
  lower: string;
  upper: string;
  count: number;
};
export function defaultRange(
  d: Design,
  axis: Axis = "speed",
  count = 9,
): RangeSettings {
  const center = d[axis],
    span = axis === "pitch" ? 4 : center * 0.4;
  const number = (v: number) => String(Number(v.toPrecision(10)));
  return {
    axis,
    lower: number(center - span),
    upper: number(center + span),
    count,
  };
}
export function rangeError({ axis, lower, upper }: RangeSettings) {
  if (!lower || !upper || !Number.isFinite(+upper - +lower))
    return "下限と上限を入力してください。";
  if (axis !== "pitch" && +lower <= 0)
    return axes[axis][0] + "は正の値にしてください。";
  if (+lower >= +upper) return "上限は下限より大きくしてください。";
  return "";
}
export function SweepFields({
  draft,
  range,
  set,
}: {
  draft: Design;
  range: RangeSettings;
  set: (r: RangeSettings) => void;
}) {
  const { axis, count } = range;
  return (
    <div className="sweepFields">
      <div className="inputs">
        <label>
          変化させる条件
          <select
            value={axis}
            onChange={(e) =>
              set(defaultRange(draft, e.target.value as Axis, count))
            }
          >
            {Object.entries(axes)
              .filter(([k]) => k !== "rpm" || !draft.drive)
              .map(([k, [name]]) => (
                <option key={k} value={k}>
                  {name}
                </option>
              ))}
          </select>
        </label>
        <label>
          点数
          <select
            aria-label="点数"
            value={count}
            onChange={(e) => set({ ...range, count: +e.target.value })}
          >
            {[5, 9, 17, 33].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        {(["lower", "upper"] as const).map((key, i) => (
          <label key={key}>
            {i ? "上限" : "下限"}
            <span className="field">
              <input
                type="number"
                step="any"
                aria-label={i ? "上限" : "下限"}
                value={range[key]}
                onChange={(e) => set({ ...range, [key]: e.target.value })}
              />
              <small>{axes[axis][1]}</small>
            </span>
          </label>
        ))}
      </div>
      {!rangeError(range) && (
        <small>
          {Number(((+range.upper - +range.lower) / (count - 1)).toPrecision(5))}{" "}
          {axes[axis][1]} 刻みで {count} 点を計算
        </small>
      )}
    </div>
  );
}
