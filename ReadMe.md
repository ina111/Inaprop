# Inaprop

## ブラウザ版

低レイノルズ数域のプロペラを設計するための実験用アプリです。Rust の計算コアを WebAssembly に変換し、ブラウザの Web Worker で実行します。UI は TypeScript、React、Vite+、Tailwind CSS、shadcn/ui、Three.js で構成しています。計算サーバーは不要です。

## 計算の妥当性

[原論文・風洞試験との比較](docs/physics.md)で、設計式の不一致と性能解析のピッチ応答の欠落を確認しました。現行の計算値は実機の性能予測には使えません。検証は `bun run validate:physics` で再実行できます。

### 起動

Bun、Node.js、Rust（rustup）を用意し、リポジトリのルートで実行します。

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-pack --locked
bun install --frozen-lockfile
bun run dev
```

ターミナルに表示されるローカル URL を開きます。起動時に Wasm を生成します。開発中に Rust を変更した場合は `bun run wasm` を実行して再読み込みしてください。`bun run build` で静的配信用の `dist/` を生成します。配信対象はこのディレクトリだけです。

### 使い方

1. 「設計」で手法、動力、半径、回転数などを指定し、「設計を計算」を押します。スマホでは「設計条件を編集」から設定します。動粘性係数は m²/s です。
2. 「翼断面」で翼型係数や翼厚比を指定できます。両端は固定で、中間断面は位置の昇順で指定します。翼型名はラベルです。3D 表示は計算した翼弦長と取付角に模式的な断面とハブを組み合わせます。ドラッグで視点を変えられます。
3. 複製ボタンで現在の入力を別案にコピーし、条件を変えて再計算します。「比較」で選択した案のグラフを重ねられます。設計案と計算結果は同じブラウザの同じオリジンの localStorage に保存されます。編集中の数値は再計算時に保存します。
4. CSV は設計条件と計算した全 50 断面を出力します。旧版の CSV 専用の再補間は省き、画面の値を丸める前の精度で出力します。取付角と迎角を追加し、BEM の未計算の循環は空欄です。

## リポジトリ構成

| 場所 | 役割 |
| --- | --- |
| [core/](core/) | Rust の設計・性能計算と WebAssembly の入口 |
| [web/src/](web/src/) | React の画面、状態管理、Web Worker |
| [tests/](tests/) | Playwright によるブラウザ操作テスト |
| [core/tests/](core/tests/) | 旧 C# 版との数値比較テスト |
| [docs/](docs/) | [開発ガイド](docs/development.md)と[検証条件・既知の制約](docs/validation.md) |
| [legacy/winforms/](legacy/winforms/) | Windows Forms 版のソース、バイナリ、[旧版の説明と参考文献](legacy/winforms/ReadMe.md) |

ルートの `bun run check` で Rust の整形確認・Clippy・計算テスト・Wasm 生成・TypeScript 型検査・本番ビルドを実行します。ブラウザテストは初回に `bun run playwright install chromium` を実行し、以降は `bun run test:e2e` で起動します。

## ライセンス

Copyright (c) 2013 Inagawa Takahiro. MIT License. [旧版のライセンスと注意事項](legacy/winforms/ReadMe.md#copyright--license)を参照してください。
