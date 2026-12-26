import { operatingDesign, project, snapshot, type Project } from "../project";
import { defaultPlan } from "../robust/plan";
import type { Plan } from "../robust/plan";
import {
  defaultRange,
  rangeError,
  type RangeSettings,
} from "../design/SweepFields";
import { inputError } from "../design/validate";
import { useState, useEffect } from "react";
import { useCases } from "./useCases";
import { useSolver } from "../solver/useSolver";
import {
  analysisId,
  hasResult,
  initial,
  haps,
  type Case,
  type Design,
  type CalculatedCase,
} from "../model";
export type Mode = "robust" | "design" | "analysis" | "compare";
export type Workspace = ReturnType<typeof useWorkspace>;
export function useWorkspace() {
  const { cases, save, storageError } = useCases();
  const { busy, calculate, cancel } = useSolver();
  const [confirmation, ask] = useState<{
    kind: "delete" | "discard";
    proceed: () => void;
  }>();
  const [fraction, choose] = useState(0.75);
  const [panel, openPanel] = useState(false);
  const [id, select] = useState(cases[0].id);
  const current = cases.find((c) => c.id === id)!;
  const [draft, setDraft] = useState(current.design);
  const [mode, tab] = useState<Mode>("design");
  const [solverError, warn] = useState("");
  const [analysis, analyze] = useState<CalculatedCase>();
  const [invalidStudy, setInvalidStudy] = useState(false);
  const [hidden, hide] = useState<number[]>([]);
  const compare = mode === "compare",
    performance = mode === "analysis";
  const output = performance && analysis ? analysis : current;
  const [lastRange, storeRange] = useState<RangeSettings>();
  const [range, setRange] = useState<RangeSettings>();
  function changeRange(next?: RangeSettings) {
    cancel();
    warn("");
    if (next && !rangeError(next)) storeRange(next);
    setRange(next);
    document.querySelector("main")?.scrollTo(0, 0);
  }
  function toggleRange() {
    changeRange(
      range
        ? undefined
        : draft.drive && lastRange?.axis === "rpm"
          ? defaultRange(draft)
          : (lastRange ?? defaultRange(draft)),
    );
  }
  const dirty =
    !range && JSON.stringify(output.design) !== JSON.stringify(draft);

  const invalid = inputError(draft);
  const error = invalid?.message ?? (range ? rangeError(range) : solverError);
  const [previous, remember] = useState<typeof draft>();
  const needsRun =
    !range &&
    !compare &&
    (dirty || !current.result || (performance && !analysis));
  const pending = needsRun && !error;
  function edit(d: typeof draft) {
    cancel();
    warn("");
    setDraft(d);
  }
  useEffect(() => {
    // Keep the draft and saved case stable until the user decides.
    if (!pending || confirmation) return;
    const timer = setTimeout(
      () => {
        calculate(
          {
            ...draft,
            analysis: performance ? current.result?.points : undefined,
          },
          (data) => {
            if ("error" in data) {
              warn(data.error);
              return;
            }
            if (dirty) remember(output.design);
            const design = draft.drive
              ? { ...draft, rpm: data.result.rpm }
              : draft;
            if (draft.drive) setDraft(design);
            const next = { ...current, design, result: data.result };
            if (performance)
              analyze({ ...next, id: analysisId, name: "性能解析" });
            else
              save((prev) =>
                prev.map((a) =>
                  a.id === current.id ? { ...next, name: a.name } : a,
                ),
              );
          },
        );
      },
      dirty ? 180 : 0,
    );
    return () => {
      clearTimeout(timer);
      cancel();
    };
  }, [
    pending,
    confirmation,
    draft,
    current,
    output,
    performance,
    dirty,
    calculate,
    cancel,
    save,
  ]);
  // A saved operating point must never replace the blade's design inputs.
  useEffect(() => {
    if (!performance || error || (!range && (!analysis || dirty))) return;
    const settings = snapshot(draft, range);
    if (JSON.stringify(settings) === JSON.stringify(current.analysis)) return;
    save((prev) =>
      prev.map((c) => (c.id === id ? { ...c, analysis: settings } : c)),
    );
  }, [
    performance,
    error,
    range,
    analysis,
    dirty,
    draft,
    current.analysis,
    id,
    save,
  ]);

  function switchTo(c: Case, m = mode, restore = true) {
    document.querySelector("main")?.scrollTo(0, 0);
    window.scrollTo(0, 0);
    openPanel(false);
    document.querySelector("aside")?.scrollTo(0, 0);
    remember(undefined);
    const saved = m === "analysis" && restore ? c.analysis : undefined;
    storeRange(saved?.range);
    setRange(saved?.range);
    select(c.id);
    tab(m);
    edit(saved ? operatingDesign(c.design, saved) : c.design);
    analyze(undefined);
  }
  function create(copy: boolean, high = false) {
    let n = 1;
    const name = () =>
      copy
        ? current.name + " 複製 " + n
        : (high ? "HAPS 20 km " : "人力飛行機 ") + String(n).padStart(2, "0");
    while (cases.some((c) => c.name === name())) n++;
    const next = {
      id: Date.now(),
      name: name(),
      clockwise: copy && !!current.clockwise,
      analysis: copy ? current.analysis : undefined,
      study: copy ? current.study : undefined,
      design: copy ? draft : high ? haps : initial,
    };
    save([...cases, next]);
    switchTo(next, "design");
  }
  function remove() {
    if (cases.length < 2) return;
    const next = cases.filter((c) => c !== current);
    save(next);
    switchTo(next[0], "design");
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
  function rename(name: string) {
    save((prev) => prev.map((c) => (c.id === id ? { ...c, name } : c)));
  }
  function reset() {
    edit(dirty ? output.design : (previous ?? output.design));
    remember(undefined);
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
    let name = label,
      n = 2;
    while (cases.some((c) => c.name === name)) name = label + " (" + n++ + ")";
    const next: CalculatedCase = {
      id: Date.now(),
      name,
      design: p.design,
      analysis: p.analysis,
      clockwise: p.clockwise,
      study: p.study,
      result,
    };
    leaveDraft(() => {
      save((prev) => [...prev, next]);
      switchTo(next, p.view);
    });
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
            study:
              current.study ??
              (mode === "robust" ? defaultPlan(current.design) : undefined),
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
      store: (study: Plan) =>
        save((prev) => prev.map((c) => (c.id === id ? { ...c, study } : c))),
      inspect: (c: CalculatedCase, d: Design) => {
        switchTo(c, "analysis", false);
        edit(d);
      },
      adopt: (design: Design, study: Plan) => {
        let i = 1;
        const prefix = current.name + " 探索案 ";
        while (cases.some((c) => c.name === prefix + i)) i++;
        const next: Case = {
          name: prefix + i,
          id: Date.now(),
          clockwise: current.clockwise,
          design,
          study,
        };
        save([...cases, next]);
        switchTo(next, "design");
      },
    },
    sidebar: {
      range,
      current,
      cases,
      selectCase,
      create: (copy: boolean, high = false) => {
        if (copy) create(true);
        else leaveDraft(() => create(false, high));
      },
      performance,
      busy,
      remove: () => ask({ kind: "delete", proceed: remove }),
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
        rename,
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
      setClockwise: (clockwise: boolean) =>
        save((prev) =>
          prev.map((c) => (c.id === id ? { ...c, clockwise } : c)),
        ),
      restoreDesign: () => edit(current.design),
      error,
      pending,
      range,
      draft,
      toggleRange,
      applyPoint: (selected: CalculatedCase) => {
        changeRange();
        remember(output.design);
        edit(selected.design);
        analyze({ ...selected, name: "性能解析" });
        window.scrollTo(0, 0);
      },
      compare,
      performance,
      current,
      output,
      dirty,
      analysis,
      items,
      changeMode,
      canCompare: ready.length > 1,
      createCopy: () => create(true),
    },
  };
}
