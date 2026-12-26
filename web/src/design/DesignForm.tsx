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
import { Button } from "../components/ui/button";
import { initial, haps, methods, nalExample, type Design } from "../model";
export function DesignForm({
  current,
  draft,
  edit,
  rename,
  invalid,
  performance,
}: Workspace["sidebar"]["form"]) {
  function field(
    key: Exclude<
      keyof Design,
      | "method"
      | "sections"
      | "polar"
      | "polarName"
      | "optimizeCl"
      | "cd90"
      | "narrowBucket"
    >,
    label: string,
    unit: string,
  ) {
    return (
      <NumberField
        label={label}
        unit={unit}
        invalid={invalid?.key === key}
        value={draft[key]}
        change={(n) => edit({ ...draft, [key]: n })}
      />
    );
  }
  return (
    <fieldset>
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
                onChange={(e) =>
                  edit(
                    e.target.value === "NAL"
                      ? {
                          ...draft,
                          method: "NAL",
                          polar: null,
                          polarName: "",
                          cd90: null,
                          optimizeCl: false,
                        }
                      : { ...draft, method: e.target.value },
                  )
                }
              >
                {Object.entries(methods).map(([v, name]) => (
                  <option key={v} value={v}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {draft.method === "NAL" && (
              <div className="wide">
                <p>
                  FX63-137・設計迎角 0°・40
                  分割。ハブ半径は正の値を指定してください。
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => edit({ ...nalExample })}
                >
                  付録Bの標準条件を読込
                </Button>
              </div>
            )}
            {draft.method !== "NAL" && (
              <p className="wide methodHelp">
                {draft.method === "Harada"
                  ? "後流の渦を考慮し、指定動力で推力を最大化。"
                  : draft.method === "Larrabee"
                    ? "軽負荷を仮定した設計。性能解析は BEM を使用。"
                    : "翼素運動量法で、誘導損失を抑える翼形状を設計。"}
              </p>
            )}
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
            性能解析条件
          </h2>
          <p>
            設計形状を固定し、
            {draft.method === "Harada"
              ? "渦法"
              : draft.method === "NAL"
                ? "付録Bの4回反復"
                : "翼素運動量法"}
            で推力と軸動力を求めます。取付角の増分は全断面に加算されます。
          </p>
        </>
      )}
      {performance && draft.method === "NAL" && (
        <label>
          抗力曲線
          <select
            value={draft.narrowBucket ? "reduced" : "original"}
            onChange={(e) =>
              edit({ ...draft, narrowBucket: e.target.value === "reduced" })
            }
          >
            <option value="original">付録B（図19〜22）</option>
            <option value="reduced">低抗力域を縮小（図24）</option>
          </select>
        </label>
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
          空気物性{" "}
          <small>
            {draft.rho === haps.rho && draft.nu === haps.nu
              ? "高度 20 km"
              : draft.rho === initial.rho && draft.nu === initial.nu
                ? "地上"
                : "ρ " + draft.rho}
          </small>
          <ChevronDown />
        </summary>
        <div className="inputs">
          <div className="airPresets">
            {[initial, haps].map((data, i) => (
              <Button
                type="button"
                key={i}
                size="sm"
                variant="outline"
                onClick={() => edit({ ...draft, rho: data.rho, nu: data.nu })}
              >
                {i ? "20 km（NAL）" : "地上"}
              </Button>
            ))}
          </div>
          {field("rho", "空気密度", "kg/m³")}
          {field("nu", "動粘性係数", "m²/s")}
        </div>
      </details>
      {!performance && draft.method !== "NAL" && (
        <Sections key={current.id} design={draft} update={edit} />
      )}
    </fieldset>
  );
}
