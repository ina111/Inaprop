import { NumberField } from "../components/ui/NumberField";
import type { Workspace } from "../app/useWorkspace";
import {
  Activity,
  ChevronDown,
  Settings2,
  SlidersHorizontal,
  Wind,
} from "lucide-react";
import { Sections } from "./Sections";
import { methods, type Design } from "../model";
export function DesignForm({
  current,
  draft,
  edit,
  rename,
  busy,
  performance,
}: Workspace["sidebar"]["form"]) {
  function field(
    key: Exclude<keyof Design, "method" | "sections">,
    label: string,
    unit: string,
  ) {
    return (
      <NumberField
        label={label}
        unit={unit}
        value={draft[key]}
        change={(n) => edit({ ...draft, [key]: n })}
      />
    );
  }
  return (
    <fieldset disabled={busy}>
      {!performance && (
        <>
          <h2>
            <SlidersHorizontal />
            設計条件
          </h2>
          <div className="inputs">
            <label className="wide">
              設計名
              <input
                value={current.name}
                maxLength={50}
                onChange={(e) => rename(e.target.value)}
              />
            </label>
            <label className="wide">
              設計手法
              <select
                value={draft.method}
                onChange={(e) => edit({ ...draft, method: e.target.value })}
              >
                {Object.entries(methods).map(([v, name]) => (
                  <option key={v} value={v}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {field("blades", "翼枚数", "枚")}
            {field("power", "入力動力", "W")}
            {field("radius", "半径", "m")}
            {field("hub", "ハブ半径", "m")}
          </div>
        </>
      )}
      {performance && (
        <>
          <h2>
            <Activity />
            性能解析（試験版）
          </h2>
          <p>
            設計時の翼弦長を使い、別の運転条件で計算します。旧版の固定値（2
            枚翼、Cl = 0.6、Cd =
            0.014）を使用し、取付角の増分は迎角と取付角の表示にのみ反映します。
          </p>
        </>
      )}
      <h2>
        <Wind />
        運転条件
      </h2>
      <div className="inputs">
        {field("speed", "飛行速度", "m/s")}
        {field("rpm", "回転数", "rpm")}
        {performance && field("pitch", "取付角の増分", "°")}
      </div>
      <details open={performance}>
        <summary>
          <Settings2 />
          空気物性
          <ChevronDown />
        </summary>
        <div className="inputs">
          {field("rho", "空気密度", "kg/m³")}
          {field("nu", "動粘性係数", "m²/s")}
        </div>
      </details>
      {!performance && (
        <Sections key={current.id} design={draft} update={edit} />
      )}
    </fieldset>
  );
}
