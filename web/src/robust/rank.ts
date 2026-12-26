import { eligible, objective, type Report } from "./evaluatePlan";
export type Goal = "efficiency" | "floor" | "work";
export function rank(reports: Report[], goal: Goal) {
  const score = (r: Report) =>
    goal === "floor" ? r.worst! : objective(r, goal === "work");
  return reports
    .filter(eligible)
    .sort(
      (a, b) =>
        score(b) - score(a) ||
        (goal === "floor" ? b.mean! - a.mean! : b.worst! - a.worst!),
    );
}
