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
  const [failure, fail] = useState("");
  const points = base.result.points;
  useEffect(() => {
    set([]);
    fail("");

    let worker: Worker | undefined;
    const abort = () => {
      worker?.terminate();
      fail("性能曲線を計算できませんでした。");
    };
    const requests = rangeDesigns(design, axis, lo, hi, count);
    const samples: Sample[] = [];
    function next() {
      if (!worker) return;
      const request = requests[samples.length];
      worker.onmessage = ({ data }: MessageEvent<Response>) => {
        if ("error" in data)
          samples.push({ design: request, error: data.error });
        else {
          const { result } = data;
          samples.push({
            design: { ...request, rpm: result.rpm },
            result,
            values: performanceValues(request, result),
          });
        }
        set([...samples]);
        if (samples.length < count) next();
        else worker?.terminate();
      };
      worker.postMessage({ ...request, analysis: points });
    }
    const timer = setTimeout(() => {
      try {
        worker = new Worker(new URL("../solver/worker.ts", import.meta.url), {
          type: "module",
        });
        worker.onerror = abort;
        worker.onmessageerror = abort;
        next();
      } catch {
        abort();
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [points, design, axis, lo, hi, count]);
  return { rows, failure };
}
