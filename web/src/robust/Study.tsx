import { Tradeoff } from "./Tradeoff";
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
  flightExample,
  hasDemand,
  planError,
  stages,
  stresses,
  variants,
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
  createMission,
  inspect,
  storageError,
}: Props & { base: CalculatedCase }) {
  const [plan, set] = useState(() => base.study ?? defaultPlan(base.design));
  const [others, include] = useState<number[]>([]);
  const [chosen, pick] = useState<number>();
  const [view, show] = useState<"setup" | "results">("setup");
  const [preference, prioritize] = useState<Goal>(
    plan.mission ? "work" : "efficiency",
  );
  const goal =
    preference === "work" && !hasDemand(plan) ? "efficiency" : preference;
  const energy = !!plan.mission || goal === "work";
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
  const { reports, finished, running } = run;
  const best = finished ? rank(reports, goal, energy)[0] : undefined;
  const results = view === "results";
  const selected = results
    ? chosen == null
      ? (best ?? reports[0])
      : (reports[chosen] ?? reports[0])
    : reports[0];
  const item = (r: Report) => items.find((c) => c.id === r.id)!;
  const variant = (r: Report) =>
    !!(
      r.variant.rpm ||
      r.variant.radius ||
      r.variant.chord ||
      r.variant.twist ||
      r.variant.ratio
    );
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

  const count = variants(plan).length;

  const start = () => {
    pick(undefined);
    screen("results");
    run.start();
  };
  const criterion =
    goal === "work"
      ? "軸仕事が最小"
      : goal === "floor"
        ? plan.mission
          ? "最小軸動力余裕が最大"
          : hasDemand(plan)
            ? "最小推力余裕が最大"
            : "最低効率が最高"
        : "総合効率が最高";
  const valid = reports.filter(eligible).length;
  const inspectPoint = (i: number) => {
    const c = item(selected);
    const point = operating(c.design, plan, stages(plan)[i], selected.variant);
    if (plan.mission) {
      const rpm = selected.samples.find((s) => s.stage === i)?.reading?.rpm;
      if (!rpm) return;
      point.rpm = rpm;
      point.drive = undefined;
    }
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
        start={start}
        stop={run.stop}
        running={running}
      />
      <main ref={main} className="study">
        <div className="mainInner">
          <div className="studyTitle">
            <h1>
              {results
                ? "候補の比較"
                : plan.mission
                  ? "必要推力から再設計"
                  : "基準案の評価"}
            </h1>
            <Button
              size="sm"
              variant="outline"
              disabled={!reports.length || !finished}
              onClick={() => exportStudy(reports, plan, name, energy)}
            >
              <Download />
              評価 CSV
            </Button>
          </div>
          {!results &&
            (plan.mission ? (
              <p className="intro">
                同じ推力を出すための軸仕事と、最も厳しい条件で残る軸動力を比べます。初期の飛行条件は例です。機体の抵抗・上昇要求と駆動特性に合わせてください。
              </p>
            ) : (
              <div className="missionEntry">
                <div>
                  <b>必要推力から再設計</b>
                  <p>
                    半径と設計回転数を変え、同じ飛行要求で軸仕事と出力余裕を比較。現在の翼を別案に複製します。
                  </p>
                </div>
                {plan.stages.every((s) => s.demand != null && s.demand > 0) && (
                  <Button
                    size="sm"
                    disabled={!!error || running}
                    onClick={() =>
                      createMission({
                        ...plan,
                        mission: { radius: 3, rpm: 5 },
                        chord: 0,
                        twist: 0,
                        drive: plan.drive ?? {
                          kind: "power",
                          value: base.design.power,
                        },
                        stages: plan.stages.map((s) =>
                          plan.drive ? s : { ...s, setting: base.design.power },
                        ),
                      })
                    }
                  >
                    今の飛行区間を引き継ぐ
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!!error || running}
                  onClick={() =>
                    createMission(
                      flightExample(base.design, base.design.rho < 0.5),
                    )
                  }
                >
                  {base.design.rho < 0.5 ? "HAPS" : "人力飛行機"}の例で始める
                </Button>
              </div>
            ))}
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
                <span className="studyStatus">
                  {run.status}　{reports.length} 案中 {valid} 案が制約内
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
          {!error && !(results && finished) && (
            <div className="studyStatus">
              <div>
                <b>
                  {results
                    ? run.status
                    : count === 1
                      ? "変更幅がすべて 0 です"
                      : count +
                        others.length +
                        " 案 × " +
                        stages(plan).length * stresses(plan).length +
                        " 条件を探索"}
                </b>
                <span role="status">
                  {!results &&
                    (run.search || items.length > 1
                      ? run.status
                      : "基準案の" + run.status)}{" "}
                  {run.progress} / {run.total} 点
                </span>
                {!results && (
                  <p>
                    {count === 1
                      ? "形状の変更幅を指定すると探索できます。"
                      : plan.mission
                        ? "必要推力を満たす回転数で、軸仕事と最小軸動力余裕を比較します。"
                        : hasDemand(plan)
                          ? goal === "work"
                            ? "固定した駆動条件で比較します。推力を揃えるには「必要推力から再設計」を使います。"
                            : "総合効率と最小推力余裕を比較します。"
                          : "総合効率と最低効率を比較します。必要推力を全必須区間に入力すると、推力余裕で比較できます。"}
                  </p>
                )}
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
              ) : !results || !finished ? (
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
              {results && finished && reports.length > 1 && (
                <Candidates
                  energy={energy}
                  reports={reports}
                  p={plan}
                  name={name}
                  selected={selected}
                  select={pick}
                />
              )}
              {plan.mission && results && finished && reports.length > 1 && (
                <Tradeoff
                  reports={reports}
                  selected={selected}
                  name={name}
                  select={pick}
                  p={plan}
                />
              )}
              <section className="studyGroup selection">
                <div className="studyTitle">
                  <h2>
                    {results ? name(selected) : "基準案の性能　" + base.name}
                  </h2>
                  {results &&
                    finished &&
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
                    {plan.mission
                      ? "最小軸動力余裕は、必要推力を出すときの供給可能な軸動力と必要軸動力の差の最小値です。"
                      : hasDemand(plan)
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
