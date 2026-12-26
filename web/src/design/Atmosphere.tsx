import { CloudSun, LockKeyhole } from "lucide-react";
import { useRef } from "react";
import { NumberField } from "../components/ui/NumberField";
import { initial, haps, nalExample, type Weather, type Design } from "../model";
import type { Workspace } from "../app/useWorkspace";
import { conditions, deriveAir, standard } from "./weather";
import { environmental, referenceWeather, type Axis } from "../solver/range";
type Props = { axis?: Axis } & Pick<
  Workspace["sidebar"]["form"],
  "draft" | "edit" | "invalid"
>;
const modes = {
  altitude: "高度から",
  weather: "気象値から",
  direct: "物性値を直接",
};
type Mode = keyof typeof modes;
type Air = Pick<Design, "weather" | "directAir" | "rho" | "nu">;
export function Atmosphere({ draft: d, edit, invalid, axis }: Props) {
  const preset = [initial, haps, nalExample].find(
    (p) => p.rho === d.rho && p.nu === d.nu,
  );
  const w = referenceWeather(d);
  const values = conditions(w);
  const mode: Mode =
    d.directAir || (!d.weather && !preset)
      ? "direct"
      : w.temperature !== null || w.pressure !== null || w.humidity !== 0
        ? "weather"
        : "altitude";
  const saved = useRef<Partial<Record<Mode, Air>>>({});
  const bad =
    mode === "direct" ? !(d.rho > 0 && d.nu > 0) : "message" in deriveAir(w);
  function update(weather: Weather) {
    const air = deriveAir(weather);
    edit({ ...d, weather, directAir: false, ...("message" in air ? {} : air) });
  }
  function switchMode(next: Mode) {
    if (next === mode) return;
    if (!bad)
      saved.current[mode] = {
        weather: d.weather,
        directAir: d.directAir,
        rho: d.rho,
        nu: d.nu,
      };
    const prior = saved.current[next];
    if (prior) {
      edit({ ...d, ...prior });
      return;
    }
    const base = bad ? standard(0) : w;
    if (next === "direct") edit({ ...d, weather: base, directAir: true });
    else if (next === "weather") update(conditions(base));
    else update(standard(base.altitude));
  }
  function field(key: keyof Weather, label: string, unit: string) {
    return (
      <NumberField
        label={label}
        unit={unit}
        invalid={invalid?.key === key}
        value={values[key]}
        change={(n) =>
          update(key === "altitude" ? standard(n) : { ...values, [key]: n })
        }
      />
    );
  }
  function manual(key: "rho" | "nu", label: string, unit: string) {
    return (
      <NumberField
        label={label}
        unit={unit}
        value={d[key]}
        precision={8}
        invalid={invalid?.key === key}
        change={(n) => edit({ ...d, directAir: true, [key]: n })}
      />
    );
  }
  if (axis && environmental(axis))
    return (
      <section className="atmosphere">
        <h2>
          <CloudSun />
          飛行環境
        </h2>
        {axis === "altitude" ? (
          <p>
            標準大気を使い、高度に応じて気温と気圧を変えます。相対湿度は 0 %
            です。
          </p>
        ) : (
          <>
            <p>
              {axis === "temperature" ? "相対湿度" : "気温"}
              と現地気圧を固定します。
            </p>
            <div className="inputs">
              {axis === "temperature"
                ? field("humidity", "相対湿度", "%")
                : field("temperature", "気温", "°C")}
              {field("pressure", "現地気圧", "hPa")}
            </div>
          </>
        )}
        {(!d.weather || d.directAir) && (
          <p>
            設計時の物性値は使わず、各条件で空気密度と動粘性係数を計算します。
          </p>
        )}
      </section>
    );
  const fixed = !d.weather && preset && mode === "altitude";
  return (
    <section className="atmosphere">
      <h2>
        <CloudSun />
        飛行環境
      </h2>
      <div className="airModes" role="group" aria-label="空気物性の指定方法">
        {(Object.keys(modes) as Mode[]).map((m) => (
          <button
            type="button"
            key={m}
            aria-pressed={mode === m}
            onClick={() => switchMode(m)}
          >
            {modes[m]}
          </button>
        ))}
      </div>
      {mode === "altitude" ? (
        <>
          <p>高度を入力すると、気温と気圧が決まります。湿度は 0 % 固定です。</p>
          <div className="altRow">
            {field("altitude", "飛行高度", "m")}
            <button type="button" onClick={() => update(standard(0))}>
              地上
            </button>
            <button type="button" onClick={() => update(standard(20000))}>
              20 km
            </button>
          </div>
        </>
      ) : mode === "weather" ? (
        <>
          <p>3つの気象値を入力します。高度は使いません。</p>
          <div className="inputs">
            {field("temperature", "気温", "°C")}
            {field("humidity", "相対湿度", "%")}
            <div className="wide">
              {field("pressure", "現地気圧（海面更正前）", "hPa")}
            </div>
          </div>
        </>
      ) : (
        <>
          <p>この2値を計算に使います。高度・気象値は反映されません。</p>
          <div className="manualAir">
            {manual("rho", "空気密度", "kg/m³")}
            {manual("nu", "動粘性係数", "m²/s")}
          </div>
          <div className="referenceAir">
            規定値を入力
            {[initial, haps].map((p, i) => (
              <button
                type="button"
                key={i}
                onClick={() =>
                  edit({ ...d, directAir: true, rho: p.rho, nu: p.nu })
                }
              >
                {i ? "20 km（NAL）" : "地上"}
              </button>
            ))}
          </div>
        </>
      )}
      {mode !== "direct" && (
        <details className="airReadout">
          <summary>
            適用中の物性値 <small>ρ {Number(d.rho.toPrecision(5))}</small>
          </summary>
          <b>
            <LockKeyhole size={12} />
            {fixed
              ? preset === initial
                ? "地上の既定値"
                : "NAL 規定値"
              : "自動算出"}{" "}
            · 読み取り専用
          </b>
          {bad ? (
            <span>入力を確認してください</span>
          ) : (
            <dl>
              {mode === "altitude" && (
                <>
                  <dt>気温</dt>
                  <dd>{values.temperature} °C</dd>
                  <dt>現地気圧</dt>
                  <dd>{values.pressure} hPa</dd>
                </>
              )}
              <dt>空気密度 ρ</dt>
              <dd>{Number(d.rho.toPrecision(6))} kg/m³</dd>
              <dt>動粘性係数 ν</dt>
              <dd>{d.nu.toExponential(4)} m²/s</dd>
            </dl>
          )}
          {fixed && (
            <p>
              気温・気圧は参考値です。高度を編集するまで規定の密度と動粘性係数を使います。
            </p>
          )}
        </details>
      )}
    </section>
  );
}
