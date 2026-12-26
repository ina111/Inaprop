# Inaprop

人力飛行機や HAPS 向けの低レイノルズ数プロペラを設計し、同じ翼を異なる飛行条件で評価するツールです。ブラウザと CLI は Rust の計算コアを WebAssembly で実行します。計算サーバーは不要です。

**計算の適用範囲**　NAL TR-1071 付録Bの設計例と理論曲線を検証しています。風洞試験では推力の符号が合わない条件もあり、実機性能の予測精度は未確立です。[検証結果と既知の制約](docs/README.md)

## 起動

Bun、Node.js、Rust（rustup）を用意し、リポジトリのルートで実行します。

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-pack --locked
bun install --frozen-lockfile
bun run dev
```

ターミナルに表示されるローカル URL を開きます。起動時に Wasm を生成します。開発中に Rust を変更した場合は `bun run wasm` を実行して再読み込みしてください。`bun run build` で静的配信用の `dist/` を生成します。配信対象はこのディレクトリだけです。

## 最初に試すこと

1. 「設計」で人力飛行機の初期案を確認します。HAPS の例は「新規作成」から選べます。
2. 「性能解析」で「範囲解析」を選び、飛行速度を変えたときの推力と効率を比べます。
3. 「ファイル」から条件を保存します。出力したファイルはブラウザで別案として開くか、`bun run inaprop run 案名.inaprop.json` で解析できます。

## 目的別ガイド

| 目的 | 参照先 |
| --- | --- |
| 断面・飛行環境を設定して設計を比較する | [設計から性能解析まで](docs/design.md) |
| 桁の厚みや人力・モーターの特性を考慮する | [形状制約と運転点](docs/operating-points.md) |
| 複数の飛行区間と製作誤差を含めて候補を選ぶ | [最適化](docs/robust-design.md) |
| 形状を STEP・STL・DXF・XYZ CSV で渡す | [CAD 出力](docs/cad.md) |
| 条件を保存する、CLI や AI で解析する | [プロジェクト形式と CLI](docs/projects.md) |
| 理論値と実測値の差を調べる | [検証一覧](docs/README.md)・[NAL 付録B](docs/theory.md)・[風洞試験](docs/nal.md) |
| コードを変更してテストする | [開発ガイド](docs/development.md) |
| 旧 C# 版の資料を参照する | [Windows Forms 版と参考文献](legacy/winforms/ReadMe.md) |

## ライセンス

Copyright (c) 2013 Inagawa Takahiro. MIT License. [旧版のライセンスと注意事項](legacy/winforms/ReadMe.md)を参照してください。
