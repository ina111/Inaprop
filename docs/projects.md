# 設計案の保存と CLI

## ブラウザで保存する

設計案と直近の有効な解析条件は同じブラウザに自動保存されます。グラフの選択位置は保存されません。端末を移るときや複数の解析条件を残すときは、条件ごとにファイルを保存します。

| 目的 | 操作 |
| --- | --- |
| 編集を再開する | 「ファイル」→「ファイルに保存」。現在の 1 案の設計条件、翼型、回転方向、解析条件を `.inaprop.json` に保存 |
| 別案として取り込む | 「ファイル」→「ファイルを開く」。上限 16 MiB。読み込んだ条件で再計算 |
| 設計結果と断面分布を残す | 「設計」→「ファイル」→「CSV 出力」 |
| 性能曲線を残す | 「性能解析」→「曲線 CSV」。環境を横軸にすると気象条件の列も追加 |
| 選択条件の断面分布を残す | 「設計点と解析点を表で比較」を開き、「選択条件」の行から CSV を出力 |

## CLI で計算する

[起動準備](../ReadMe.md#起動)後、リポジトリのルートで実行します。初回と Rust 更新後は `bun run wasm` で計算コアを生成します。

```sh
bun run inaprop init human > human.inaprop.json
bun run inaprop init haps > haps.inaprop.json
bun run inaprop schema > schema.json
bun run inaprop run human.inaprop.json
bun run inaprop run haps.inaprop.json --full > results.json
```

`run` は結果を JSON で標準出力に書きます。`--full` で断面配列 `points` を含めます。ファイル名に `-` を指定すると標準入力から読みます。

### 同じ翼を 100〜140 rpm で評価する

上で作成した `human.inaprop.json` の解析範囲を jq で指定し、別案として保存します。

```sh
jq '.view="analysis" |
  .analysis.range={axis:"rpm",lower:"100",upper:"140",count:5}' human.inaprop.json > rpm.inaprop.json
bun run inaprop run rpm.inaprop.json | jq '.range.values[] | {x,thrust,power,efficiency,limited,error}'
```

## プロジェクトファイルの形式

Web 版と CLI は共通の `.inaprop.json` を使います。`format` は `"inaprop"`、`version` は数値の `2` で固定です。全項目の型と必須条件は `bun run inaprop schema` で確認できます。

| 項目 | 役割 |
| --- | --- |
| `name`、`clockwise` | 設計案名と回転方向。正面から見て時計回りなら `true` |
| `design` | 翼形状を決める設計条件。原田法で翼型表を使うとき、`optimizeCl: true` で循環に応じて Cl を自動選択 |
| `analysis` | 設計した翼を固定して評価する条件。任意指定。速度や回転数は `design` から独立 |
| `view` | Web 版で開く画面。`"design"` は設計、`"analysis"` は性能解析。後者には `analysis` が必須 |

### 性能曲線の指定

`analysis.range` に横軸 `axis`、下限 `lower`、上限 `upper`、評価点数 `count` を指定します。上下限は文字列、点数は 5、9、17、33、65、129 のいずれかの整数です。

| `range.axis` | 単位・条件 |
| --- | --- |
| `speed`、`rpm`、`pitch` | 対気速度 m/s、回転数 rpm、取付角増分 °。`analysis.drive` がある場合は `rpm` を選べません。 |
| `temperature`、`humidity`、`altitude` | 気温 °C、相対湿度 %、飛行高度 m。[固定する気象条件](README.md#飛行環境の影響を比べる)を参照。 |

`weather` があり `directAir` が false のときに気象値から密度（kg/m³）と動粘性係数（m²/s）を求めます。環境を横軸にするとこの設定にかかわらず再計算します。現地気圧は hPa、長さは m、断面配列の角度は rad です。

CLI は指定した点数で計算します。`analysis` に `range` を指定しない場合は、その運転条件だけを評価します。Web 版の性能解析は常に曲線を表示し、範囲を省略すると保存速度を中心に表示します。点数は通常 129、駆動条件から回転数を解く場合は 33 に自動設定します。

### 結果とエラー

`range.values` の各要素に横軸の値 `x`、推力 `thrust`（N）、軸動力 `power`（W）、トルク `torque`（N·m）、効率 `efficiency`（%）などが入ります。推力が負、または軸動力が 0 以下のとき、効率は `null` です。

入力エラーなどで実行に失敗すると、標準エラーに JSON を出して終了コード 1 を返します。曲線の一部だけ解けない場合は各点の `error` を確認します。`limited` は翼型特性を制限した断面数、`extrapolated` は外挿した断面数です。

## AI に依頼する例

[Codex 用スキル](../.agents/skills/inaprop/SKILL.md)を同梱しています。

> $inaprop で human.inaprop.json の翼形状を固定し、100〜140 rpm で推力 20 N 以上の条件の効率を比較して。翼型データの制限と計算できない条件を示し、解析条件を別ファイルに保存して。
