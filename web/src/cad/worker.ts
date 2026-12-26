import init from "replicad-opencascadejs";
import wasm from "replicad-opencascadejs/wasm?url";
import { solid } from "./solid";
import type { Job } from "./geometry";
self.onmessage = async ({ data }: MessageEvent<Job>) => {
  try {
    const oc = await init({ locateFile: () => wasm });
    const file = await solid(oc, data);
    self.postMessage({ file });
  } catch (e) {
    self.postMessage({
      error:
        e instanceof Error
          ? e.message
          : "形状の生成に失敗しました。断面範囲またはロフト方法を変更してください。",
    });
  }
};
