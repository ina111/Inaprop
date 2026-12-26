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
const AirfoilSettings = lazy(() =>
  import("./AirfoilSettings").then((m) => ({ default: m.AirfoilSettings })),
);
export function DesignForm({
  range,
  changeRange,
  current,
  draft,
  edit,
  invalid,
  performance,
}: Workspace["sidebar"]["form"]) {
  // Delay loading the polar library, then keep the airfoil editor mounted across tabs.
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
          {["基本条件", "翼型"].map((text, i) => (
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
                          }
                        : {
                            ...draft,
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
            <div className="designNotes">
              <p>
                <b>入力動力</b>
                はプロペラ軸での値です。人力の場合はペダル出力に伝達効率を掛けます。
              </p>
              <p>
                <b>ハブ半径</b>
                は回転中心から翼の空力計算を始める位置までの距離です。
              </p>
            </div>
          </>
        )}
        {performance && (
          <>
            <h2>
              <Activity />
              解析範囲
            </h2>
            {range && (
              <SweepFields range={range} set={changeRange} draft={draft} />
            )}
            <DriveFields
              d={draft}
              reference={current.design}
              set={(drive) => {
                if (drive && range?.axis === "rpm")
                  changeRange(defaultRange(draft));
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
          key={current.id + ":" + performance + ":" + range?.axis}
          axis={range?.axis}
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
              <AirfoilSettings design={draft} update={edit} />
            </Suspense>
          )}
        </div>
      )}
    </fieldset>
  );
}
