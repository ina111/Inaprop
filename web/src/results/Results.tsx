import { DrivePlot } from "./DrivePlot";
import { operatingLabel } from "../design/DriveFields";
import { Sweep, type Metric } from "./Sweep";
import type { Workspace } from "../app/useWorkspace";
import { Inspector } from "./Inspector";
import { Button } from "../components/ui/button";
import { ArrowRight, Copy, TriangleAlert, Box } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { CheckCircle2, LoaderCircle } from "lucide-react";
import { hasResult, methods, type CalculatedCase } from "../model";
import { Charts } from "./Charts";
import { Metrics } from "./Metrics";
import { Comparison } from "./Comparison";
const CadExport = lazy(() =>
  import("../cad/CadExport").then((m) => ({ default: m.CadExport })),
);
const Preview = lazy(() =>
  import("../preview/Preview").then((m) => ({ default: m.Preview })),
);

export function Results({
  fraction,
  choose,
  pending,
  error,
  applyPoint,
  range,
  draft,
  toggleRange,
  compare,
  performance,
  current,
  setClockwise,
  output,
  dirty,
  analysis,
  items,
  changeMode,
  canCompare,
  createCopy,
  restoreDesign,
}: Workspace["results"]) {
  const [reference, selectReference] = useState<number>();
  const referenceIndex = compare
    ? Math.max(
        0,
        items.findIndex((item) => item.id === reference),
      )
    : 0;
  const [details, expand] = useState(false);
  const [cad, setCad] = useState(false);
  const [metric, showMetric] = useState<Metric>("efficiency");

  const pts = current.result?.points ?? [];
  const index = pts.reduce(
    (best, p, i) =>
      Math.abs(p.r / current.design.radius - fraction) <
      Math.abs(pts[best].r / current.design.radius - fraction)
        ? i
        : best,
    0,
  );
  const pick = (i: number) => choose(pts[i].r / current.design.radius);
  const d = output.design;
  return (
    <main>
      <div className="mainInner">
        <div className="heading">
          <h1>
            {compare
              ? "設計案の比較"
              : performance
                ? current.name + " · 性能解析"
                : current.name || "名称未設定"}
          </h1>
          {!compare && (
            <>
              <span className="method">{methods[current.design.method]}</span>
              {range ? (
                <span className="method rangeTag">範囲解析</span>
              ) : (
                <span
                  className={
                    "status " +
                    (dirty || pending || error || !output.result
                      ? "pending"
                      : "")
                  }
                >
                  {error ? (
                    <TriangleAlert size={15} />
                  ) : pending ? (
                    <LoaderCircle size={15} className="animate-spin" />
                  ) : (
                    <CheckCircle2 size={15} />
                  )}
                  {error
                    ? output.result
                      ? "前回の結果を表示中"
                      : "入力を確認"
                    : pending
                      ? "自動計算中"
                      : performance
                        ? "固定形状の解析値"
                        : "計算済み"}
                </span>
              )}
              {!performance && hasResult(current) && (
                <div className="designActions">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={dirty || pending || !!error}
                    onClick={() => changeMode("analysis")}
                  >
                    性能を調べる
                    <ArrowRight />
                  </Button>
                  <Button
                    size="sm"
                    disabled={dirty || pending || !!error}
                    onClick={() => setCad(true)}
                  >
                    <Box />
                    CAD 出力
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
        {!compare && error && <p className="limit">{error}</p>}
        {range && hasResult(current) ? (
          error ? null : (
            <Sweep
              key={JSON.stringify([
                current.id,
                range,
                draft.speed,
                draft.pitch,
                draft.rpm,
                draft.nu,
                draft.rho,
                draft.narrowBucket,
                draft.drive,
              ])}
              metric={metric}
              show={showMetric}
              base={current}
              design={draft}
              range={range}
              apply={applyPoint}
            >
              {(selected) => (
                <>
                  <Metrics item={selected} base={current} />
                  <Limit output={selected} />
                  <Comparison items={[current, selected]} compare={false} />
                  <Charts performance items={[current, selected]} />
                </>
              )}
            </Sweep>
          )
        ) : (
          <>
            {performance && (
              <div className="pointHeading">
                <h2>単点解析</h2>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={
                    JSON.stringify(draft) === JSON.stringify(current.design)
                  }
                  onClick={restoreDesign}
                >
                  設計点に戻す
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={dirty || pending || !!error}
                  onClick={toggleRange}
                >
                  範囲解析で比較
                  <ArrowRight />
                </Button>
              </div>
            )}
            {!compare && !performance && hasResult(current) && (
              <>
                {cad && (
                  <Suspense fallback={<p>CAD を準備中…</p>}>
                    <CadExport
                      item={current}
                      setClockwise={setClockwise}
                      close={() => setCad(false)}
                    />
                  </Suspense>
                )}
              </>
            )}
            {!compare && (
              <div className="conditions">
                <span>Ø {(2 * d.radius).toFixed(2)} m</span>
                <span>{d.blades} 枚翼</span>
                <span>{d.speed} m/s</span>
                <span>{d.drive ? operatingLabel(d) : d.rpm + " rpm"}</span>
                {performance && <span>取付角増分 {d.pitch}°</span>}
                {details && <span>ρ {Number(d.rho.toPrecision(6))} kg/m³</span>}
                <span>
                  {d.method === "NAL"
                    ? "FX63-137"
                    : d.polar
                      ? d.polarName + (d.catalogThickness ? "（推定）" : "")
                      : "翼型近似式"}
                </span>
                <button
                  className="detailToggle"
                  aria-expanded={details}
                  onClick={() => expand(!details)}
                >
                  {details ? "詳細を閉じる" : "詳細指標"}
                </button>
              </div>
            )}
            {compare && !items.length ? (
              <p>
                「比較する設計案」で比較したい案にチェックを入れてください。
              </p>
            ) : !compare && !output.result ? (
              <p>
                {pending ? "計算しています…" : "設計条件を確認してください。"}
              </p>
            ) : (
              <>
                {!compare && hasResult(output) && (
                  <>
                    <Metrics
                      details={details}
                      item={output}
                      base={
                        performance && analysis && hasResult(current)
                          ? current
                          : undefined
                      }
                    />
                    {performance &&
                      details &&
                      d.drive &&
                      hasResult(current) && (
                        <DrivePlot base={current} item={output} />
                      )}
                    {!performance && output.result.secondary && (
                      <div className="conditions secondaryPoint">
                        <span>
                          <b>第2速度 {d.smooth?.secondary} m/s</b>
                        </span>
                        <span>
                          推力 {output.result.secondary.thrust.toFixed(2)} N
                        </span>
                        <span>
                          軸動力 {output.result.secondary.power.toFixed(1)} W
                        </span>
                        <span>
                          推進効率{" "}
                          {output.result.secondary.efficiency.toFixed(2)} %
                        </span>
                        {!!output.result.secondary.limited && (
                          <span>
                            翼型データの制限あり{" "}
                            {output.result.secondary.limited} 断面
                          </span>
                        )}
                      </div>
                    )}
                    {!performance && (
                      <div className="geometry">
                        <Suspense fallback={<div className="preview" />}>
                          <Preview
                            item={output}
                            setClockwise={setClockwise}
                            point={pts[index]}
                          />
                        </Suspense>
                        <Inspector item={output} index={index} set={pick} />
                      </div>
                    )}
                    <Limit output={output} />
                  </>
                )}
                {(compare || performance) && (
                  <Comparison
                    items={items}
                    compare={compare}
                    referenceIndex={referenceIndex}
                    onReference={selectReference}
                  />
                )}
                {compare &&
                  items.length === 1 &&
                  (canCompare ? (
                    <p>
                      「比較する設計案」でもう1案選ぶと、差分を確認できます。
                    </p>
                  ) : (
                    <div className="compareHelp">
                      設計案を複製して条件を変えると、差を確認できます。
                      <Button variant="outline" onClick={createCopy}>
                        <Copy />
                        別案を作成
                      </Button>
                    </div>
                  ))}
                <Charts
                  referenceIndex={referenceIndex}
                  performance={performance}
                  items={items}
                  station={compare || performance ? undefined : index}
                  pick={compare || performance ? undefined : pick}
                />
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}

function Limit({ output }: { output: CalculatedCase }) {
  return (
    <>
      {output.result.limited > 0 && (
        <p className="limit" role="status">
          <TriangleAlert size={15} />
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
    </>
  );
}
