import { eligible, objective, type Report } from "./evaluatePlan";
export type Goal = "efficiency" | "floor" | "work";
export function rank(reports: Report[], goal: Goal, energy = goal === "work") {
  const score = (r: Report) =>
    goal === "floor" ? r.worst! : objective(r, goal === "work");
  return reports
    .filter(eligible)
    .sort(
      (a, b) =>
        score(b) - score(a) ||
        (goal === "floor"
          ? objective(b, energy) - objective(a, energy)
          : b.worst! - a.worst!),
    );
}
