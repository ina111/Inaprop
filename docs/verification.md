# 計算の検証状況

**NAL TR-1071 の設計例は掲載精度で再現できました。実機性能の予測精度は未確立です。** 17 m/s、前進率 1.52 の例では、付録 B の推進効率は 89.20 %、BEM は 89.17 %、風洞試験は 84.7 % です。風洞模型は翼端を切断しており、設計時と半径が異なります。[比較条件と計算値](../validation/reports/theory.md#既存のbemに対する意味)

## どこまで確認できたか

| 対象 | 確認結果と限界 |
| --- | --- |
| [NAL の理論値](../validation/reports/theory.md) | 表 2 の全 21 断面で翼弦長と取付角が掲載桁まで一致。図から読み取った効率 87 点の平均絶対誤差は 0.153 ポイントです。 |
| [設計点の再解析](../validation/reports/physics.md) | 標準条件では原田・Larrabee・Adkins & Liebeck の 3 手法で推力・動力の差が 1 % 以内でした。Adkins 論文の表 1 の取付角を使った性能再現は未解決です。 |
| [原田法の翼根](../validation/reports/harada.md)・[後流](../validation/reports/nal.md#原田法の後流) | 論文の翼弦・効率と照合しました。試験翼で後流の計算を細かくしたときの推力・動力の変化は各 0.05 % 未満です。誘導速度の独立検証は未実施です。 |
| [NAL 風洞試験](../validation/reports/nal.md#風洞試験の結果)・[UIUC 風洞試験](../validation/reports/physics.md#uiuc風洞データ) | NAL の 64 点では平均して推力を過大、トルクを過小に予測しました。UIUC の 33 点では既定の翼型係数で 16 点の推力符号が実測と異なります。 |
| [失速域](../validation/reports/nal.md#失速域の扱い) | FX63-137 の表を制限した試験で、Viterna 外挿は正ピッチ側の誤差を減らし、負側の動力誤差を増やしました。深い失速域の実測精度は未検証です。 |

静止推力と逆流は適用範囲外です。翼型表、駆動特性、CAD の前提と限界は[入力データと評価方法](../validation/reports/methods.md)にまとめています。

## 実装の回帰検査

- [保存と CLI](../tests/projects.spec.ts) は 125 rpm で取付角を変え、保存・再読込後の曲線 CSV と CLI 出力を全評価点で照合します。
- [性能曲線](../tests/range.spec.ts) は気温・湿度・高度の切り替え、物性値、CSV、負の推力・動力の表示を検査します。
- [翼型](../validation/airfoils.mjs)と [CAD](../validation/cad.mjs) は組み込み翼型の計算、メッシュの閉じ方、STEP の再読込を検査します。構造強度や加工公差は対象外です。

## 再実行

[起動準備](../ReadMe.md#起動)後、リポジトリのルートで実行します。

- `bun run validate:theory --check` は原著との比較に加え、[保存済みの 225 点](../validation/reports/theory.csv)からの変化を検査します。
- `bun run validate:physics --strict` は 21 項目中 19 項目が合格です。UIUC の 4014 rpm と 6020 rpm で推力符号の不一致が残り、終了コード 1 を返します。`--plot` は図と CSV を更新する場合に使います。

[通常の開発・画面テスト](development.md#検証の選び方) · [旧 C# 版との比較](../validation/reports/validation.md) · [修正前の検証](../validation/reports/physics-baseline.md)
