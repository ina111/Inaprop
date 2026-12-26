# 開発概要

Web 版（React・TypeScript）と CLI（Bun）は、Rust で実装した計算コアを WebAssembly で共有します。設計では翼形状を求め、性能解析ではその形状を固定して運転条件や飛行環境を変えます。

## コードの構成

| 対象 | 主な変更先 |
| --- | --- |
| 画面・設計案の管理 | [アプリ構成](../web/src/app/) · [型と初期値](../web/src/model.ts) · [入力画面](../web/src/design/) |
| 空力計算・飛行環境 | [設計と性能解析](../core/src/solver/) · [大気モデル](../core/src/air.rs) |
| 性能曲線・結果表示 | [解析条件](../web/src/solver/range.ts) · [グラフと CSV](../web/src/results/) |
| 3D・CAD | [プレビュー](../web/src/preview/) · [形状出力](../web/src/cad/) |
| 保存・CLI | [ファイル形式](../web/src/project.ts) · [CLI](../cli/inaprop.mjs) |

## 検証の選び方

[起動準備](../ReadMe.md#起動)後、リポジトリのルートで実行します。

- `bun run check` で Rust のテスト、型検査、ビルド、計算結果と CLI の回帰検査を実行します。
- 画面や保存処理を変更したら `bun run test:e2e` でブラウザ操作を確認します。初回は `bun run playwright install chromium` が必要です。

理論値や風洞試験との比較は[計算の検証](verification.md)を参照してください。

## ビルドと公開

`bun run dev` は起動時に Wasm を生成します。開発中に Rust を変更したら `bun run wasm` を実行し、ブラウザを再読み込みしてください。

`master` への push で [GitHub Actions](https://github.com/ina111/Inaprop/actions/workflows/pages.yml) が `bun run build` を実行し、`dist/` だけを [GitHub Pages](https://ina111.github.io/Inaprop/) に公開します。[本番サイト](https://inaprop.ina111.org/) は [Cloudflare Worker](https://github.com/ina111/ina111.org/blob/main/worker.js) が Pages から配信するため、Pages 側のカスタムドメインは空欄にします。
