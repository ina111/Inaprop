import type { Design, Point, Result } from "../model";
export type Request = Design & { analysis?: Point[] };
export type Response = { result: Result } | { error: string };
