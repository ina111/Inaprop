import { DriveFields } from "./DriveFields";
import { lazy, Suspense, useState } from "react";
import { defaultRange } from "../solver/range";
import { SweepFields } from "./SweepFields";
import { Atmosphere } from "./Atmosphere";
import { NumberField } from "../components/ui/NumberField";
import type { Workspace } from "../app/useWorkspace";
import { Activity, SlidersHorizontal, Wind } from "lucide-react";

import { Button } from "../components/ui/button";
import { methods, nalExample } from "../model";
const Sections = lazy(() =>
  import("./Sections").then((m) => ({ default: m.Sections })),
);
export function DesignForm({
  range,
  changeRange,
  toggleRange,
  current,
  draft,
  edit,
  choose,
  invalid,
  performance,
}: Workspace["sidebar"]["form"]) {
  // Delay loading the polar library, then keep the section editor mounted across tabs.
  const [tab, selectTab] = useState<"basic" | "wing">();
  const wing = tab === "wing";
  function field(
    key: "blades" | "power" | "radius" | "hub" | "speed" | "rpm" | "pitch",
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
        <div className="designTabs" role="group" aria-label="設計の編集項目">
          {["基本条件", "翼型・断面"].map((text, i) => (
            <button
              type="button"
              key={text}
              aria-pressed={wing === !!i}
              onClick={(e) => {
                if (wing !== !!i) selectTab(i ? "wing" : "basic");
                const panel = e.currentTarget.closest("aside");
                if (panel) panel.scrollTop = 0;
                if (window.matchMedia("(max-width:760px)").matches)
                  window.scrollTo(0, 0);
              }}
            >
              {text}
            </button>
          ))}
        </div>
      )}
      <div hidden={wing}>
        {!performance && (
          <>
            <h2>
              <SlidersHorizontal />
              設計条件
            </h2>
            <div className="inputs">
              {draft.adjustment && (
                <div className="wide">
                  <p>
                    探索で得た補正を基準形状に適用中。翼弦{" "}
                    {draft.adjustment.chord.toFixed(2)} %、翼端ねじり{" "}
                    {draft.adjustment.twist.toFixed(2)}
                    °。動力は補正後に再計算します。
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => edit({ ...draft, adjustment: undefined })}
                  >
                    補正を解除
                  </Button>
                </div>
              )}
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
                            catalogThickness: undefined,
                            cd90: null,
                            optimizeCl: false,
                            smooth: undefined,
                          }
                        : {
                            ...draft,
                            smooth: undefined,
                            optimizeCl: false,
                            method: e.target.value,
                          },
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
                <details className="wide methodDetails">
                  <summary>手法の説明</summary>
                  <p className="methodHelp">
                    {draft.method === "Harada"
                      ? "後流の渦を考慮し、指定動力で推力を最大化。"
                      : draft.method === "Larrabee"
                        ? "軽負荷を仮定した設計。性能解析は BEM を使用。"
                        : "翼素運動量法で、誘導損失を抑える翼形状を設計。"}
                  </p>
                </details>
              )}
              {field("blades", "翼枚数", "枚")}
              {field(
                "power",
                draft.adjustment ? "補正前の動力" : "入力動力",
                "W",
              )}
              {field("radius", "半径", "m")}
              {field("hub", "ハブ半径", "m")}
            </div>
          </>
        )}
        {performance && (
          <>
            <h2>
              <Activity />
              解析方法
            </h2>
            <div className="analysisModes" role="group" aria-label="解析方法">
              <button
                type="button"
                aria-pressed={!range}
                onClick={() => range && toggleRange()}
              >
                単点解析
              </button>
              <button
                type="button"
                disabled={!range && !!invalid}
                aria-pressed={!!range}
                onClick={() => !range && toggleRange()}
              >
                範囲解析
              </button>
            </div>
            {range && (
              <SweepFields
                range={range}
                set={(r) => {
                  if (r.axis !== range.axis && invalid?.key === r.axis)
                    edit({ ...draft, [r.axis]: current.design[r.axis] });
                  changeRange(r);
                }}
                draft={
                  invalid?.key === "rpm" ||
                  invalid?.key === "speed" ||
                  invalid?.key === "pitch"
                    ? { ...draft, [invalid.key]: current.design[invalid.key] }
                    : draft
                }
              />
            )}
            <DriveFields
              d={draft}
              reference={current.design}
              set={(drive) => {
                if (drive && range?.axis === "rpm")
                  changeRange(defaultRange(draft, "speed", range.count));
                edit({
                  ...draft,
                  drive,
                  rpm: drive ? current.design.rpm : +draft.rpm.toPrecision(7),
                });
              }}
            />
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
          {range ? "固定する条件" : "運転条件"}
        </h2>
        <div className="inputs operatingInputs">
          {range?.axis !== "speed" && field("speed", "飛行速度", "m/s")}
          {!draft.drive &&
            range?.axis !== "rpm" &&
            field("rpm", "回転数", "rpm")}
          {performance &&
            range?.axis !== "pitch" &&
            field("pitch", "取付角の増分", "°")}
        </div>
        <Atmosphere
          key={current.id + ":" + performance}
          draft={draft}
          edit={edit}
          invalid={invalid}
        />
      </div>
      {!performance && tab && (
        <div hidden={!wing}>
          {draft.method === "NAL" ? (
            <>
              <h2>FX63-137</h2>
              <p>
                NAL 付録Bでは、全翼に FX63-137 を使用し、迎角 0°
                で設計します。翼型や設計 Cl
                を指定するには「基本条件」で設計手法を変更してください。
              </p>
            </>
          ) : (
            <Suspense fallback={<p role="status">翼型を読み込み中…</p>}>
              <Sections design={draft} update={edit} choose={choose} />
            </Suspense>
          )}
        </div>
      )}
    </fieldset>
  );
}
