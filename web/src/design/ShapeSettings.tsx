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
    <>
      <p>翼弦と取付角をスプラインで整え、指定動力で効率を比較します。</p>
      <label className="check">
        <input
          type="checkbox"
          checked={!!spar}
          onChange={(e) =>
            set({
              spar: e.target.checked
                ? { height: 20, position: 30, end: 35 }
                : undefined,
            })
          }
        />
        桁に必要な厚みを確保
      </label>
      {spar && (
        <>
          <div className="inputs">
            <NumberField
              label="必要な翼厚"
              unit="mm"
              value={spar.height}
              change={(height) => set({ spar: { ...spar, height } })}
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
            桁の高さに外皮と余裕を含めてください。ハブ端から翼端までの指定割合で、翼弦に垂直な厚みを確保します。
            {!d.catalogThickness && !hasFX(d) && "近似形状での評価です。"}
            桁の幅・強度は未評価です。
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
          <NumberField
            label="第2速度"
            unit="m/s"
            value={secondary}
            change={(secondary) => set({ secondary })}
          />
          <p>
            同じ回転数と取付角で、2速度の平均推進効率を比較します。指定動力は設計点に適用します。
          </p>
        </>
      )}
    </>
  );
}
