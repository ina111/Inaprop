import { ChevronDown } from "lucide-react";
import type { CalculatedCase } from "../model";
import type { Axis } from "../solver/range";
import { pedalLoad } from "./performance";

export function HumanPowerGuide({
  item,
  axis,
}: {
  item: CalculatedCase;
  axis?: Axis;
}) {
  const { design, result } = item;
  const drive = design.drive;
  if (drive?.kind === "motor") return null;
  const pedal = pedalLoad(item);
  return (
    <>
      {pedal && (
        <div className="pedalLoad">
          <b>ペダル出力 {pedal.power.toFixed(1)} W</b>
          <span>ケイデンス {pedal.cadence.toFixed(1)} rpm</span>
          <span>平均クランクトルク {pedal.torque.toFixed(1)} N·m</span>
        </div>
      )}
      <details className="humanGuide">
        <summary>
          人力飛行機で確認すること
          <ChevronDown size={14} />
        </summary>
        <ol>
          <li>
            <b>巡航中に漕ぎ続けられるか</b>　
            {pedal && drive?.kind === "human" ? (
              <>
                伝達効率 {drive.efficiency}% でプロペラ軸に{" "}
                {result.power.toFixed(1)} W を届けるには、ペダル側で{" "}
                {pedal.power.toFixed(1)} W が必要です。
                同じ出力でもケイデンスが低いほど大きなクランクトルクが必要です。
              </>
            ) : (
              <>
                「駆動条件」で「人力特性」を選び、変速比と伝達効率を入力します。プロペラの回転数は、ペダルの回転数に変速比を掛けた値です。
              </>
            )}
            初期の出力表は例です。搭乗姿勢と目標飛行時間に合わせて測ったケイデンス別の持続出力を使います。
          </li>
          <li>
            <b>離陸後に加速できるか</b>　
            離陸直後から巡航までの対気速度を指定し、推力と全機抗力の差を追います。水平に加速するには推力が抗力を上回る必要があります。短時間の出力と巡航の持続出力は別々に試します。静止推力や離陸距離はこの解析では求められません。
          </li>
          <li>
            {axis === "pitch" ? (
              <>
                <b>取付角をどう決めるか</b>
                　固定ピッチ機では飛行中に取付角を変えられません。グラフで候補の角度を選び、「変化させる条件」を「飛行速度」に切り替えます。同じ角度で低速と巡航の両方を確認します。
              </>
            ) : (
              <>
                <b>変速比をどう決めるか</b>
                　目標のプロペラ回転数を、搭乗者が維持できるケイデンスで割ります。変速比を変えたら「人力特性」で運転点を求め直し、推力も比べます。
              </>
            )}
          </li>
          <li>
            <b>翼型データをどこまで使えるか</b>　
            {result.limited > 0
              ? "選択中の条件では翼型データの制限や外挿があります。効率の小さな差だけで候補を決めず、"
              : ""}
            「半径方向の分布」で迎角を、「詳細グラフ」でレイノルズ数（Re）を確認します。
            {design.polar || design.method === "NAL"
              ? "低速時も翼型表の範囲に収まるか確認してください。"
              : "近似式の揚力係数の上限だけでは失速を判定できません。使用する翼型の実測値と比べてください。"}
          </li>
        </ol>
      </details>
    </>
  );
}
