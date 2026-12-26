import { saveCsv } from "../results/csv";
import { worstMetric, stages, type Plan } from "./plan";
import { eligible, frontier, type Report } from "./evaluatePlan";
import { condition } from "./format";
const csvText = (s: string) =>
  '"' + s.replace(/^([\s]*[=+@-])/, "'$1").replaceAll('"', '""') + '"';
export function exportStudy(
  reports: Report[],
  p: Plan,
  name: (a: Report) => string,
  energy: boolean,
) {
  const rows = stages(p);
  const front = new Set(frontier(reports, energy));
  saveCsv(
    "Inaprop-study",
    [
      "case,chord_delta_pct,tip_delta_deg,ratio_delta_pct,radius_m,design_rpm,stage,required,speed_m_s,altitude_m,minutes,drive,setting,demand_N,twist_error_deg,Cd_increase_pct,source_loss_pct,rpm,source_rpm,power_W,thrust_N,efficiency_pct,reserve_N,available_W,margin_W,limited,status,total_efficiency_pct,shaft_work_Wh,worst_metric,worst_value,eligible,pareto_x,pareto",
      ...reports.flatMap((r) => {
        const prefix = [
          csvText(name(r)),
          r.variant.chord,
          r.variant.twist,
          r.variant.ratio,
          r.radius,
          r.designRpm,
        ];
        const summary = [
          r.mean,
          r.energy,
          worstMetric(p).key,
          r.worst,
          eligible(r),
          energy ? "shaft_work_Wh" : "total_efficiency_pct",
          front.has(r),
        ];
        if (r.blocked)
          return [
            [...prefix, ...Array(20), csvText(r.blocked), ...summary].join(","),
          ];
        return r.samples.map((a) => {
          const s = rows[a.stage],
            v = a.reading;
          return [
            ...prefix,
            csvText(s.name),
            s.required,
            s.speed,
            s.altitude,
            s.min,
            p.drive?.kind ?? "rpm",
            s.setting,
            s.demand,
            a.stress.angle,
            a.stress.drag,
            a.stress.loss,
            v?.rpm,
            v?.sourceRpm,
            v?.power,
            v?.thrust,
            v?.eta,
            v?.reserve,
            v?.availablePower,
            v?.margin,
            v?.limited,
            csvText(condition(a)),
            ...summary,
          ].join(",");
        });
      }),
    ].join("\r\n"),
  );
}
