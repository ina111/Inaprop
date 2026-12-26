import { NumberField } from "../components/ui/NumberField";
import type { Design } from "../model";
import { hasFX } from "../preview/profile";

export function ShapeSettings({
  design: d,
  update,
}: {
  design: Design;
  update: (v: Design) => void;
}) {
  const { spar, secondary } = d.smooth!;
  const set = (v: Design["smooth"]) =>
    update({ ...d, smooth: { ...d.smooth, ...v } });
  return (
    <div className="shapeSettings">
      <p>翼弦と取付角をスプラインで整え、指定動力で効率を比較します。</p>
      <label className="check">
        <input
          type="checkbox"
          checked={!!spar}
          onChange={(e) =>
            set({
              spar: e.target.checked
                ? { diameter: 30, allowance: 1, position: 30, end: 40 }
                : undefined,
            })
          }
        />
        桁を考慮
      </label>
      {spar && (
        <>
          <div className="dimensionRows">
            <NumberField
              label="桁外径"
              unit="mm"
              value={spar.diameter}
              change={(diameter) => set({ spar: { ...spar, diameter } })}
            />
            <NumberField
              label="外皮・余裕（片側）"
              unit="mm"
              value={spar.allowance}
              change={(allowance) => set({ spar: { ...spar, allowance } })}
            />
            <NumberField
              label="前縁からの位置"
              unit="% c"
              value={spar.position}
              change={(position) => set({ spar: { ...spar, position } })}
            />
            <NumberField
              label="ハブ端からの範囲"
              unit="%"
              value={spar.end}
              change={(end) => set({ spar: { ...spar, end } })}
            />
          </div>
          <p>
            円筒桁の中心を各断面の厚みの中央に揃えます。ハブ端から翼端までが100%です。
            {!d.catalogThickness && !hasFX(d) && "近似形状での評価です。"}
            強度は未評価です。
          </p>
        </>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={secondary !== undefined}
          onChange={(e) =>
            set({
              secondary: e.target.checked
                ? +(d.speed * 0.9).toPrecision(5)
                : undefined,
            })
          }
        />
        別の飛行速度も評価
      </label>
      {secondary !== undefined && (
        <>
          <div className="dimensionRows">
            <NumberField
              label="第2速度"
              unit="m/s"
              value={secondary}
              change={(secondary) => set({ secondary })}
            />
          </div>
          <p>
            回転数と取付角を固定し、2速度の平均効率を比較します。動力指定は設計点のみです。
          </p>
        </>
      )}
    </div>
  );
}
