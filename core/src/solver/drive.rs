use super::{Deserialize, Fallible, Input, Output, PI};

#[derive(Clone, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub(super) enum Drive {
    Power {
        value: f64,
    },
    Torque {
        value: f64,
    },
    Human {
        curve: Vec<[f64; 2]>,
        ratio: f64,
        efficiency: f64,
    },
    Motor {
        curve: Vec<[f64; 2]>,
        ratio: f64,
        efficiency: f64,
    },
}
impl Drive {
    // All residuals are shaft watts. Ratio = prop rpm / source rpm.
    fn available(&self, rpm: f64) -> f64 {
        match self {
            Self::Power { value } => *value,
            Self::Torque { value } => value * rpm * PI / 30.,
            Self::Human {
                curve,
                ratio,
                efficiency,
            }
            | Self::Motor {
                curve,
                ratio,
                efficiency,
            } => {
                let n = rpm / ratio;
                let i = curve
                    .partition_point(|p| p[0] < n)
                    .clamp(1, curve.len() - 1);
                let [x, y] = curve[i - 1];
                let [u, v] = curve[i];
                let load = y + (v - y) * (n - x) / (u - x);
                let watts = if matches!(self, Self::Motor { .. }) {
                    load * n * PI / 30.
                } else {
                    load
                };
                watts * efficiency / 100.
            }
        }
    }
    pub(super) fn balance(&self, d: &mut Input) -> Fallible<Output> {
        let mut knots = vec![];
        match self {
            Self::Power { value } | Self::Torque { value } => {
                if *value <= 0. {
                    return Err("動力・トルクは正の値を指定してください");
                }
                for i in -12..=12 {
                    knots.push(d.rpm * 1.2_f64.powi(i))
                }
            }
            Self::Human {
                curve,
                ratio,
                efficiency,
            }
            | Self::Motor {
                curve,
                ratio,
                efficiency,
            } => {
                if *ratio <= 0.
                    || *efficiency <= 0.
                    || *efficiency > 100.
                    || curve.len() < 2
                    || curve.iter().any(|p| p[0] < 0. || p[1] < 0.)
                    || curve.windows(2).any(|w| w[0][0] >= w[1][0])
                {
                    return Err("駆動特性の回転数を昇順にし、変速比と伝達効率を確認してください");
                }
                for w in curve.windows(2) {
                    for i in 0..8 {
                        knots.push((w[0][0] + (w[1][0] - w[0][0]) * i as f64 / 8.) * ratio)
                    }
                }
                knots.push(curve.last().unwrap()[0] * ratio);
                if knots[0] < d.rpm && d.rpm < *knots.last().unwrap() {
                    knots.push(d.rpm)
                }
            }
        }
        let target = d.target_thrust;
        let seed = d.rpm;
        knots.retain(|n| *n > 0.);
        knots.sort_by(|a, b| (a - seed).abs().total_cmp(&(b - seed).abs()));
        let mut samples: Vec<(f64, Option<f64>)> = vec![];
        let evaluate = |d: &mut Input, n: f64| -> Fallible<(Output, f64)> {
            d.rpm = n;
            let mut out = d.fixed()?;
            // In thrust control, the drive curve is a ceiling, not a command.
            let diff = if let Some(t) = target {
                out.available_power = Some(self.available(n));
                out.thrust - t
            } else {
                out.power - self.available(n)
            };
            Ok((out, diff))
        };
        let converged = |out: &Output, f: f64| {
            out.power > 0. && f.abs() < 1e-7 * target.unwrap_or(out.power.abs().max(1.))
        };
        for n in knots {
            let i = samples.partition_point(|s| s.0 < n);
            let Ok((out, f)) = evaluate(d, n) else {
                samples.insert(i, (n, None));
                continue;
            };
            if converged(&out, f) {
                return Ok(out);
            }
            samples.insert(i, (n, Some(f)));
            // Use an increasing crossing of load minus supply, or thrust minus target.
            for w in samples.windows(2) {
                let ((mut a, Some(mut fa)), (mut b, Some(mut fb))) = (w[0], w[1]) else {
                    continue;
                };
                if fa >= 0. || fb <= 0. {
                    continue;
                }
                for _ in 0..40 {
                    let x = a + (b - a) * (-fa / (fb - fa)).clamp(0.08, 0.92);
                    let (out, f) = evaluate(d, x)?;
                    if converged(&out, f) {
                        return Ok(out);
                    }
                    if f < 0. {
                        a = x;
                        fa = f
                    } else {
                        b = x;
                        fb = f
                    }
                }
                return Err("運転点が収束しません");
            }
        }
        if target.is_some() {
            return Err("回転数の探索範囲で必要推力に達する運転点が見つかりません");
        }
        Err("探索範囲内に運転点が見つかりません。駆動条件や飛行速度を確認してください")
    }
}
