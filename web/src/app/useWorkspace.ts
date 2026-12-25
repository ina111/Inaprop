import { useState, useEffect } from "react";
import { useCases } from "./useCases";
import { useSolver } from "../solver/useSolver";
import {
  analysisId,
  hasResult,
  initial,
  haps,
  type Case,
  type CalculatedCase,
} from "../model";
export type Mode = "design" | "analysis" | "compare";
export type Workspace = ReturnType<typeof useWorkspace>;
export function useWorkspace() {
  const { cases, save, storageError } = useCases();
  const { busy, calculate, cancel } = useSolver();
  const [panel, openPanel] = useState(false);
  const [id, select] = useState(cases[0].id);
  const current = cases.find((c) => c.id === id)!;
  const [draft, edit] = useState(current.design);
  const [mode, tab] = useState<Mode>("design");
  const [error, warn] = useState("");
  const [analysis, analyze] = useState<CalculatedCase>();
  const [hidden, hide] = useState<number[]>([]);
  const compare = mode === "compare",
    performance = mode === "analysis";
  const output = performance && analysis ? analysis : current;
  const dirty = JSON.stringify(output.design) !== JSON.stringify(draft);

  function run(c = current, d = draft, perf = performance) {
    warn("");
    calculate(
      { ...d, analysis: perf ? c.result?.points : undefined },
      (data) => {
        if ("error" in data) {
          openPanel(true);
          warn(data.error);
          return;
        }
        openPanel(false);
        window.scrollTo(0, 0);
        document.querySelector("main")?.scrollTo(0, 0);
        const next = { ...c, design: d, result: data.result };
        if (perf) analyze({ ...next, id: analysisId, name: "性能解析" });
        else
          save((prev) =>
            prev.map((a) => (a.id === c.id ? { ...next, name: a.name } : a)),
          );
      },
    );
  }
  useEffect(() => {
    if (!current.result) run();
  }, []);
  function switchTo(c: Case, m = mode) {
    document.querySelector("main")?.scrollTo(0, 0);
    window.scrollTo(0, 0);
    openPanel(false);
    cancel();
    select(c.id);
    tab(m);
    edit(c.design);
    warn("");
    analyze(undefined);
    if (!c.result) run(c, c.design, false);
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
      design: copy ? draft : high ? haps : initial,
    };
    save([...cases, next]);
    switchTo(next, "design");
  }
  function remove() {
    if (!confirm(current.name + " を削除しますか？")) return;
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
  function discard() {
    return !dirty || confirm("未計算の変更を破棄しますか？");
  }
  function rename(name: string) {
    save((prev) => prev.map((c) => (c.id === id ? { ...c, name } : c)));
  }
  function reset() {
    edit(output.design);
    warn("");
  }
  function toggle(caseId: number) {
    hide((prev) =>
      prev.includes(caseId)
        ? prev.filter((i) => i !== caseId)
        : [...prev, caseId],
    );
  }

  function changeMode(m: Mode) {
    if (mode !== m && discard()) switchTo(current, m);
  }
  function selectCase(c: Case) {
    if (discard()) switchTo(c, performance && c.result ? "analysis" : "design");
  }
  return {
    panel,
    header: {
      mode,
      current,
      busy,
      changeMode,
      compare,
      dirty,
      output,
      panel,
      openPanel,
      performance,
      storageError,
    },
    sidebar: {
      current,
      cases,
      selectCase,
      create: (copy: boolean, high = false) => {
        if (copy || discard()) create(copy, high);
      },
      performance,
      busy,
      remove,
      storageError,
      compare,
      ready,
      hidden,
      toggle,
      error,
      cancel,
      run: () => run(),
      dirty,
      reset,
      form: { current, draft, edit, rename, busy, performance },
    },
    results: {
      applyPoint: (d: typeof draft) => {
        edit(d);
        run(current, d, true);
      },
      compare,
      performance,
      current,
      output,
      busy,
      dirty,
      analysis,
      items,
      changeMode,
      createCopy: () => create(true),
    },
  };
}
