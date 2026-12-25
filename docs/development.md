# 開発ガイド

コマンドはリポジトリのルートで実行します。[セットアップ](../ReadMe.md#起動)後、`bun run dev` で起動します。旧版の .NET 環境は不要です。

## 入力から表示まで

1. `web/src/design/DesignForm.tsx` と `Sections.tsx` が編集中の入力を更新します。入力と計算済みの設計案は `app/useWorkspace.ts` で区別します。
2. `solver/useSolver.ts` が計算ごとに Worker を起動します。`solver/protocol.ts` が要求と応答の型を定義し、`solver/worker.ts` が Wasm の初期化と JSON 変換を担当します。中止時は Worker を終了します。
3. `core/src/lib.rs` が JSON を受け取り、`core/src/solver/mod.rs` が入力の検査と手法の選択を行います。各手法は同じ断面データに計算結果を書き込みます。内部の角度はラジアン、UI の取付角増分は度です。
4. 設計計算が成功したら入力と結果を一緒に保存します。性能解析では元の設計案を保持し、解析結果を別に表示します。`app/useCases.ts` が localStorage の読み書きを行います。現在のキーは `inaprop.designs.v3` です。v1・v2 からは入力のみ移行し、古い計算結果を破棄します。旧FX63-137のプリセットは付録表A1を反映したものに更新します。

## 変更箇所の目安

| 作業 | 主なファイル |
| --- | --- |
| 手法を追加 | `core/src/solver/` に実装を追加し、`mod.rs` の分岐と `web/src/model.ts` の手法一覧を更新 |
| 翼型の扱いを変更 | `sections.rs` の断面補間、`polar.rs` の揚抗力補間、`design/PolarInput.tsx` と `design/Sections.tsx` の入力欄 |
| 分布の表示項目を追加 | `results/Charts.tsx` のグラフ・表共通の項目定義。CSV の列は `results/csv.ts` |
| 3D 形状を変更 | `preview/scene.ts` の形状と照明。操作と描画の開始・終了は `preview/Preview.tsx` |
| 画面を変更 | `app/App.tsx` が画面の枠組み、`components/ui/` が共通 UI、`styles/` が機能別のスタイル。読み込み順は `style.css` |

## 動作確認

- `bun run validate:theory --check` は[付録Bの数値例と理論曲線](theory.md)を検査します。通常の `bun run check` にも含まれます。
- Rust だけなら `bun run test` で [計算テスト](../core/tests/design.rs)を実行します。
- `bun run validate:physics --plot` は Wasm で[文献・風洞データとの比較](physics.md)を実行し、図を再生成します。
- `bun run check` は Rust とブラウザ版をまとめて検査します。Rust を変更して開発サーバーに反映するときは `bun run wasm` を実行してページを再読み込みします。
- `bun run test:e2e` は本番ビルドを生成し、ポート 5199 でプレビューを起動します。デスクトップとスマホ幅の操作、保存済み設計案の復元を確認します。

`core/pkg/`、`core/target/`、`dist/` は生成物です。静的配信に使うのは `dist/` だけです。旧版のプロジェクト一式は `legacy/winforms/` に保管しており、現行のビルドには含みません。
