import { eligible, type Report } from "./evaluatePlan";
export type Goal = "floor" | "work";
export function rank(reports: Report[], goal: Goal) {
  return reports.filter(eligible).sort((a, b) => {
    const work = a.energy! - b.energy!,
      margin = b.worst! - a.worst!;
    return goal === "floor" ? margin || work : work || margin;
  });
}
