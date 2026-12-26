# プロジェクトの保存と AI 連携

## ブラウザで設計を引き継ぐ

1. 「ファイル」→「ファイルに保存」で、現在の設計案を `.inaprop.json` に書き出す。比較画面では現在の1案が対象。
2. 別のブラウザでも「ファイル」→「ファイルを開く」で追加できる。入力形式と設計計算を確認してから登録し、同名の案には連番を付ける。
3. 同じブラウザ内では案ごとに直近の単点または範囲解析の条件も自動保存する。解析を何通りも残す場合は条件ごとにファイルを保存する。

ファイルには設計、翼型・ポーラ、回転方向、性能解析の運転条件・範囲、最適化の区間・制約・変動幅が入る。性能解析と最適化は設定済みのものが対象。読み込み時は保存時のタブを開き、現在の計算コアで再計算する。最適化は基準案を再評価し、変更案の探索は「候補を探索」で再実行する。選んだ形状を残すには先に「別案として保存」を使う。

計算値の履歴、グラフの選択位置、比較案の集合、CAD 出力設定は含まない。計算時点の数値は「ファイル」→「CSV 出力」で保存する。範囲解析では「曲線 CSV」、最適化では「評価 CSV」を使う。上限は1ファイル 16 MiB。ブラウザの保存領域には別途容量制限があり、保存エラーが表示された場合はファイルを手元に残す。

## CLI で使う

[起動準備](../ReadMe.md#起動)のあと、リポジトリのルートで実行する。初回と Rust 更新時には `bun run wasm` が必要。ブラウザや API キーは不要。

```sh
bun run inaprop init human > human.inaprop.json
bun run inaprop init haps > haps.inaprop.json
bun run inaprop schema > schema.json
bun run inaprop run human.inaprop.json
bun run inaprop run haps.inaprop.json --full > results.json
```

`run` は設計を計算し、analysis があれば固定形状で性能も求める。標準出力は JSON、ファイル名に `-` を指定すると標準入力を読む。エラー時は標準エラーに JSON を出して終了コード 1。範囲解析で一部の点が解けない場合はその点の error を確認する。`--full` は断面ごとの点列、最適化では各候補の各評価点を含める。

### 回転数だけを変える例

以下の加工例は jq を使う。ブラウザから出力した設計だけのファイルにも適用できる。

```sh
jq '.view="analysis" | .analysis=(.design | {speed,rpm,pitch,narrowBucket,cd90,rho,nu,directAir} + (if .weather then {weather} else {} end)) |
  .analysis.range={axis:"rpm",lower:"100",upper:"140",count:5}' human.inaprop.json > rpm.inaprop.json
bun run inaprop run rpm.inaprop.json | jq '.range.values[] | {rpm,thrust,power,efficiency,limited}'
```

- design が基準形状を決める。analysis と study は個別に条件を持ち、設計点を変更しても自動追従しない。analysis.range の軸は speed、rpm、pitch のいずれか。上下限は文字列で、点数は 5、9、17、33。駆動特性がある場合は回転数が計算結果になる。
- 長さ m、速度 m/s、取付角増分 °、回転数 rpm、推力 N、動力 W、トルク N·m、効率 %、密度 kg/m³、動粘性係数 m²/s。断面点列の角度は rad。weather があり directAir が false のときは気象条件から物性値を更新する。
- limited は翼型特性の制限、extrapolated は外挿のある断面数。効率が null の点にも注意する。

### 最適化した案をブラウザへ戻す例

```sh
jq '.study.stages[].demand=16 | .study.drag=10' human.inaprop.json > mission.inaprop.json
bun run inaprop optimize mission.inaprop.json floor > search.json
jq -e '.bestProject // empty' search.json > candidate.inaprop.json && bun run inaprop run candidate.inaprop.json
```

16 N と抗力係数増加 10% は説明用。study がない場合は設計速度の 90%、100%、110% を各1分で比較する。未指定の推力は不足を判定しない。探索条件は[最適化の説明](robust-design.md)を参照。

| 目的 | 選び方 |
| --- | --- |
| efficiency（既定） | 総合効率 mean が最大 |
| floor | 全必須区間に必要推力を設定した場合は最小推力余裕 N、それ以外は最低効率 % が最大 |
| work | 軸仕事 energy（Wh）が最小。全必須区間に必要推力が必要 |

bestIndex は candidates の 0 始まりの添字。0 は基準案。適合案がない場合は bestIndex と bestProject が null になり、上の jq は失敗する。成功時は candidate.inaprop.json を開ける。探索した離散候補内での比較であり、実機の性能保証はない。

## AI への依頼例

リポジトリに [Codex 用スキル](../.agents/skills/inaprop/SKILL.md)を同梱。CLI を実行できるほかのエージェントでもこのページを渡して使える。アプリから AI サービスへの自動送信は行わない。

> $inaprop で human.inaprop.json を読み、翼形状を固定したまま 100〜140 rpm を9点で評価して。推力が 20 N 以上の点で効率を比較し、翼型データの制限も示して。元案を残して範囲解析を別ファイルに保存して。
