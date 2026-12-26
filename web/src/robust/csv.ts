import { saveCsv } from "../results/csv";
import { stages, type Plan } from "./plan";
import type { Report } from "./evaluatePlan";
import { condition } from "./format";
const csvText = (s: string) =>
  '"' + s.replace(/^([\s]*[=+@-])/, "'$1").replaceAll('"', '""') + '"';
export function exportStudy(
  reports: Report[],
  p: Plan,
  name: (a: Report) => string,
) {
  const rows = stages(p);
  saveCsv(
    "Inaprop-study",
    [
      "case,chord_delta_pct,tip_delta_deg,ratio_delta_pct,stage,required,speed_m_s,altitude_m,minutes,drive,setting,demand_N,twist_error_deg,Cd_increase_pct,source_loss_pct,rpm,source_rpm,power_W,thrust_N,efficiency_pct,reserve_N,limited,status",
      ...reports.flatMap((r) => {
        const prefix = [
          csvText(name(r)),
          r.variant.chord,
          r.variant.twist,
          r.variant.ratio,
        ];
        if (r.blocked)
          return [[...prefix, ...Array(18), csvText(r.blocked)].join(",")];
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
            v?.limited,
            csvText(condition(a)),
          ].join(",");
        });
      }),
    ].join("\r\n"),
  );
}
