import { project, snapshot, type Project } from "../project";
import { browserPlan, type Plan } from "../robust/plan";
import { useState } from "react";
import { useCases } from "./useCases";
import { useCalculation } from "./useCalculation";
import {
  hasResult,
  humanAircraft,
  haps,
  type Case,
  type Design,
  type CalculatedCase,
} from "../model";
export type Mode = "robust" | "design" | "analysis" | "compare";
export type Workspace = ReturnType<typeof useWorkspace>;
export function useWorkspace() {
  const { cases, update, add, remove, storageError } = useCases();
  const [confirmation, ask] = useState<{
    kind: "delete" | "discard";
    proceed: () => void;
  }>();
  const [fraction, choose] = useState(0.75);
  const [panel, openPanel] = useState(false);
  const [id, select] = useState(cases[0].id);
  const current = cases.find((c) => c.id === id)!;
  const [mode, tab] = useState<Mode>("design");
  const [invalidStudy, setInvalidStudy] = useState(false);
  const [hidden, hide] = useState<number[]>([]);
  const compare = mode === "compare",
    performance = mode === "analysis";
  const {
    busy,
    range,
    draft,
    output,
    dirty,
    invalid,
    error,
    previous,
    pending,
    analysis,
    edit,
    reset,
    load,
    toggleRange,
    changeRange,
    applyPoint,
  } = useCalculation(current, mode, !!confirmation, update);
  function switchTo(c: Case, m: Mode, point?: Design) {
    document.querySelector("main")?.scrollTo(0, 0);
    window.scrollTo(0, 0);
    openPanel(false);
    document.querySelector("aside")?.scrollTo(0, 0);
    select(c.id);
    tab(m);
    load(c, m, point);
  }
  function missionSettings(study: Plan) {
    return {
      study,
      alternateStudy:
        current.study && !current.study.mission
          ? current.study
          : current.alternateStudy,
    };
  }
  function duplicate() {
    const { clockwise, analysis, study, alternateStudy } = current;
    switchTo(
      add(
        {
          design: draft,
          clockwise: !!clockwise,
          analysis,
          study,
          alternateStudy,
        },
        (n) => current.name + " 複製 " + n,
      ),
      "design",
    );
  }
  function create(preset: "human" | "haps") {
    const high = preset === "haps";
    leaveDraft(() =>
      switchTo(
        add(
          { design: high ? haps : humanAircraft, clockwise: false },
          (n) =>
            (high ? "HAPS 20 km " : "人力飛行機 ") + String(n).padStart(2, "0"),
        ),
        "design",
      ),
    );
  }
  function deleteCurrent() {
    const next = remove(id);
    if (next) switchTo(next, "design");
  }

  const ready = cases.filter(hasResult);
  const items = compare
    ? ready.filter((c) => !hidden.includes(c.id))
    : hasResult(current)
      ? analysis
        ? [current, analysis]
        : [current]
      : [];
  function leaveDraft(proceed: () => void) {
    if (dirty) ask({ kind: "discard", proceed });
    else proceed();
  }
  function toggle(caseId: number) {
    hide((prev) =>
      prev.includes(caseId)
        ? prev.filter((i) => i !== caseId)
        : [...prev, caseId],
    );
  }

  function openProject(p: Project, result: CalculatedCase["result"]) {
    const label = p.name.trim() || "名称未設定";
    const { design, analysis, clockwise, study, alternateStudy } = p;
    leaveDraft(() =>
      switchTo(
        add(
          { design, analysis, clockwise, study, alternateStudy, result },
          (n) => (n === 1 ? label : label + " (" + n + ")"),
        ),
        p.view,
      ),
    );
  }

  function changeMode(m: Mode) {
    if (mode !== m) leaveDraft(() => switchTo(current, m));
  }
  function selectCase(c: Case) {
    leaveDraft(() =>
      switchTo(c, performance && c.result ? "analysis" : "design"),
    );
  }
  return {
    confirmation: confirmation && {
      kind: confirmation.kind,
      name: current.name || "名称未設定",
      dismiss: () => ask(undefined),
      accept: () => {
        ask(undefined);
        confirmation.proceed();
      },
    },
    panel,
    header: {
      files: {
        storageError,
        csv: !compare && mode !== "robust" && !range ? output : undefined,
        openProject,
        data: project(
          {
            ...current,
            analysis: performance ? snapshot(draft, range) : current.analysis,
            ...(mode === "robust" ? missionSettings(browserPlan(current)) : {}),
          },
          compare ? "design" : mode,
        ),
        canSave:
          !pending &&
          !busy &&
          !dirty &&
          !error &&
          !!current.result &&
          !(mode === "robust" && invalidStudy),
        canOpen: !busy && !pending && !(mode === "robust" && invalidStudy),
      },
      range,
      mode,
      current,
      busy: busy || pending,
      changeMode,
      compare,
      panel,
      openPanel,
      performance,
    },
    robust: {
      setInvalidStudy,
      cases,
      current,
      selectCase: (c: CalculatedCase) => switchTo(c, "robust"),
      openPanel,
      storageError,
      store: (study: Plan) => update(id, missionSettings(study)),
      inspect: (c: CalculatedCase, d: Design) => switchTo(c, "analysis", d),
      adopt: (design: Design, study: Plan) =>
        switchTo(
          add(
            { design, study, clockwise: current.clockwise },
            (n) => current.name + " 探索案 " + n,
          ),
          "design",
        ),
    },
    sidebar: {
      range,
      current,
      cases,
      selectCase,
      create,
      duplicate,
      performance,
      busy,
      remove: () => ask({ kind: "delete", proceed: deleteCurrent }),
      storageError,
      compare,
      ready,
      hidden,
      toggle,
      error,
      pending,
      previous,
      openPanel,
      dirty,
      reset,
      form: {
        choose,
        current,
        draft,
        edit,
        rename: (name: string) => update(id, { name }),
        invalid,
        performance,
        range,
        changeRange,
        toggleRange,
      },
    },
    results: {
      fraction,
      choose,
      setClockwise: (clockwise: boolean) => update(id, { clockwise }),
      restoreDesign: () => edit(current.design),
      error,
      pending,
      range,
      draft,
      applyPoint,
      compare,
      performance,
      current,
      output,
      dirty,
      analysis,
      items,
      canCompare: ready.length > 1,
      createCopy: duplicate,
      openDesign: (c: CalculatedCase) => switchTo(c, "design"),
    },
  };
}
