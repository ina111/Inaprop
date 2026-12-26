import type { Design } from "../model";
import {
  axes,
  operatingAxes,
  environmentAxes,
  defaultRange,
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
  const { axis } = range;
  return (
    <div className="sweepFields">
      <div className="inputs">
        <label>
          変化させる条件
          <select
            aria-label="変化させる条件"
            value={axis}
            onChange={(e) => set(defaultRange(draft, e.target.value as Axis))}
          >
            <optgroup label="運転条件">
              {operatingAxes
                .filter((k) => k !== "rpm" || !draft.drive)
                .map((k) => (
                  <option key={k} value={k}>
                    {axes[k][0]}
                  </option>
                ))}
            </optgroup>
            <optgroup label="飛行環境">
              {environmentAxes.map((k) => (
                <option key={k} value={k}>
                  {axes[k][0]}
                </option>
              ))}
            </optgroup>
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
    </div>
  );
}
