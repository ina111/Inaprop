import type { Workspace } from "../app/useWorkspace";
import { lazy, Suspense } from "react";
import { CheckCircle2 } from "lucide-react";
import { hasResult, methods } from "../model";
import { Charts } from "./Charts";
import { Metrics } from "./Metrics";
import { Comparison } from "./Comparison";
const Preview = lazy(() =>
  import("../preview/Preview").then((m) => ({ default: m.Preview })),
);

export function Results({
  compare,
  performance,
  current,
  output,
  busy,
  dirty,
  analysis,
  items,
}: Workspace["results"]) {
  return (
    <main>
      <div className="mainInner">
        <div className="heading">
          <h1>
            {compare
              ? "設計案の比較"
              : performance
                ? "性能解析"
                : current.name || "名称未設定"}
          </h1>
          {!compare && (
            <>
              <span className="method">{methods[current.design.method]}</span>
              <span
                className={
                  "status " + (dirty || busy || !output.result ? "pending" : "")
                }
              >
                <CheckCircle2 size={15} />
                {busy
                  ? "計算中"
                  : !output.result
                    ? "未計算"
                    : dirty
                      ? "変更前の結果"
                      : performance && !analysis
                        ? "設計時の結果"
                        : "計算済み"}
              </span>
            </>
          )}
        </div>
        {compare && !items.length ? (
          <p>比較する案を選択してください。</p>
        ) : !compare && !output.result ? (
          <p>
            {busy ? "計算しています…" : "設計条件を確認して計算してください。"}
          </p>
        ) : (
          <>
            {!compare && hasResult(output) && (
              <>
                <Metrics item={output} />
                {output.result.limited > 0 && (
                  <p className="limit" role="status">
                    {output.result.limited} 断面で
                    {output.design.method === "NAL"
                      ? "付録Bの表の範囲外です。Re は5万〜35万まで線形外挿し、迎角は−19°〜24°に制限します。"
                      : output.design.polar
                        ? output.result.extrapolated > 0
                          ? `ポーラの範囲外です。うち ${output.result.extrapolated} 断面の迎角を Viterna 式で外挿しました。Re 範囲外では端の値を使用します。`
                          : "ポーラの Re または迎角が範囲外です。端の値を使用しました。"
                        : "近似式の Cl 上下限または Re 下限（10,000）を適用しました。"}
                  </p>
                )}
                {!performance && (
                  <Suspense fallback={<div className="preview" />}>
                    <Preview item={output} />
                  </Suspense>
                )}
              </>
            )}
            {(compare || performance) && <Comparison items={items} />}
            <Charts items={items} />
            <p>
              3D 表示の断面とハブは模式図です。推力が負または軸動力が 0
              以下の場合は推進効率を表示しません。
            </p>
          </>
        )}
      </div>
    </main>
  );
}
