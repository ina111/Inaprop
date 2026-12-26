---
name: inaprop
description: Inaprop のプロペラ設計案を CLI で作成・評価し、固定形状での性能解析、飛行区間ごとの候補比較、ブラウザで再利用できる .inaprop.json の作成を行う。人力飛行機や HAPS の設計・解析を依頼されたときに使う。
---

リポジトリのルートで Bun を使う。初回は依存関係を `bun install --frozen-lockfile` で用意し、core/pkg がない場合や Rust を更新した場合は `bun run wasm` を実行する。詳細と単位は [プロジェクト形式とCLI](../../../docs/projects.md) を参照。

- 受け取ったプロジェクトを残し、変更案は別名で保存する。新規なら `bun run inaprop init human` または `bun run inaprop init haps` の JSON を使う。構造は `bun run inaprop schema` で確認できる。
- `bun run inaprop run FILE` で基準を計算する。形状を変えるときは design、同じ翼で運転点を変えるときは analysis を編集する。analysis がないときは design の運転・空気条件を複写する。analysis と study の速度、回転数は design の編集に追従しない。範囲解析は analysis.range を使う。
- `bun run inaprop optimize FILE floor` は必須区間の最小軸動力余裕を最大化し、work は軸仕事を最小化する。study の speed、power、radius、rpm、ratio は設計変数の変更幅（±%）。飛行要求と供給能力は固定し、stages の全区間に正の必要推力を指定する。推力要件を推測で補わない。候補の採用時は bestProject が null でないことを確認し、そのオブジェクトだけを別ファイルに保存する。
- 出力するプロジェクトは最後に run で再計算する。基準との差、単位、軸動力不足、未評価点、翼型範囲の制限や外挿を明記する。設計条件や数値解析の結果と実測値を区別する。
