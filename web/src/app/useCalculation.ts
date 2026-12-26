import { useState, useEffect } from "react";
import type { Case, Design } from "../model";
import { operatingDesign, snapshot } from "../project";
import {
  atValue,
  axisValue,
  environmental,
  curveSize,
  selectedIndex,
  defaultRange,
  rangeError,
  type RangeSettings,
} from "../solver/range";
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
  const [solverError, warn] = useState("");
  const [range, setRange] = useState<RangeSettings>();
  // Keep the cursor separate from the worker input so dragging never restarts a sweep.
  const [cursor, selectValue] = useState<number>();
  const [previous, remember] = useState<typeof draft>();
  const dirty =
    mode === "design" &&
    JSON.stringify(current.design) !== JSON.stringify(draft);
  const invalid = inputError(draft);
  const error =
    invalid?.message ?? (range ? rangeError(range, draft) : solverError);
  const pending = mode === "design" && (dirty || !current.result) && !error;

  function edit(d: typeof draft) {
    cancel();
    warn("");
    setDraft(d);
  }
  useEffect(() => {
    if (!pending || paused) return;
    const timer = setTimeout(
      () => {
        calculate(draft, (data) => {
          if ("error" in data) {
            warn(data.error);
            return;
          }
          if (dirty) remember(current.design);
          update(current.id, { design: draft, result: data.result });
        });
      },
      dirty ? 180 : 0,
    );
    return () => {
      clearTimeout(timer);
      cancel();
    };
  }, [pending, paused, draft, current, dirty, calculate, cancel, update]);

  useEffect(() => {
    if (!range || error) return;
    const settings = snapshot(draft, range);
    if (JSON.stringify(settings) !== JSON.stringify(current.analysis))
      update(current.id, { analysis: settings });
  }, [range, error, draft, current.analysis, current.id, update]);

  function changeRange(next: RangeSettings) {
    if (range && range.axis !== next.axis) {
      let fixed: Design = draft;
      if (!rangeError(range, draft)) {
        const count = curveSize(draft);
        const index = selectedIndex(
          range,
          cursor ?? axisValue(draft, range.axis),
          count,
        );
        const value =
          +range.lower + (+range.upper - +range.lower) * (index / (count - 1));
        fixed = atValue(draft, range.axis, +value.toPrecision(14));
      }
      // A field hidden by the new axis must not leave an uneditable error.
      if (environmental(next.axis)) {
        if (
          invalid?.key &&
          [
            "temperature",
            "pressure",
            "humidity",
            "altitude",
            "rho",
            "nu",
          ].includes(invalid.key)
        ) {
          const { weather, directAir, rho, nu } =
            current.analysis ?? current.design;
          fixed = { ...fixed, weather, directAir, rho, nu };
        }
        next = defaultRange(fixed, next.axis);
      } else if (invalid?.key === next.axis) {
        fixed = { ...fixed, [next.axis]: current.design[next.axis] };
        next = defaultRange(fixed, next.axis);
      }
      setDraft(fixed);
    }
    selectValue(undefined);
    setRange(next);
    document.querySelector("main")?.scrollTo(0, 0);
  }

  function reset() {
    edit(dirty ? current.design : (previous ?? current.design));
    remember(undefined);
  }

  function load(c: Case, m: Mode) {
    remember(undefined);
    selectValue(undefined);
    const saved = m === "analysis" ? c.analysis : undefined;
    const d = saved ? operatingDesign(c.design, saved) : c.design;
    setRange(m === "analysis" ? (saved?.range ?? defaultRange(d)) : undefined);
    edit(d);
  }
  return {
    busy,
    range,
    draft,
    dirty,
    invalid,
    error,
    previous,
    pending,
    edit,
    reset,
    load,
    changeRange,
    cursor,
    selectValue,
    restoreDesign: () => {
      edit(current.design);
      selectValue(undefined);
      setRange(defaultRange(current.design));
    },
  };
}
