import init, { calculate } from "../../../core/pkg/inaprop";
import type { Request, Response } from "./protocol";
const ready = init();
self.onmessage = async ({ data }: MessageEvent<Request>) => {
  let reply: Response;
  try {
    await ready;
    reply = { result: JSON.parse(calculate(JSON.stringify(data))) };
  } catch (error) {
    reply = { error: String(error) };
  }
  self.postMessage(reply);
};
