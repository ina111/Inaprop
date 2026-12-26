import { CloudSun, ChevronDown } from "lucide-react";
import { NumberField } from "../components/ui/NumberField";
import { Button } from "../components/ui/button";
import { initial, haps, nalExample, type Weather } from "../model";
import type { Workspace } from "../app/useWorkspace";
import { conditions, deriveAir, standard } from "./weather";
type Props = Pick<Workspace["sidebar"]["form"], "draft" | "edit" | "invalid">;
export function Atmosphere({ draft: d, edit, invalid }: Props) {
  const preset = [initial, haps, nalExample].find(
    (p) => p.rho === d.rho && p.nu === d.nu,
  );
  const direct = d.directAir || (!d.weather && !preset);
  const w = d.weather ?? standard(preset === haps ? 20000 : 0);
  const values = conditions(w);
  function update(weather: Weather) {
    const air = deriveAir(weather);
    edit({ ...d, weather, directAir: false, ...("message" in air ? {} : air) });
  }
  function field(key: keyof Weather, label: string, unit: string) {
    return (
      <NumberField
        label={label}
        unit={unit}
        invalid={invalid?.key === key}
        value={values[key]}
        change={(n) =>
          update(
            key === "altitude"
              ? { ...w, altitude: n, temperature: null, pressure: null }
              : { ...w, [key]: n },
          )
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
        invalid={invalid?.key === key}
        change={(n) =>
          edit({
            ...d,
            weather: invalidWeather ? undefined : w,
            directAir: true,
            [key]: n,
          })
        }
      />
    );
  }
  const invalidWeather = !direct && !!d.weather && "message" in deriveAir(w);
  return (
    <section className="atmosphere">
      <h2>
        <CloudSun />
        飛行環境
        <small>
          {direct
            ? "物性を直接指定"
            : d.weather
              ? "気象条件から算出"
              : preset === initial
                ? "地上・既定値"
                : "NAL 規定値"}
        </small>
      </h2>
      <div className="airPresets">
        <Button size="sm" variant="outline" onClick={() => update(standard(0))}>
          地上
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => update(standard(20000))}
        >
          高度 20 km
        </Button>
      </div>
      {direct ? (
        <p>
          密度と動粘性係数を直接指定中です。
          <button type="button" onClick={() => update(w)}>
            気象条件から計算する
          </button>
        </p>
      ) : (
        <>
          <div className="inputs">
            {field("altitude", "飛行高度", "m")}
            {field("temperature", "気温", "°C")}
            {field("humidity", "相対湿度", "%")}
            {field("pressure", "現地気圧", "hPa")}
          </div>
          <p>
            高度を変えると気温・気圧を標準大気に戻します。
            {!d.weather && "編集するまで元の物性値を保持します。"}
          </p>
        </>
      )}
      <details className="airDetails" open={direct}>
        <summary>
          詳細・物性値の直接入力
          <ChevronDown />
        </summary>
        <div className="manualAir">
          {manual("rho", "空気密度", "kg/m³")}
          {manual("nu", "動粘性係数", "m²/s")}
        </div>
        <p>
          物性値を編集すると直接指定に切り替わります。気象条件からの計算では湿度を密度に反映し、粘度は乾燥空気で近似します。
        </p>
        <div className="airPresets">
          {[initial, haps].map((p, i) => (
            <Button
              key={i}
              variant="outline"
              size="sm"
              onClick={() =>
                edit({
                  ...d,
                  weather: undefined,
                  directAir: false,
                  rho: p.rho,
                  nu: p.nu,
                })
              }
            >
              {i ? "20 km（NAL）" : "地上・既定値"}
            </Button>
          ))}
        </div>
      </details>
      {!invalidWeather && Number.isFinite(d.rho) && Number.isFinite(d.nu) && (
        <div className="airReadout">
          <span>ρ {d.rho.toFixed(5)} kg/m³</span>
          <span>ν {d.nu.toExponential(4)} m²/s</span>
        </div>
      )}
    </section>
  );
}
