import { useEffect, useState } from "react";
import type { CalculatedCase } from "../model";
import { stages, stresses, candidateCount, variants, type Plan } from "./plan";
import type { Report, Update } from "./evaluatePlan";

export function useStudy(
  items: CalculatedCase[],
  plan: Plan,
  invalid: string | undefined,
) {
  const [search, setSearch] = useState(false);
  const [cancelled, cancel] = useState(false);
  const [reports, set] = useState<Report[]>([]);
  const [progress, mark] = useState(0);
  const [revision, restart] = useState(0);
  const [failure, fail] = useState("");
  const per = stages(plan).length * stresses(plan).length;
  const count = items.length + (search ? candidateCount(plan) - 1 : 0);
  useEffect(() => {
    if (cancelled) return;
    set([]);
    mark(0);
    fail("");
    if (invalid) return;
    const workers: Worker[] = [];
    let disposed = false;
    const cleanup = () => {
      disposed = true;
      workers.forEach((w) => w.terminate());
    };
    const timer = setTimeout(() => {
      const jobs = variants(plan)
        .slice(0, search ? undefined : 1)
        .flatMap((variant, i) =>
          (i ? items.slice(0, 1) : items).map((item) => ({
            item,
            plan,
            variant,
          })),
        );
      // Keep candidate IDs stable even when faster solves finish first.
      const complete: Report[] = [];
      const ticks = jobs.map(() => 0);
      let next = 0,
        visible = 0;
      const stop = (message: string) => {
        cleanup();
        fail(message);
      };
      const dispatch = (worker: Worker) => {
        if (next === jobs.length) {
          worker.terminate();
          return;
        }
        const i = next++;
        worker.onmessage = ({ data }: MessageEvent<Update>) => {
          if (disposed) return;
          if ("error" in data) return stop(data.error);
          if ("tick" in data) {
            ticks[i] = data.tick;
          } else {
            ticks[i] = per;
            complete[i] = data.report;
            if (visible === i) {
              while (complete[visible]) visible++;
              set(complete.slice(0, visible));
            }
            dispatch(worker);
          }
          mark(ticks.reduce((a, b) => a + b, 0));
        };
        worker.postMessage(jobs[i]);
      };
      try {
        const size = Math.min(
          jobs.length,
          3,
          Math.max(1, (navigator.hardwareConcurrency || 2) - 1),
        );
        for (let i = 0; i < size; i++) {
          const worker = new Worker(new URL("./worker.ts", import.meta.url), {
            type: "module",
          });
          workers.push(worker);
          worker.onerror = () => stop("評価用ワーカーを起動できません。");
          dispatch(worker);
        }
      } catch (e) {
        stop(String(e));
      }
    }, 280);
    return () => {
      clearTimeout(timer);
      cleanup();
    };
  }, [items, plan, invalid, search, cancelled, per, revision]);
  const finished = progress === per * count && reports.length === count;
  const running = search && !finished && !cancelled && !failure;
  function status() {
    if (failure) return search ? "探索に失敗しました" : "評価失敗";
    if (cancelled) return "探索を停止しました";
    if (finished) return search ? "探索完了" : "評価完了";
    return search ? "候補を計算中" : "評価中";
  }
  return {
    reports,
    finished,
    running,
    status: status(),
    progress,
    total: per * count,
    search,
    failure,
    reset: () => {
      set([]);
      mark(0);
      cancel(false);
      setSearch(false);
    },
    start: () => {
      restart((n) => n + 1);
      cancel(false);
      setSearch(true);
    },
    stop: () => cancel(true),
  };
}
