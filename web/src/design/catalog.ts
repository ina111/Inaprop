import data from "./polars.json?raw";
import type { Curve } from "../model";
import { outlines } from "./outlines";

const polars: Record<string, Curve[]> = JSON.parse(data);
export const catalog = Object.fromEntries(
  Object.entries(outlines).map(([name, shape]) => [
    name,
    { ...shape, polar: polars[name] },
  ]),
);
