// Harada §§3.5–3.6. At a given circulation K = Re Cl = 2 Γ / ν,
// minimising Cd Re is equivalent to minimising Cd/Cl. Tabulate BEFORE
// optimising the wake, so a circulation step also changes section lift.
use super::{Fallible, Input};
const RE: f64 = 300_000.;
const CL: f64 = 1.2;
const STEPS: usize = 40;
const DK: f64 = RE * CL / (STEPS * STEPS) as f64;

#[derive(Clone, Copy)]
struct Sample {
    cl: f64,
    ratio: f64,
}

pub(super) struct Lift(Vec<Sample>);

fn k(i: usize) -> f64 {
    DK * (i * i) as f64
}

fn sample(d: &Input, i: usize, cl: f64) -> Option<Sample> {
    if cl <= 0. {
        return None;
    }
    let cd = d.drag_at(cl, k(i) / cl)?;
    Some(Sample { cl, ratio: cd / cl })
}

impl Lift {
    pub(super) fn new(d: &Input) -> Fallible<Self> {
        let (max_cl, max_re) = d.polar_extent();
        let n = ((max_re * max_cl / DK).sqrt().ceil() as usize).clamp(STEPS, 400);
        let mut values = Vec::with_capacity(n + 1);
        for i in 0..=n {
            let mut best = Sample {
                cl: 0.,
                ratio: f64::INFINITY,
            };
            let mut step = max_cl / 192.;
            for pass in 0..4 {
                let (start, count) = if pass == 0 {
                    (0., 192)
                } else {
                    (best.cl - 9. * step, 17)
                };
                for j in 1..=count {
                    if let Some(v) = sample(d, i, start + j as f64 * step) {
                        if v.ratio < best.ratio {
                            best = v;
                        }
                    }
                }
                step /= 8.;
            }
            if !best.ratio.is_finite() {
                return Err("翼型表から正の揚力を得られません");
            }
            values.push(best);
        }
        Ok(Self(values))
    }

    // §4.2: local alternative starting from Cl* = 0.3 + 0.7 Re*.
    // Penalise squared sines of turns in the normalised Re, Cl plane.
    pub(super) fn local(&self, d: &Input) -> Self {
        let mut v = self.0.clone();
        for (i, value) in v.iter_mut().enumerate() {
            let cl = CL * (0.15 + (0.0225 + 0.7 * k(i) / (RE * CL)).sqrt());
            if let Some(s) = sample(d, i, cl) {
                *value = s;
            }
        }
        // Overlapping smooth perturbations move neighbouring Cl values
        // together before refining each individual sample.
        let mut trial = v.clone();
        let mut score = objective(&v);
        for sweep in 0..60 {
            let step = 0.02 * 0.5_f64.powi(sweep / 10);
            for width in [8, 4, 2, 1] {
                for j in (0..v.len()).step_by(width) {
                    let r = j.saturating_sub(width - 1)..(j + width).min(v.len());
                    for sign in [-1., 1.] {
                        for i in r.clone() {
                            let f = 1. - i.abs_diff(j) as f64 / width as f64;
                            let cl = v[i].cl + sign * step * f;
                            trial[i] = sample(d, i, cl).unwrap_or(v[i]);
                        }
                        let next = objective(&trial);
                        if next < score {
                            score = next;
                            v[r.clone()].copy_from_slice(&trial[r.clone()]);
                            break;
                        }
                        trial[r.clone()].copy_from_slice(&v[r.clone()]);
                    }
                }
            }
        }
        Self(v)
    }
    fn interpolate(&self, gamma: f64, nu: f64) -> Sample {
        let index = (2. * gamma / (nu * DK))
            .sqrt()
            .min((self.0.len() - 1) as f64);
        let i = (index as usize).min(self.0.len() - 2);
        let f = index - i as f64;
        let (a, b) = (self.0[i], self.0[i + 1]);
        Sample {
            cl: a.cl + f * (b.cl - a.cl),
            ratio: a.ratio + f * (b.ratio - a.ratio),
        }
    }
    pub(super) fn ratio(&self, gamma: f64, nu: f64) -> f64 {
        self.interpolate(gamma, nu).ratio
    }
    pub(super) fn cl(&self, gamma: f64, nu: f64) -> f64 {
        self.interpolate(gamma, nu).cl
    }
}
fn objective(v: &[Sample]) -> f64 {
    let mut sum = 0.;
    for (i, s) in v.iter().enumerate() {
        sum += k(i) * s.ratio;
        if i == 0 || i == v.len() - 1 {
            continue;
        }
        let xy = |m: usize| (k(m) / (v[m].cl * RE), v[m].cl / CL);
        let (a, b) = xy(i - 1);
        let (x, y) = xy(i);
        let (c, e) = xy(i + 1);
        let (u, w, h, l) = (x - a, y - b, c - x, e - y);
        // sin² alone also rewards a 180° reversal. Prefer the monotone
        // low-Cl branch here; the global table has no such restriction.
        if u < 0. || w < 0. || h < 0. || l < 0. {
            sum += 10000.;
        }
        sum += 100. * (u * l - w * h).powi(2) / ((u * u + w * w) * (h * h + l * l));
    }
    sum
}
