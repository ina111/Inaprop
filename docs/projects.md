# プロジェクトの保存と AI 連携

## ブラウザで設計を引き継ぐ

同じブラウザには設計案ごとに直近の解析条件が自動保存されます。端末を移るときや、複数の条件を残したいときは「ファイル」を開きます。

| 目的 | 操作 |
| --- | --- |
| 後で編集する | 「ファイルに保存」で現在の 1 案を `.inaprop.json` に保存します。翼型、回転方向、性能解析、ロバスト設計の条件を含みます。 |
| 別の端末で再開する | 「ファイルを開く」で別案として追加し、現在の計算コアで再計算します。上限は 16 MiB です。 |
| 数値を記録する | 設計・単点は「CSV 出力」、範囲解析は「曲線 CSV」、ロバスト設計は「評価 CSV」を使います。 |

探索結果、比較する案の組み合わせ、CAD 出力設定は保存されません。採用した形状は「別案として保存」してから書き出してください。

## CLI で使う

[起動準備](../ReadMe.md#起動)のあと、リポジトリのルートで実行する。初回と Rust 更新時には `bun run wasm` が必要。ブラウザや API キーは不要。

```sh
bun run inaprop init human > human.inaprop.json
bun run inaprop init haps > haps.inaprop.json
bun run inaprop schema > schema.json
bun run inaprop run human.inaprop.json
bun run inaprop run haps.inaprop.json --full > results.json
```

`run` は設計を計算し、analysis があれば固定形状で性能も求める。標準出力は JSON、ファイル名に `-` を指定すると標準入力を読む。エラー時は標準エラーに JSON を出して終了コード 1。範囲解析で一部の点が解けない場合はその点の error を確認する。`--full` は断面ごとの点列、ロバスト設計では各候補の各評価点を含める。

### 必要推力を揃えて再設計する例

```sh
bun run inaprop init human --mission > flight.inaprop.json
bun run inaprop optimize flight.inaprop.json work --full
```

HAPS は `human` を `haps` に変更。 `study.mission` の radius と rpm は基準からの変更幅（±%）、diameterLimit は直径上限（m）。全行に正の demand（N）を指定する。優先指標は `work` で軸仕事最小、`floor` で軸動力余裕最大。各点の margin と availablePower は W。

### 回転数だけを変える例

以下の加工例は jq を使う。ブラウザから出力した設計だけのファイルにも適用できる。

```sh
jq '.view="analysis" | .analysis=(.design | {speed,rpm,pitch,narrowBucket,cd90,rho,nu,directAir} + (if .weather then {weather} else {} end)) |
  .analysis.range={axis:"rpm",lower:"100",upper:"140",count:5}' human.inaprop.json > rpm.inaprop.json
bun run inaprop run rpm.inaprop.json | jq '.range.values[] | {rpm,thrust,power,efficiency,limited}'
```

- ブラウザのロバスト設計は必要推力からの再設計に統一。旧ファイルでは再設計の設定を優先し、微調整しかない場合は飛行区間を引き継ぐ。回転数一定の場合は設計軸動力を供給上限に使う。空欄の必要推力は入力が必要。ロバスト設計で保存すると再設計条件が `study` になり、旧条件は `alternateStudy` に残る。CLI は従来どおり `study` を使う。
- design が基準形状を決める。analysis と study は個別に条件を持ち、設計点を変更しても自動追従しない。analysis.range の軸は speed、rpm、pitch のいずれか。上下限は文字列で、点数は 5、9、17、33。駆動特性がある場合は回転数が計算結果になる。
- 長さ m、速度 m/s、取付角増分 °、回転数 rpm、推力 N、動力 W、トルク N·m、効率 %、密度 kg/m³、動粘性係数 m²/s。断面点列の角度は rad。weather があり directAir が false のときは気象条件から物性値を更新する。
- limited は翼型特性の制限、extrapolated は外挿のある断面数。効率が null の点にも注意する。

### 選んだ候補をブラウザへ戻す例

```sh
jq '.study.stages[].demand=16 | .study.drag=10' human.inaprop.json > mission.inaprop.json
bun run inaprop optimize mission.inaprop.json floor > search.json
jq -e '.bestProject // empty' search.json > candidate.inaprop.json && bun run inaprop run candidate.inaprop.json
```

`study.levels` は各軸の点数（3、5、9）。ブラウザと CLI の `--mission` の初期値は 3。CLI の通常の `init` は 5、既存の study に指定がない場合は 3 を使う。16 N と抗力係数増加 10% は説明用。CLI で study がない場合は設計速度の 90%、100%、110% を各1分で比較する。CLI の微調整では未指定の推力は不足を判定しない。探索条件は[ロバスト設計の説明](README.md#ロバスト設計)を参照。

| 目的 | 選び方 |
| --- | --- |
| efficiency（既定） | 総合効率 mean が最大 |
| floor | 全必須区間に必要推力を設定した場合は最小推力余裕 N、それ以外は最低効率 % が最大 |
| work | 軸仕事 energy（Wh）が最小。全必須区間に必要推力が必要 |

bestIndex は candidates の 0 始まりの添字。0 は基準案。適合案がない場合は bestIndex と bestProject が null になり、上の jq は失敗する。成功時は candidate.inaprop.json を開ける。探索した離散候補内での比較であり、実機の性能保証はない。

## AI への依頼例

リポジトリに [Codex 用スキル](../.agents/skills/inaprop/SKILL.md)を同梱。CLI を実行できるほかのエージェントでもこのページを渡して使える。アプリから AI サービスへの自動送信は行わない。

> $inaprop で human.inaprop.json を読み、翼形状を固定したまま 100〜140 rpm を9点で評価して。推力が 20 N 以上の点で効率を比較し、翼型データの制限も示して。元案を残して範囲解析を別ファイルに保存して。
