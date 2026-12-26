import type { Design } from "../model";
import {
  axes,
  rangeError,
  defaultRange,
  sampleCounts,
  type RangeSettings,
  type Axis,
} from "../solver/range";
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
            {sampleCounts.map((n) => (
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
