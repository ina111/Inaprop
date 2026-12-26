import { useMemo, useState } from "react";
import { Download, Save } from "lucide-react";
import type { Workspace } from "../app/useWorkspace";
import { Button } from "../components/ui/button";
import { hasResult, type CalculatedCase } from "../model";
import {
  adjusted,
  defaultPlan,
  hasDemand,
  planError,
  stages,
  transmission,
  type Plan,
} from "./plan";
import { operating, type Report } from "./evaluatePlan";
import { useStudy } from "./useStudy";
import { Settings } from "./Settings";
import { StageTable } from "./StageTable";
import { Breakdown, Candidates, exportStudy, fmt } from "./Report";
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
  const [chosen, pick] = useState(0);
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
  const run = useStudy(items, plan, error);
  function change(patch: Partial<Plan>) {
    const next = { ...plan, ...patch };
    run.reset();
    pick(0);
    set(next);
    if (!planError(next, base.design)) store(next);
  }
  const reports = run.reports,
    selected = reports[chosen] ?? reports[0];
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
    const v = selected.variant;
    adopt(adjusted(base.design, v), {
      ...plan,
      drive: transmission(plan.drive, v),
    });
  };
  const finished =
    run.progress === run.total && run.reports.length === run.count;
  const running = run.search && !finished && !run.cancelled && !run.failure;
  const start = () => {
    pick(0);
    run.start();
  };
  return (
    <>
      <Settings
        p={plan}
        cases={available}
        base={base}
        others={others}
        select={selectCase}
        toggle={(id) => {
          run.reset();
          pick(0);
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
      <main className="study">
        <div className="mainInner">
          <div className="studyTitle">
            <h1>運用範囲と最適化</h1>
            <Button
              variant="outline"
              size="sm"
              disabled={!reports.length || !finished}
              onClick={() => exportStudy(reports, plan, name)}
            >
              <Download />
              評価 CSV
            </Button>
          </div>
          <p>
            {base.name} ·
            各案の形状を固定して再解析します。条件の編集で探索結果をリセットします。
          </p>
          <StageTable p={plan} change={change} />
          {(error || run.failure || storageError) && (
            <p role="alert">
              {error || run.failure || "ブラウザに保存できません。"}
            </p>
          )}
          {!error && (
            <div className="studyTitle studyStatus">
              <span role="status">
                {run.failure
                  ? "評価失敗"
                  : run.cancelled
                    ? "停止しました"
                    : finished
                      ? run.search
                        ? "探索完了"
                        : "評価完了"
                      : run.search
                        ? "探索中"
                        : "評価中"}
                　{run.progress} / {run.total} 点
              </span>
              {!finished && !run.cancelled && (
                <progress value={run.progress} max={run.total} />
              )}
              {(!run.search || run.cancelled || run.failure) && (
                <Button size="sm" onClick={start}>
                  候補を探索
                </Button>
              )}
              {running && (
                <Button variant="outline" size="sm" onClick={run.stop}>
                  停止
                </Button>
              )}
            </div>
          )}
          {selected && !error && (
            <>
              {reports.length > 1 && (
                <Candidates
                  reports={reports}
                  p={plan}
                  name={name}
                  selected={selected}
                  select={pick}
                />
              )}
              <section className="studyGroup">
                <div className="studyTitle">
                  <h2>{name(selected)} · 区間別の性能</h2>
                  {variant(selected) &&
                    !selected.blocked &&
                    !selected.unknown && (
                      <Button size="sm" variant="outline" onClick={save}>
                        <Save />
                        別案として保存
                      </Button>
                    )}
                </div>
                {!selected.blocked && (
                  <div className="card metrics">
                    {[
                      ["総合推進効率", fmt(selected.mean), "%"],
                      [
                        hasDemand(plan) ? "最小推力余裕" : "最低推進効率",
                        fmt(selected.worst),
                        hasDemand(plan) ? "N" : "%",
                      ],
                      ["軸仕事", fmt(selected.energy), "Wh"],
                      ["制約違反", String(selected.failures), "点"],
                    ].map(([label, value, unit]) => (
                      <div key={label} className="metric">
                        <h3>{label}</h3>
                        <div className="reading">
                          <strong>{value}</strong> <small>{unit}</small>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {!hasDemand(plan) && (
                  <p>
                    必要推力が未指定の必須区間があります。推力の充足判定は入力済みの区間のみです。
                  </p>
                )}
                <Breakdown
                  key={chosen}
                  r={selected}
                  p={plan}
                  inspect={
                    variant(selected)
                      ? undefined
                      : (i) => {
                          const c = item(selected);
                          inspect(
                            c,
                            operating(
                              c.design,
                              plan,
                              stages(plan)[i],
                              selected.variant,
                            ),
                          );
                        }
                  }
                />
              </section>
            </>
          )}
        </div>
      </main>
    </>
  );
}
