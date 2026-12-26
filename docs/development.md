# 開発ガイド

[起動準備](../ReadMe.md#起動)を済ませ、リポジトリのルートから実行する。ブラウザ版は React・TypeScript・Vite+・Tailwind CSS・shadcn/ui・Three.js を使用する。旧版の [.NET プロジェクト](../legacy/winforms/) は現行ビルドに含まれない。

## 計算が画面に届くまで

1. [useWorkspace](../web/src/app/useWorkspace.ts) が表示モードと選択中の案を管理する。[useCalculation](../web/src/app/useCalculation.ts) は編集中の条件、直前の結果、検証、再計算、取り消しを扱う。入力が変わったら古い計算を中断し、成功した結果だけを確定する。
2. 単点は [useSolver](../web/src/solver/useSolver.ts)、範囲は [useCurve](../web/src/solver/useCurve.ts) が [Worker](../web/src/solver/worker.ts) に要求を送る。範囲解析では同じ Worker を使い、固定した設計断面を全点に渡す。
3. ブラウザと [CLI](../cli/inaprop.mjs) は [evaluate](../web/src/solver/evaluate.ts) を共有する。ここで桁による翼弦下限や形状補正を扱い、[Wasm の入口](../core/src/lib.rs) に JSON を渡す。[Rust 側](../core/src/solver/mod.rs) で入力検査、駆動条件の釣り合い、断面の生成または再利用、解法の選択、結果の検査を行う。
4. [useCases](../web/src/app/useCases.ts) が設計案の作成・更新・削除と localStorage への保存を行う。キーは `inaprop.designs.v3`。v1・v2 の入力は移行し、古い結果は破棄する。旧 FX63-137 の表も更新する。外部ファイルの版は独立しており、[project.ts](../web/src/project.ts) で検査する。

### 混同しやすいデータ

| データ | 意味 |
| --- | --- |
| `Case.design` と `Case.result` | 設計入力と、その条件で生成した形状・性能 |
| `Case.analysis` | 再開用の運転条件と任意の範囲。設計形状を上書きしない |
| `Request.analysis` | Rust に固定形状の再解析を指示する断面配列。省略すると設計計算になる |
| `Case.study` | ロバスト設計で使う飛行区間、制約、変動幅。探索結果は含まない |

取付角増分は度、計算した断面角は rad、推進効率は %。駆動特性を使うときは解いた回転数からトルク・前進率を求める。通常の断面数は 50。NAL では独自の 41 断面を使い、BEM で再解析する場合も元の格子を保つ。

### 翼型データの読み込み

[生成スクリプト](../validation/generate_airfoils.py)は断面形状と翼厚比を `airfoils.json`、Re 別の揚抗力表を `polars.json` に出力する。形状が必要な箇所では [outlines.ts](../web/src/design/outlines.ts) を参照する。全翼型のポーラを結合する [catalog.ts](../web/src/design/catalog.ts) は「翼型・断面」を初めて開くときに読み込む。計算とロバスト設計の Worker には選択中の表が入力に含まれる。

## 変更先の早見表

| 対象 | 主な変更先 |
| --- | --- |
| 設計法・翼型 | [Rust の解法](../core/src/solver/) と [型・手法一覧](../web/src/model.ts)、[プロジェクト形式](../web/src/project.ts)、[断面入力](../web/src/design/Sections.tsx) |
| 範囲解析と指標 | [評価点](../web/src/solver/range.ts)、[性能指標](../web/src/results/performance.ts)、[グラフ](../web/src/results/Sweep.tsx)、[CSV](../web/src/results/csv.ts) |
| ロバスト設計 | [計画・候補反映](../web/src/robust/plan.ts)、[評価とパレート判定](../web/src/robust/evaluatePlan.ts)、[順位](../web/src/robust/rank.ts)、[並列実行](../web/src/robust/useStudy.ts) |
| 候補の表示 | [候補一覧](../web/src/robust/Candidates.tsx)、[区間別結果](../web/src/robust/Breakdown.tsx)、[評価 CSV](../web/src/robust/csv.ts) |
| 3D と CAD | [共通の断面配置](../web/src/cad/geometry.ts)、[シーン](../web/src/preview/scene.ts)、[カメラ・描画・解放](../web/src/preview/viewer.ts)、[操作部](../web/src/preview/Preview.tsx) |
| 画面とスタイル | [画面構成](../web/src/app/App.tsx)、[結果の表示](../web/src/results/Results.tsx)、[共通 UI](../web/src/components/ui/)、[CSS 読み込み順](../web/src/style.css) |

## 検証の選び方

- 通常は `bun run check` を実行する。Rust の整形・Clippy・テスト、Wasm 生成、型検査、本番ビルド、NAL 理論値、ロバスト設計、CLI を確認する。Rust のみなら `bun run test`。開発中の Rust の変更は `bun run wasm` 後に再読み込みする。
- 画面と保存形式の変更後は `bun run test:e2e` を実行する。初回は `bun run playwright install chromium` が必要。ポート 5199 で本番ビルドを起動し、PC・スマホ操作、保存と復元、ブラウザの曲線 CSV と CLI 出力の一致を検査する。
- Wasm 生成後、翼型ライブラリは `bun validation/airfoils.mjs`、CAD は `bun validation/cad.mjs` で追加検査できる。
- [理論値・実測値の検証一覧](verification.md)には基準値の出典と既知の不一致を記載する。風洞データとの比較は通常の回帰検査と別に実行する。図を更新する場合のみ `bun run validate:physics --plot` を使う。

生成物は `core/pkg/`、`core/target/`、`dist/`。静的配信に使うのは `dist/` のみ。
