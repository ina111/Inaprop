import { HumanPowerGuide } from "./HumanPowerGuide";
import { ChevronDown } from "lucide-react";
import type { CalculatedCase } from "../model";
import { environmental, type Axis } from "../solver/range";
import type { Metric } from "./Sweep";

export function PerformanceGuide({
  item,
  axis,
  metric,
}: {
  item: CalculatedCase;
  axis?: Axis;
  metric?: Metric;
}) {
  const { design, result } = item;
  const { thrust, power } = result;
  const reverse = thrust <= 0 || power <= 0;
  const fixedRpmSweep = axis === "speed" && !design.drive;
  return (
    <section
      className="performanceGuide"
      data-reverse={reverse}
      aria-label="性能の読み方"
    >
      <div>
        <b>プロペラ単体の性能</b>　全機抗力は計算に含みません。
      </div>
      {reverse ? (
        <div className="loadWarning">
          {thrust < 0 &&
            "推力が負で、プロペラが機体を減速させる向きに力を出しています。"}
          {thrust === 0 && "この条件で推力はゼロです。"}
          {power < 0 && "軸動力が負で、空気の流れが軸を駆動しています。"}
          {power === 0 && "軸動力はゼロです。"}
          {result.efficiency == null && "推進効率は表示できません。"}
        </div>
      ) : design.drive ? (
        <div>
          運転点で釣り合うのは駆動側の供給動力とプロペラの負荷です。水平飛行には推力と全機抗力の釣り合いも必要です。
        </div>
      ) : fixedRpmSweep && (metric === "power" || metric === "torque") ? (
        <div>
          回転数と取付角が一定のとき、速度が上がるとプロペラの迎角が小さくなり、軸動力と推力がともに下がることがあります。水平飛行に必要な動力が減ったとは限りません。
        </div>
      ) : metric === "efficiency" ? (
        <div>
          最高効率でも推力が足りるとは限りません。同じ飛行速度での全機抗力と比べてください。
        </div>
      ) : (
        <div>
          この速度での全機抗力が推力（{Number(thrust.toPrecision(5))}{" "}
          N）を超えると、水平飛行で速度を維持できません。
        </div>
      )}
      {axis && environmental(axis) && (
        <div>
          {axis === "altitude"
            ? "同じ対気速度で比較しています。高度による風の変化は含みません。"
            : "密度と動粘性係数の変化を反映しています。"}
          空気密度が下がると、同じ速度で水平飛行するために必要な主翼の揚力係数は大きくなります。機体側の抗力もその条件で見直してください。
        </div>
      )}
      <HumanPowerGuide item={item} axis={axis} />
      <details>
        <summary>
          水平飛行に必要な動力の求め方
          <ChevronDown size={14} />
        </summary>
        <ol>
          <li>
            その速度で揚力が機体重量と釣り合うときの全機抗力を、機体の空力データから求めます。
          </li>
          <li>
            プロペラの推力が全機抗力と釣り合うように回転数や取付角を調整します。駆動側がその回転数とトルクを出せるかも確認します。
          </li>
          <li>
            その条件の推進効率を使います。
            <br />
            <b>必要軸動力 [W] ＝ 全機抗力 [N] × 飛行速度 [m/s] ÷ 推進効率</b>
            （90% なら 0.90）
          </li>
        </ol>
        ペダルやモーター軸に必要な出力は、さらに伝達効率で割ります。
      </details>
    </section>
  );
}
