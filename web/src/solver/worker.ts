import { evaluate } from "./evaluate";
import init from "../../../core/pkg/inaprop";
import type { Request, Response } from "./protocol";
const ready = init();
self.onmessage = async ({ data }: MessageEvent<Request>) => {
  let reply: Response;
  try {
    await ready;
    reply = { result: evaluate(data) };
  } catch (error) {
    reply = { error: String(error) };
  }
  self.postMessage(reply);
};
