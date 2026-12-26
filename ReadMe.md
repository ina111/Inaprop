<h1 align="center">
  <img src="web/public/inaprop.svg" width="36" alt=""> Inaprop
</h1>

<p align="center">
  <a href="https://github.com/ina111/Inaprop/actions/workflows/pages.yml"><img src="https://github.com/ina111/Inaprop/actions/workflows/pages.yml/badge.svg?branch=master" alt="Deploy Inaprop"></a>
  <a href="legacy/winforms/ReadMe.md#copyright--license"><img src="https://img.shields.io/badge/license-MIT-3182ce" alt="MIT License"></a>
</p>

<p align="center">
  人力飛行機・HAPS 向けのプロペラ設計ツール<br>
  ブラウザで推力と効率を比較し、翼形状を STEP・STL で出力できます。
</p>

<p align="center">
  <strong><a href="https://inaprop.ina111.org/">Inaprop を開く</a></strong> ·
  <a href="docs/README.md">使い方</a> ·
  <a href="docs/projects.md">CLI</a> ·
  <a href="docs/verification.md">計算の検証</a> ·
  <a href="docs/development.md">開発</a>
</p>

[![人力飛行機のプロペラ設計画面。推力・軸動力・推進効率と、3D 形状・翼断面を表示](docs/inaprop.png)](https://inaprop.ina111.org/)

> **適用範囲**　低レイノルズ数域での前進飛行を想定し、静止推力と逆流は対象外です。
> 推力や効率は理論モデルに基づく数値計算の結果で、[実機の性能とは異なる場合があります](docs/verification.md)。

## 起動

ローカルで開発するには Bun、Node.js、Rust（rustup）が必要です。

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-pack --locked
bun install --frozen-lockfile
bun run dev
```

© 2013 Inagawa Takahiro
