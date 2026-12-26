use super::{analyze_mesh, Fallible, Point, Wake, N};
use serde::Deserialize;

#[derive(Deserialize, Clone)]
pub(crate) struct Smooth {
    // Minimum chord in metres at each solver station, derived from the outline.
    minimum: Option<Vec<f64>>,
    pub(crate) secondary: Option<f64>,
}

// Uniform cubic B-spline, with control values obtained by local averaging.
// Extrapolate linearly at the ends so that linear twist is reproduced.
fn spline(values: &[f64]) -> Vec<f64> {
    let mut c = vec![];
    for k in 0..=7 {
        let i = k * 7;
        let n = 3.min(i).min(N - 1 - i);
        c.push(values[i - n..=i + n].iter().sum::<f64>() / (2 * n + 1) as f64);
    }
    c.push(2. * c[7] - c[6]);
    c.insert(0, 2. * c[0] - c[1]);
    (0..N)
        .map(|i| {
            let j = (i / 7).min(6);
            let t = i as f64 / 7. - j as f64;
            (c[j] * (1. - t).powi(3)
                + c[j + 1] * (4. - 6. * t * t + 3. * t.powi(3))
                + c[j + 2] * (4. - 6. * (1. - t).powi(2) + 3. * (1. - t).powi(3))
                + c[j + 3] * t.powi(3))
                / 6.
        })
        .collect()
}

fn match_power(w: &Wake, blade: &mut [Point]) -> Fallible<(f64, f64)> {
    let target = w.d.power;
    let mut previous = None;
    let mut pitch = 0.;
    for _ in 0..18 {
        let (p, t) = analyze_mesh(w, blade)?;
        if (p - target).abs() < 1e-8 * target {
            return Ok((p, t));
        }
        let slope = match previous {
            Some((last, angle)) if pitch != angle => (p - last) / (pitch - angle),
            _ => target / 0.12,
        };
        if slope <= 0. {
            return Err("動力に対応する取付角が見つかりません");
        }
        previous = Some((p, pitch));
        let step = ((target - p) / slope).clamp(-0.08, 0.08);
        pitch += step;
        for a in blade.iter_mut() {
            a.theta += step
        }
    }
    Err("動力の調整が収束しません")
}
// Small dimensionless penalties used only to rank candidates. Never subtract
// them from reported efficiency. A forward slope check is a stall proxy.
fn quality(w: &Wake, blade: &[Point], efficiency: f64) -> f64 {
    let mut penalty = 0.;
    for (a, s) in blade.iter().zip(&w.sections) {
        if w.d.limits(a) {
            penalty += 0.02;
        }
        if a.chord > 0. {
            let step = 1_f64.to_radians();
            let lift = |delta| w.d.coefficients(s, a.alpha + delta, a.re).0;
            if lift(step) <= a.cl || lift(2. * step) <= lift(step) {
                penalty += 0.04;
            }
        }
    }
    efficiency - penalty / N as f64
}
impl Smooth {
    pub(super) fn fit(&self, w: &Wake, p: &mut [Point]) -> Fallible<(f64, f64)> {
        let d = w.d;
        let other = self.secondary.map(|speed| {
            let mut alt = d.clone();
            alt.speed = speed;
            alt
        });
        if self
            .minimum
            .as_ref()
            .is_some_and(|v| v.len() != N || v.iter().any(|x| *x < 0.))
            || self.secondary.is_some_and(|v| v <= 0.)
        {
            return Err("桁の条件と評価速度を確認してください");
        }
        let extra = other.as_ref().map(Wake::new).transpose()?;
        let chord = spline(&p.iter().map(|a| a.chord).collect::<Vec<_>>());
        let mut best = f64::NEG_INFINITY;
        let mut loads = None;
        let mut winner = vec![];
        for scale in [0.85, 1., 1.15, 1.3] {
            let mut trial = p.to_vec();
            let mut angles = vec![];
            for (i, a) in trial.iter_mut().enumerate() {
                let min = self.minimum.as_ref().map_or(0., |v| v[i]);
                let c = chord[i] * scale;
                // Smooth maximum keeps the spar floor even at a transition.
                a.chord = 0.5 * (min + c + (min - c).hypot(0.12 * min));
                let mut s = w.sections[i].clone();
                let speed = d.speed.hypot(w.speed(i));
                s.cl = 2. * a.gamma / (speed * a.chord).max(1e-12);
                let alpha = d
                    .operating_point(&s, speed * a.chord / d.nu)
                    .map_or(a.alpha, |v| v.0);
                angles.push(a.phi + alpha);
            }
            for (a, t) in trial.iter_mut().zip(spline(&angles)) {
                a.theta = t
            }
            let Ok((power, thrust)) = match_power(w, &mut trial) else {
                continue;
            };
            let mut score = quality(w, &trial, thrust * d.speed / power);
            if let Some(alt) = &extra {
                let mut second = trial.clone();
                let Ok((p2, t2)) = analyze_mesh(alt, &mut second) else {
                    continue;
                };
                if p2 <= 0. || t2 <= 0. {
                    continue;
                }
                score = (score + quality(alt, &second, t2 * alt.d.speed / p2)) / 2.;
            }
            // Penalise changes in slope of twist and chord, normalised by span station spacing.
            for v in trial.windows(3) {
                let bend = (v[0].chord - 2. * v[1].chord + v[2].chord) / w.dr;
                let twist = v[0].theta - 2. * v[1].theta + v[2].theta;
                score -= (0.02 * bend * bend + twist * twist) / N as f64;
            }
            if thrust > 0. && score > best {
                best = score;
                loads = Some((power, thrust));
                winner = trial
            }
        }
        let result = loads.ok_or(
            "滑らかな形状で指定動力・正の推力を満たせません。桁の寸法や評価速度を確認してください",
        )?;
        p.clone_from_slice(&winner);
        Ok(result)
    }
}
