import { rank, type Goal } from "./rank";
import { Metrics } from "./Choice";
import { useEffect, useMemo, useState, useRef } from "react";
import { Download, Save, ArrowRight, ArrowLeft } from "lucide-react";
import type { Workspace } from "../app/useWorkspace";
import { Button } from "../components/ui/button";
import { hasResult, type CalculatedCase } from "../model";
import {
  candidate,
  defaultPlan,
  hasDemand,
  planError,
  stages,
  variants,
  stresses,
  type Plan,
} from "./plan";
import { eligible, operating, type Report } from "./evaluatePlan";
import { useStudy } from "./useStudy";
import { Settings } from "./Settings";
import { StageTable } from "./StageTable";
import { Breakdown } from "./Breakdown";
import { Candidates } from "./Candidates";
import { exportStudy } from "./csv";
import { changes } from "./format";
import "./study.css";

type Props = Workspace["robust"];
export function Study(props: Props) {
  return hasResult(props.current) ? (
    <Editor {...props} base={props.current} />
  ) : (
    <main>設計を計算してください。</main>
  );
}
function Editor({
  setInvalidStudy,
  cases,
  base,
  store,
  openPanel,
  selectCase,
  adopt,
  inspect,
  storageError,
}: Props & { base: CalculatedCase }) {
  const [plan, set] = useState(() => base.study ?? defaultPlan(base.design));
  const [others, include] = useState<number[]>([]);
  const [chosen, pick] = useState<number>();
  const [view, show] = useState<"setup" | "results">("setup");
  const [preference, prioritize] = useState<Goal>("efficiency");
  const goal =
    preference === "work" && !hasDemand(plan) ? "efficiency" : preference;
  const main = useRef<HTMLElement>(null);
  function screen(v: typeof view) {
    show(v);
    main.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }
  function reset() {
    run.reset();
    pick(undefined);
    show("setup");
  }
  const available = useMemo(() => cases.filter(hasResult), [cases]);
  const items = useMemo(
    () => [
      base,
      ...available
        .filter((c) => others.includes(c.id))
        .map((c) => ({
          ...c,
          design: {
            ...c.design,
            weather: base.design.weather,
            directAir: base.design.directAir,
            rho: base.design.rho,
            nu: base.design.nu,
          },
        })),
    ],
    [base, available, others],
  );
  const error = planError(plan, base.design);
  useEffect(() => {
    setInvalidStudy(!!error);
  }, [error, setInvalidStudy]);
  const run = useStudy(items, plan, error);
  function change(patch: Partial<Plan>) {
    const next = { ...plan, ...patch };
    reset();
    set(next);
    if (!planError(next, base.design)) store(next);
  }
  const reports = run.reports;
  const finished = run.progress === run.total && reports.length === run.count;
  const best = finished ? rank(reports, goal)[0] : undefined;
  const results = view === "results";
  const selected = results
    ? chosen == null
      ? (best ?? reports[0])
      : (reports[chosen] ?? reports[0])
    : reports[0];
  const item = (r: Report) => items.find((c) => c.id === r.id)!;
  const variant = (r: Report) =>
    !!(r.variant.chord || r.variant.twist || r.variant.ratio);
  const name = (r: Report) =>
    variant(r)
      ? "候補 " + (reports.indexOf(r) - items.length + 1)
      : item(r).name;
  const back = () => {
    openPanel(false);
    window.scrollTo(0, 0);
  };
  const save = () => {
    const { design, study } = candidate(base.design, plan, selected.variant);
    adopt(design, study);
  };
  const running = run.search && !finished && !run.cancelled && !run.failure;
  const count = variants(plan).length;
  const points = stages(plan).length * stresses(plan).length;
  const start = () => {
    pick(undefined);
    screen("results");
    run.start();
  };
  const criterion =
    goal === "work"
      ? "軸仕事が最小"
      : goal === "floor"
        ? hasDemand(plan)
          ? "最小推力余裕が最大"
          : "最低効率が最高"
        : "総合効率が最高";
  const valid = reports.filter(eligible).length;
  const inspectPoint = (i: number) => {
    const c = item(selected);
    inspect(c, operating(c.design, plan, stages(plan)[i], selected.variant));
  };
  return (
    <>
      <Settings
        p={plan}
        goal={goal}
        results={results && finished}
        exploring={run.search}
        edit={() => {
          screen("setup");
          back();
        }}
        onGoal={(g) => {
          prioritize(g);
          pick(undefined);
        }}
        cases={available}
        base={base}
        others={others}
        select={selectCase}
        toggle={(id) => {
          reset();
          include(
            others.includes(id)
              ? others.filter((n) => n !== id)
              : [...others, id],
          );
        }}
        change={change}
        back={back}
        error={error}
        start={start}
        stop={run.stop}
        running={running}
      />
      <main ref={main} className="study">
        <div className="mainInner">
          <div className="studyTitle">
            <h1>{results ? "候補の比較" : "プロペラの最適化"}</h1>
            <Button
              size="sm"
              variant="outline"
              disabled={!reports.length || !finished}
              onClick={() => exportStudy(reports, plan, name)}
            >
              <Download />
              評価 CSV
            </Button>
          </div>
          <p className="intro">
            {results
              ? base.name + " を基準に、同じ飛行条件で各案を比較します。"
              : "基準案の翼弦長やねじりを変え、指定した飛行条件で性能を比べます。"}
          </p>
          {results && (
            <div className="studyTitle resultNav">
              <Button
                variant="outline"
                size="sm"
                onClick={() => screen("setup")}
              >
                <ArrowLeft />
                飛行条件に戻る
              </Button>
              {finished && (
                <span>
                  {reports.length} 案のうち {valid} 案が指定した制約内
                  {!hasDemand(plan) &&
                    "（必要推力が空欄の区間は推力不足を未判定）"}
                </span>
              )}
            </div>
          )}
          {!results && (
            <StageTable base={reports[0]} p={plan} change={change} />
          )}
          {(error || run.failure || storageError) && (
            <p role="alert">
              {error || run.failure || "ブラウザに保存できません。"}
            </p>
          )}
          {!error && (
            <div className="studyStatus">
              <div>
                <b>
                  {results
                    ? run.cancelled
                      ? "探索を停止しました"
                      : run.failure
                        ? "探索に失敗しました"
                        : finished
                          ? run.search
                            ? "探索完了"
                            : "評価完了"
                          : "候補を計算中"
                    : count === 1
                      ? "変更幅がすべて 0 です"
                      : "基準案を含む " + (count + others.length) + " 案を比較"}
                </b>
                <span role="status">
                  {results
                    ? run.progress + " / " + run.total + " 点"
                    : (finished
                        ? "基準案の評価完了"
                        : run.cancelled
                          ? "探索停止中"
                          : run.failure
                            ? "評価失敗"
                            : "基準案を評価中") +
                      "　" +
                      Math.min(run.progress, points) +
                      " / " +
                      points +
                      " 点"}
                </span>
                {!results && (
                  <p>
                    {count === 1
                      ? "形状の変更幅を指定すると探索できます。"
                      : hasDemand(plan)
                        ? "必要推力を満たす案から、優先する性能で選びます。"
                        : "必要推力は空欄でも探索できます。未指定の区間では推力不足を判定しません。"}
                  </p>
                )}
                {results && running && (
                  <progress value={run.progress} max={run.total} />
                )}
              </div>
              {running ? (
                <Button variant="outline" size="sm" onClick={run.stop}>
                  停止
                </Button>
              ) : !results && finished && run.search ? (
                <Button onClick={() => screen("results")}>
                  比較結果を見る
                  <ArrowRight />
                </Button>
              ) : !results || run.cancelled || run.failure ? (
                <Button disabled={count === 1} onClick={start}>
                  候補を探索
                </Button>
              ) : null}
            </div>
          )}
          {selected && !error && (
            <>
              {!results && !run.search && finished && reports.length > 1 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => screen("results")}
                >
                  比較する案を表示（{reports.length} 案）
                </Button>
              )}
              <section className="studyGroup">
                <div className="studyTitle">
                  <h2>
                    {results ? name(selected) : "基準案の性能　" + base.name}
                  </h2>
                  {results &&
                    variant(selected) &&
                    !selected.blocked &&
                    !selected.unknown && (
                      <Button size="sm" onClick={save}>
                        <Save />
                        別案として保存
                      </Button>
                    )}
                </div>
                {results && (
                  <>
                    <p className="choiceInfo">
                      <strong>
                        {changes(selected.variant) ||
                          (selected === reports[0] ? "基準案" : "既存案")}
                      </strong>
                      <span>
                        {!finished
                          ? "途中結果"
                          : !best
                            ? "全条件を満たし評価できた案がありません。区間別の結果で原因を確認してください。"
                            : selected === best
                              ? "指定した制約内で" + criterion
                              : eligible(selected)
                                ? "選択した案は指定した制約内です。"
                                : "制約違反または未評価の条件があります。"}
                      </span>
                      {best && best !== selected && (
                        <button onClick={() => pick(undefined)}>
                          {criterion}の案に戻す
                        </button>
                      )}
                    </p>
                  </>
                )}
                {!selected.blocked && (
                  <Metrics
                    r={selected}
                    p={plan}
                    refCase={
                      results && selected !== reports[0]
                        ? reports[0]
                        : undefined
                    }
                  />
                )}
                {selected.limited > 0 && (
                  <p className="studyWarning">
                    翼型データの制限を含む条件が {selected.limited}{" "}
                    点あります。数値は参考値です。
                  </p>
                )}
                {results && reports.length > 1 && (
                  <Candidates
                    energy={goal === "work"}
                    reports={reports}
                    p={plan}
                    name={name}
                    selected={selected}
                    select={(i) => {
                      pick(i);
                      if (window.matchMedia("(max-width:600px)").matches)
                        screen("results");
                    }}
                  />
                )}
                <div className="detailHead">
                  <h2>区間別の結果</h2>
                  <small>標準条件と最も厳しい条件を表示</small>
                </div>
                <Breakdown
                  key={reports.indexOf(selected)}
                  r={selected}
                  p={plan}
                  inspect={variant(selected) ? undefined : inspectPoint}
                />
                <details className="sensitivity">
                  <summary>指標の読み方</summary>
                  <p>
                    総合推進効率は全区間の有効仕事を軸仕事で割った値です。軸仕事はプロペラに伝えた動力の時間積算で、バッテリー消費量とは異なります。
                    {hasDemand(plan)
                      ? "最小推力余裕は、必須条件での推力と必要推力の差の最小値です。"
                      : "最低推進効率は、変動を含む必須条件の中で最も低い効率です。"}
                  </p>
                </details>
              </section>
            </>
          )}
        </div>
      </main>
    </>
  );
}
