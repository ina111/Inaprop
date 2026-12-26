import data from "./airfoils.json?raw";
import type { Curve, Design } from "../model";
type Airfoil = {
  width: number[];
  camber: number[];
  thickness: number;
  polar: Curve[];
};
export const catalog: Record<string, Airfoil> = JSON.parse(data);
export function selectedFoil(d: Design) {
  return d.catalogThickness && d.polar ? catalog[d.polarName] : undefined;
}
