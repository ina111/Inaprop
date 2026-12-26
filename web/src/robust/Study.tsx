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
  exampleName,
  planError,
  stages,
  stresses,
  candidateCount,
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
  const baseline = useMemo(
    () => defaultPlan(base.design, base.result),
    [base.design, base.result],
  );
  const [plan, set] = useState(base.study ?? baseline);
  const initialFlight =
    plan.stages.length === baseline.stages.length &&
    plan.stages.every(
      (s, i) =>
        s.demand === baseline.stages[i].demand &&
        s.speed === baseline.stages[i].speed &&
        s.min === baseline.stages[i].min,
    );
  const example = exampleName(base.design);
  const [others, include] = useState<number[]>([]);
  const [expanded, expand] = useState(false);
  const [chosen, pick] = useState<number>();
  const [view, show] = useState<"setup" | "results">("setup");
  const [goal, prioritize] = useState<Goal>("work");

  const main = useRef<HTMLElement>(null);
  function screen(v: typeof view) {
    expand(false);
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
  const { reports, finished, running } = run;
  const best = finished ? rank(reports, goal)[0] : undefined;
  const results = view === "results";
  const selected = results
    ? chosen == null
      ? (best ?? reports[0])
      : (reports[chosen] ?? reports[0])
    : reports[0];
  const item = (r: Report) => items.find((c) => c.id === r.id)!;
  const variant = (r: Report) => Object.values(r.variant).some(Boolean);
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

  const count = candidateCount(plan);

  const start = () => {
    pick(undefined);
    screen("results");
    run.start();
  };
  const criterion = goal === "work" ? "軸仕事が最小" : "最小軸動力余裕が最大";
  const valid = reports.filter(eligible).length;
  const ready = results && finished;
  const per = stages(plan).length * stresses(plan).length;
  const inspectPoint = (i: number) => {
    const c = item(selected);
    const point = operating(c.design, plan, stages(plan)[i], selected.variant);
    const rpm = selected.samples.find((s) => s.stage === i)?.reading?.rpm;
    if (!rpm) return;
    point.rpm = rpm;
    point.drive = undefined;
    inspect(c, point);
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
      />
      <main ref={main} className="study">
        <div className="mainInner" data-comparing={ready}>
          <div className="studyTitle studyHeader">
            {results && (
              <Button
                aria-label="飛行条件に戻る"
                variant="outline"
                size="sm"
                onClick={() => screen("setup")}
              >
                <ArrowLeft />
                <span>飛行条件に戻る</span>
              </Button>
            )}
            <h1>{results ? "候補の比較" : "ロバスト設計"}</h1>
            <Button
              size="sm"
              variant="ghost"
              disabled={!reports.length || !finished}
              onClick={() => exportStudy(reports, plan, name)}
            >
              <Download />
              評価 CSV
            </Button>
          </div>
          {!results && (
            <>
              <p className="intro">
                基準案の設計点　{base.design.speed} m/s ・ 推力{" "}
                {base.result.thrust.toFixed(2)} N ・ 軸動力{" "}
                {+base.result.power.toFixed(1)} W
              </p>
              <p className="intro">
                {initialFlight &&
                  (example
                    ? example + "の推力と時間は入力例です。"
                    : "初期値は設計点での飛行 60 分です。")}
                水平定速飛行では、機体抵抗のうちこのプロペラが受け持つ分を必要推力に入力します。
              </p>
              <StageTable base={reports[0]} p={plan} change={change} />
            </>
          )}
          {(error || run.failure || storageError) && (
            <p role="alert">
              {error || run.failure || "ブラウザに保存できません。"}
            </p>
          )}
          {!error && (
            <div className="studyStatus" data-ready={ready}>
              <div>
                <b>
                  {ready
                    ? run.status +
                      "　" +
                      valid +
                      " / " +
                      reports.length +
                      " 案が制約内"
                    : count === 1
                      ? "変更幅がすべて 0 です"
                      : count + others.length + " 案 × " + per + " 条件"}
                </b>
                <span role="status">
                  {ready
                    ? ""
                    : (run.search || items.length > 1
                        ? run.status
                        : "基準案の" + run.status) +
                      "　" +
                      run.progress +
                      " / " +
                      run.total +
                      " 点"}
                </span>
                {running && <progress value={run.progress} max={run.total} />}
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
              ) : !ready ? (
                <Button disabled={count === 1} onClick={start}>
                  候補を探索
                  <ArrowRight />
                </Button>
              ) : null}
            </div>
          )}
          {selected && !error && (!results || finished) && (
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
              <section className="studyGroup selection" aria-live="polite">
                <div className="studyTitle">
                  <h2>{results ? name(selected) : "基準案の性能"}</h2>
                  {results && variant(selected) && eligible(selected) && (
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
                        {!best
                          ? "全条件を満たし評価できた案がありません。区間別の結果で原因を確認してください。"
                          : selected === best
                            ? "指定した制約内で" + criterion
                            : eligible(selected)
                              ? "制約内"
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
                    refCase={
                      results && selected !== reports[0]
                        ? reports[0]
                        : undefined
                    }
                  />
                )}
                {selected.limited > 0 && (
                  <p className="studyWarning">
                    翼型データの範囲外を含む {selected.limited} 点は参考値です。
                  </p>
                )}
              </section>
              {results && finished && reports.length > 1 && (
                <Candidates
                  reports={reports}
                  p={plan}
                  name={name}
                  selected={selected}
                  select={pick}
                />
              )}
              <details
                className="studyDetails"
                open={expanded}
                onToggle={(e) => expand(e.currentTarget.open)}
              >
                <summary>
                  区間別の結果{stresses(plan).length > 1 ? "と感度" : ""}
                </summary>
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
                    最小軸動力余裕は、必要推力を出すときの供給可能な軸動力と必要軸動力の差の最小値です。
                  </p>
                </details>
              </details>
            </>
          )}
        </div>
      </main>
    </>
  );
}
