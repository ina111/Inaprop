import { useEffect, useState } from "react";
import type { CalculatedCase, Design, Result } from "../model";
import type { Response } from "./protocol";
import { performanceValues } from "../results/performance";
import { rangeDesigns, type Axis } from "./range";
export type Sample = { design: Design } & (
  | { error: string; result?: never; values?: never }
  | {
      error?: never;
      result: Result;
      values: ReturnType<typeof performanceValues>;
    }
);
export function useCurve(
  base: CalculatedCase,
  design: Design,
  axis: Axis,
  lo: number,
  hi: number,
  count: number,
) {
  const [rows, set] = useState<Sample[]>([]);
  const [completed, progress] = useState(0);
  const [failure, fail] = useState("");
  const points = base.result.points;
  useEffect(() => {
    set([]);
    fail("");

    progress(0);
    const requests = rangeDesigns(design, axis, lo, hi, count);
    const samples = new Array<Sample>(count);
    const workers: Worker[] = [];
    const cores = navigator.hardwareConcurrency || 2;
    const size =
      design.method === "NAL" && !design.drive
        ? 1
        : Math.min(count, 8, Math.max(1, cores));
    // Long wakes cost more. Dispatch low speed / high rpm points first.
    let next = 0,
      done = 0,
      lastUpdate = 0;
    let stopped = false;
    function stop() {
      stopped = true;
      for (const worker of workers) worker.terminate();
    }
    function abort() {
      if (stopped) return;
      stop();
      fail("性能曲線を計算できませんでした。");
    }
    function dispatch(worker: Worker) {
      if (next >= count || stopped) return;
      const index = axis === "rpm" ? count - 1 - next : next;
      next++;
      const request = requests[index];
      worker.onmessage = ({ data }: MessageEvent<Response>) => {
        if (stopped) return;
        samples[index] =
          "error" in data
            ? { design: request, error: data.error }
            : {
                design: { ...request, rpm: data.result.rpm },
                result: data.result,
                values: performanceValues(request, data.result),
              };
        done++;
        if (done === count) {
          stop();
          progress(done);
          set(samples);
        } else {
          dispatch(worker);
          const now = performance.now();
          if (now - lastUpdate >= 50) {
            lastUpdate = now;
            progress(done);
          }
        }
      };
      worker.postMessage({ ...request, analysis: points });
    }
    const timer = setTimeout(() => {
      try {
        for (let i = 0; i < size; i++) {
          const worker = new Worker(new URL("./worker.ts", import.meta.url), {
            type: "module",
          });
          workers.push(worker);
          worker.onerror = abort;
          worker.onmessageerror = abort;
          dispatch(worker);
        }
      } catch {
        abort();
      }
    }, 0);
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [points, design, axis, lo, hi, count]);
  return { rows, failure, completed };
}
