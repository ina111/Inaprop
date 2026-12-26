import { minimumChord } from "../design/spar";
import init, { calculate } from "../../../core/pkg/inaprop";
import type { Request, Response } from "./protocol";
const ready = init();
self.onmessage = async ({ data }: MessageEvent<Request>) => {
  let reply: Response;
  try {
    await ready;
    // Override only the worker copy so switching back restores custom sections.
    if (data.catalogThickness)
      for (const section of data.sections)
        section.thickness = data.catalogThickness;
    reply = {
      result: JSON.parse(
        calculate(
          JSON.stringify({
            ...data,
            smooth:
              data.smooth && !data.analysis
                ? { ...data.smooth, minimum: minimumChord(data) }
                : undefined,
          }),
        ),
      ),
    };
  } catch (error) {
    reply = { error: String(error) };
  }
  self.postMessage(reply);
};
