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
              理論検証前の参考値です。3D 表示の翼型とハブ形状は模式図です。BEM
              の循環は旧版では未計算です。
            </p>
          </>
        )}
      </div>
    </main>
  );
}
