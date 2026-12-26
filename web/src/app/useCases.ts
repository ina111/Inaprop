import { fx63137 } from "../design/fx63137";
import { useCallback, useState, useEffect } from "react";
import { humanAircraft, initial, type Case } from "../model";
const start: Case = { id: 1, name: "人力飛行機 01", design: humanAircraft };
const storageKey = "inaprop.designs.v3";
function load(): Case[] {
  try {
    // Geometry and section endpoints changed. Never replay a v1 result against the new solver.
    const current = localStorage.getItem(storageKey);
    const saved: Case[] = JSON.parse(
      current ??
        localStorage.getItem("inaprop.designs.v2") ??
        localStorage.getItem("inaprop.designs.v1") ??
        "[]",
    );
    return saved.length
      ? saved.map((c) => ({
          ...c,
          result: current ? c.result : undefined,
          design: {
            ...initial,
            ...c.design,
            ...(!current && c.design.polarName === "FX63-137"
              ? { polar: fx63137() }
              : {}),
          },
        }))
      : [start];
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
