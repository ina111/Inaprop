import { useState, useEffect } from "react";
import {
  analysisId,
  type Design,
  type Case,
  type CalculatedCase,
} from "../model";
import { operatingDesign, snapshot } from "../project";
import { defaultRange, rangeError, type RangeSettings } from "../solver/range";
import { inputError } from "../design/validate";
import { useSolver } from "../solver/useSolver";
import type { useCases } from "./useCases";
import type { Mode } from "./useWorkspace";

export function useCalculation(
  current: Case,
  mode: Mode,
  paused: boolean,
  update: ReturnType<typeof useCases>["update"],
) {
  const { busy, calculate, cancel } = useSolver();
  const [draft, setDraft] = useState(current.design);
  const [analysis, analyze] = useState<CalculatedCase>();
  const [solverError, warn] = useState("");
  const performance = mode === "analysis",
    compare = mode === "compare";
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
    if (!pending || paused) return;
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
            else update(current.id, { design, result: data.result });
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
    paused,
    draft,
    current,
    output,
    performance,
    dirty,
    calculate,
    cancel,
    update,
  ]);
  // A saved operating point must never replace the blade's design inputs.
  useEffect(() => {
    if (!performance || error || (!range && (!analysis || dirty))) return;
    const settings = snapshot(draft, range);
    if (JSON.stringify(settings) === JSON.stringify(current.analysis)) return;
    update(current.id, { analysis: settings });
  }, [
    performance,
    error,
    range,
    analysis,
    dirty,
    draft,
    current.analysis,
    current.id,
    update,
  ]);

  function reset() {
    edit(dirty ? output.design : (previous ?? output.design));
    remember(undefined);
  }

  function load(c: Case, m: Mode, point?: Design) {
    remember(undefined);
    const saved = m === "analysis" && !point ? c.analysis : undefined;
    storeRange(saved?.range);
    setRange(saved?.range);
    edit(point ?? (saved ? operatingDesign(c.design, saved) : c.design));
    analyze(undefined);
  }
  return {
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
    applyPoint: (selected: CalculatedCase) => {
      changeRange();
      remember(output.design);
      edit(selected.design);
      analyze({ ...selected, name: "性能解析" });
      window.scrollTo(0, 0);
    },
  };
}
