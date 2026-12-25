# Inaprop

## ブラウザ版

低レイノルズ数域のプロペラを設計するための実験用アプリです。Rust の計算コアを WebAssembly に変換し、ブラウザの Web Worker で実行します。UI は TypeScript、React、Vite+、Tailwind CSS、shadcn/ui、Three.js で構成しています。計算サーバーは不要です。

## 計算の妥当性

[検証状況の要約](docs/README.md)に、対象・方法・結果・未検証の範囲と再実行コマンドをまとめています。

[NAL TR-1071 の理論計算の再現](docs/theory.md)は、設計手法「NAL TR-1071（付録B）」→「付録Bの標準条件を読込」→「設計を計算」で試せます。付録の数値例、表2の21断面、理論曲線225点は `bun run validate:theory` で照合できます。

[原論文・風洞試験との比較](docs/physics.md)に設計点の再解析、推力・軸動力の誤差、適用範囲をまとめました。標準条件では3手法とも指定動力を満たします。既定の翼型係数では風洞試験と推力の符号が異なる場合があり、実機性能の予測精度は未確立です。検証は `bun run validate:physics` で再実行できます。

[NAL風洞試験、後流の収束性、失速域の検証結果](docs/nal.md)も参照してください。翼型表を使う場合は「表の迎角範囲外」でViterna外挿を選択できます。Cd90の初期値1.8は仮定値です。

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
2. 「翼断面」で翼型係数や翼厚比を指定できます。両端は固定で、中間断面は位置の昇順で指定します。翼型名はラベルです。翼型特性は近似式、FX63-137、CSV（先頭行は `Re,alpha_deg,Cl,Cd`、全 Re で同じ迎角列）から選べます。表を選ぶと全断面に適用され、原田法では設計 Cl の探索も選べます。3D 表示は計算した翼弦長と取付角に模式的な断面とハブを組み合わせます。ドラッグで視点を変えられます。
3. 複製ボタンで現在の入力を別案にコピーし、条件を変えて再計算します。「比較」で選択した案のグラフを重ねられます。設計案と計算結果は同じブラウザの同じオリジンの localStorage に保存されます。編集中の数値は再計算時に保存します。
4. CSV は設計条件と計算した全断面（通常 50、NAL 付録B は 41）を出力します。旧版の CSV 専用の再補間は省き、画面の値を丸める前の精度で出力します。取付角、迎角、循環も出力します。
5. 「性能解析」で設計形状を固定したまま速度、回転数、取付角の増分を変えられます。旧保存形式からは入力を引き継ぎ、形状を再計算します。

## リポジトリ構成

| 場所 | 役割 |
| --- | --- |
| [core/](core/) | Rust の設計・性能計算と WebAssembly の入口 |
| [web/src/](web/src/) | React の画面、状態管理、Web Worker |
| [tests/](tests/) | Playwright によるブラウザ操作テスト |
| [core/tests/](core/tests/) | 動力収支・設計点の再解析・翼型補間のテストと旧 C# 版の出力記録 |
| [docs/](docs/) | [開発ガイド](docs/development.md)と[検証条件・既知の制約](docs/physics.md) |
| [legacy/winforms/](legacy/winforms/) | Windows Forms 版のソース、バイナリ、[旧版の説明と参考文献](legacy/winforms/ReadMe.md) |

ルートの `bun run check` で Rust の整形確認・Clippy・計算テスト・Wasm 生成・TypeScript 型検査・本番ビルドを実行します。ブラウザテストは初回に `bun run playwright install chromium` を実行し、以降は `bun run test:e2e` で起動します。

## ライセンス

Copyright (c) 2013 Inagawa Takahiro. MIT License. [旧版のライセンスと注意事項](legacy/winforms/ReadMe.md#copyright--license)を参照してください。
