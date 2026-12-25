import { useState, useEffect } from "react";
import { initial, type Case } from "../model";
const start: Case = { id: 1, name: "Prop 01", design: initial };
const storageKey = "inaprop.designs.v1";
function load(): Case[] {
  try {
    const saved: Case[] = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return saved.length
      ? saved.map((c) => ({ ...c, design: { ...initial, ...c.design } }))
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
