import data from "./airfoils.json?raw";
import type { Design } from "../model";
import type { Outline } from "../cad/outline";
export const outlines: Record<string, Outline & { thickness: number }> =
  JSON.parse(data);

export function selectedFoil(d: Design) {
  return d.catalogThickness && d.polar && Object.hasOwn(outlines, d.polarName)
    ? outlines[d.polarName]
    : undefined;
}
