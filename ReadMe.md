# Inaprop

人力飛行機や HAPS 向けの低レイノルズ数プロペラを設計し、同じ翼を異なる飛行条件で評価するツールです。ブラウザと CLI は Rust の計算コアを WebAssembly で実行します。計算サーバーは不要です。

**初めて使う方へ**　画面の推力や効率は、指定した条件での推定値です。実機では翼の仕上がりや空気の流れによって変わります。[計算結果の読み方](docs/README.md#計算と実機の違い)

## 公開版

[Inaprop をブラウザで開く](https://inaprop.ina111.org/)

`master` への push で [GitHub Actions](https://github.com/ina111/Inaprop/actions/workflows/pages.yml) がビルドし、`dist/` を GitHub Pages に公開します。独自ドメインは [ina111.org の Cloudflare Worker](https://github.com/ina111/ina111.org/blob/main/worker.js) が [Pages](https://ina111.github.io/Inaprop/) から配信します。Pages 側のカスタムドメインは空欄にしてください。

## 起動

Bun、Node.js、Rust（rustup）を用意し、リポジトリのルートで実行します。

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-pack --locked
bun install --frozen-lockfile
bun run dev
```

ターミナルに表示されるローカル URL を開きます。起動時に Wasm を生成します。開発中に Rust を変更した場合は `bun run wasm` を実行して再読み込みしてください。`bun run build` で静的配信用の `dist/` を生成します。配信対象はこのディレクトリだけです。

## ガイド

- [使い方](docs/README.md)　人力飛行機の例で設計、性能解析、比較、CAD 出力を試す
- [保存と CLI](docs/projects.md)　設計を別の端末に移す、AI と連携する
- [計算の検証](docs/verification.md)　論文の理論値や風洞試験と照らし合わせる
- [開発](docs/development.md)　実装を変更してテストする

## ライセンス

Copyright (c) 2013 Inagawa Takahiro. MIT License. [旧版のライセンスと注意事項](legacy/winforms/ReadMe.md)を参照してください。
