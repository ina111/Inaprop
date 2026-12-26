import { calculate } from "../../../core/pkg/inaprop";
import type { Result } from "../model";
import type { Request } from "./protocol";

export function evaluate(input: Request): Result {
  const d = input.catalogThickness
    ? {
        ...input,
        sections: input.sections.map((s) => ({
          ...s,
          thickness: input.catalogThickness!,
        })),
      }
    : input;
  return JSON.parse(calculate(JSON.stringify(d)));
}
