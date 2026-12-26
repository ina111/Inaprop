import { eligible, type Report } from "./evaluatePlan";
export type Goal = "efficiency" | "floor" | "work";
export function rank(reports: Report[], goal: Goal) {
  const score = (r: Report) =>
    Number(
      (goal === "work"
        ? -r.energy!
        : goal === "floor"
          ? r.worst!
          : r.mean!
      ).toPrecision(6),
    );
  return reports
    .filter(eligible)
    .sort(
      (a, b) =>
        score(b) - score(a) ||
        (goal === "floor" ? b.mean! - a.mean! : b.worst! - a.worst!),
    );
}
