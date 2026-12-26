import init from "../../../core/pkg/inaprop";
import { evaluatePlan, type Job, type Update } from "./evaluatePlan";
const ready = init();
const send = (u: Update) => self.postMessage(u);
self.onmessage = async ({ data }: MessageEvent<Job>) => {
  try {
    await ready;
    let tick = 0;
    const report = evaluatePlan(data, () => send({ tick: ++tick }));
    send({ report });
  } catch (e) {
    send({ error: String(e) });
  }
};
