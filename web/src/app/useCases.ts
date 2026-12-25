import { fx63137 } from "../design/fx63137";
import { useState, useEffect } from "react";
import { initial, type Case } from "../model";
const start: Case = { id: 1, name: "人力飛行機 01", design: initial };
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
  return { cases, save, storageError };
}
