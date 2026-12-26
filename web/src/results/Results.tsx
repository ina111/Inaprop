import { snapshot } from "../project";
import { DrivePlot } from "./DrivePlot";
import { Sweep, type Metric } from "./Sweep";
import type { Workspace } from "../app/useWorkspace";
import { Inspector } from "./Inspector";
import { Button } from "../components/ui/button";
import {
  Copy,
  TriangleAlert,
  Box,
  CheckCircle2,
  LoaderCircle,
} from "lucide-react";
import { lazy, Suspense, useState } from "react";
import {
  airfoilLabel,
  hasResult,
  methods,
  type CalculatedCase,
} from "../model";
import { Charts } from "./Charts";
import { Metrics } from "./Metrics";
import { Comparison } from "./Comparison";
const CadExport = lazy(() =>
  import("../cad/CadExport").then((m) => ({ default: m.CadExport })),
);
const Preview = lazy(() =>
  import("../preview/Preview").then((m) => ({ default: m.Preview })),
);

type Props = Workspace["results"];

export function Results(props: Props) {
  return (
    <main>
      <div className="mainInner">
        {props.compare ? (
          <CompareResults {...props} />
        ) : (
          <CaseResults {...props} />
        )}
      </div>
    </main>
  );
}

function CompareResults({ items, canCompare, createCopy, openDesign }: Props) {
  const [reference, selectReference] = useState<number>();
  const referenceIndex = Math.max(
    0,
    items.findIndex((item) => item.id === reference),
  );
  return (
    <>
      <div className="heading">
        <h1>設計案の比較</h1>
      </div>
      {!items.length ? (
        <p>「比較する設計案」で比較したい案にチェックを入れてください。</p>
      ) : (
        <>
          <Comparison
            items={items}
            compare
            referenceIndex={referenceIndex}
            onReference={selectReference}
            openDesign={openDesign}
          />
          {items.length === 1 &&
            (canCompare ? (
              <p>「比較する設計案」でもう1案選ぶと、差分を確認できます。</p>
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
            performance={false}
            items={items}
          />
        </>
      )}
    </>
  );
}

function CaseResults(props: Props) {
  const {
    current,
    cursor,
    selectValue,
    draft,
    range,
    performance,
    pending,
    error,
    setClockwise,
    fraction,
    choose,
  } = props;
  const [details, expand] = useState(false);
  const [cad, setCad] = useState(false);
  const [metric, showMetric] = useState<Metric>("efficiency");
  const d = current.design;
  return (
    <>
      <ResultHeading {...props} openCad={() => setCad(true)} />
      {error && <p className="limit">{error}</p>}
      {range && hasResult(current) ? (
        !error && (
          <Sweep
            key={JSON.stringify([current.id, snapshot(draft, range)])}
            metric={metric}
            show={showMetric}
            base={current}
            design={draft}
            range={range}
            cursor={cursor}
            selectValue={selectValue}
          >
            {(selected) => (
              <>
                <Metrics item={selected} base={current} details={details} />
                <button
                  className="detailToggle"
                  aria-expanded={details}
                  onClick={() => expand(!details)}
                >
                  {details ? "詳細を閉じる" : "詳細指標"}
                </button>
                {details && selected.design.drive && (
                  <DrivePlot base={current} item={selected} />
                )}
                <Limit output={selected} />
                <Comparison items={[current, selected]} compare={false} />
                <Charts performance items={[current, selected]} />
              </>
            )}
          </Sweep>
        )
      ) : (
        <>
          {cad && !performance && hasResult(current) && (
            <Suspense fallback={<p>CAD を準備中…</p>}>
              <CadExport
                item={current}
                setClockwise={setClockwise}
                close={() => setCad(false)}
              />
            </Suspense>
          )}
          <div className="conditions">
            <span>Ø {(2 * d.radius).toFixed(2)} m</span>
            <span>{d.blades} 枚翼</span>
            <span>{d.speed} m/s</span>
            <span>{d.rpm} rpm</span>
            {details && <span>ρ {Number(d.rho.toPrecision(6))} kg/m³</span>}
            <span>{airfoilLabel(d)}</span>
            <button
              className="detailToggle"
              aria-expanded={details}
              onClick={() => expand(!details)}
            >
              {details ? "詳細を閉じる" : "詳細指標"}
            </button>
          </div>

          {!hasResult(current) ? (
            <p>
              {pending ? "計算しています…" : "設計条件を確認してください。"}
            </p>
          ) : (
            <>
              <Metrics details={details} item={current} />
              <DesignResults
                output={current}
                setClockwise={setClockwise}
                choose={choose}
                fraction={fraction}
              />
            </>
          )}
        </>
      )}
    </>
  );
}

function DesignResults({
  output,
  setClockwise,
  choose,
  fraction,
}: Pick<Props, "setClockwise" | "choose" | "fraction"> & {
  output: CalculatedCase;
}) {
  const pts = output.result.points;
  const position = (i: number) => pts[i].r / output.design.radius;
  const index = pts.reduce(
    (best, _, i) =>
      Math.abs(position(i) - fraction) < Math.abs(position(best) - fraction)
        ? i
        : best,
    0,
  );
  const pick = (i: number) => choose(position(i));
  return (
    <>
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

      <Limit output={output} />
      <Charts
        items={[output]}
        performance={false}
        station={index}
        pick={pick}
      />
    </>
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

function ResultHeading({
  current,
  range,
  performance,
  error,
  dirty,
  pending,
  restoreDesign,
  openCad,
}: Props & { openCad: () => void }) {
  const name = current.name || "名称未設定";
  return (
    <div className="heading">
      <h1>{name}</h1>
      <span className="method">{methods[current.design.method]}</span>
      {!range && (
        <span
          className={
            "status " +
            (dirty || pending || error || !current.result ? "pending" : "")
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
            ? current.result
              ? "前回の結果を表示中"
              : "入力を確認"
            : pending
              ? "自動計算中"
              : "計算済み"}
        </span>
      )}
      {!performance && hasResult(current) && (
        <Button
          className="cadAction"
          size="sm"
          disabled={dirty || pending || !!error}
          onClick={openCad}
        >
          <Box />
          CAD 出力
        </Button>
      )}
      {performance && (
        <Button size="sm" variant="ghost" onClick={restoreDesign}>
          設計点に戻す
        </Button>
      )}
    </div>
  );
}
