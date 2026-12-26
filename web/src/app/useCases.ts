import { useCallback, useState, useEffect } from "react";
import { theoryDesign } from "../project";
import { humanAircraft, type Case } from "../model";
const start: Case = { id: 1, name: "人力飛行機 01", design: humanAircraft };
const storageKey = "inaprop.designs.v6";
function load(): Case[] {
  try {
    const current = localStorage.getItem(storageKey);
    if (current) {
      const cases: Case[] = JSON.parse(current);
      return cases.length ? cases : [start];
    }
    // Earlier Harada results predate the circulation-dependent lift tables.
    const saved: Case[] = JSON.parse(
      localStorage.getItem("inaprop.designs.v5") ??
        localStorage.getItem("inaprop.designs.v4") ??
        "[]",
    );
    if (!saved.length) return [start];
    return saved.map(({ id, name, design, analysis, clockwise, result }) => {
      const next = theoryDesign(design);
      return {
        id,
        name,
        design: next,
        analysis,
        clockwise,
        result:
          next !== design || (design.method === "Harada" && !!design.polar)
            ? undefined
            : result,
      };
    });
  } catch {
    return [start];
  }
}
export function useCases() {
  const [cases, save] = useState<Case[]>(load);
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(cases));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [cases]);
  const update = useCallback((id: number, patch: Partial<Omit<Case, "id">>) => {
    save((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);
  function add(input: Omit<Case, "id" | "name">, label: (n: number) => string) {
    const taken = new Set(cases.map((c) => c.name));
    let n = 1;
    while (taken.has(label(n))) n++;
    const next = {
      ...input,
      id: Math.max(Date.now(), ...cases.map((c) => c.id + 1)),
      name: label(n),
    };
    save((prev) => [...prev, next]);
    return next;
  }
  function remove(id: number) {
    const next = cases.filter((c) => c.id !== id);
    if (!next.length) return;
    save(next);
    return next[0];
  }
  return { cases, add, update, remove, storageError };
}
