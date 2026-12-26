import { useEffect, useState, useRef, useCallback } from "react";
import type { Request, Response } from "./protocol";
export function useSolver() {
  const worker = useRef<Worker | null>(null);
  const [busy, wait] = useState(false);
  const cancel = useCallback(() => {
    worker.current?.terminate();
    worker.current = null;
    wait(false);
  }, []);

  useEffect(() => () => worker.current?.terminate(), []);
  const calculate = useCallback(
    (input: Request, complete: (reply: Response) => void) => {
      cancel();
      wait(true);
      function finish(reply: Response) {
        if (worker.current !== w) return;
        cancel();
        complete(reply);
      }
      const failed = () => finish({ error: "計算コアを起動できませんでした" });
      let w: Worker;
      try {
        w = new Worker(new URL("./worker.ts", import.meta.url), {
          type: "module",
        });
        worker.current = w;
        w.onerror = failed;
        w.onmessageerror = failed;
        w.onmessage = ({ data }: MessageEvent<Response>) => finish(data);
        w.postMessage(input);
      } catch {
        cancel();
        complete({ error: "計算コアを起動できませんでした" });
      }
    },
    [cancel],
  );
  return { busy, calculate, cancel };
}
