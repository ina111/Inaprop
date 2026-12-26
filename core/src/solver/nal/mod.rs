// NAL TR-1071, Appendix B. Isolate the historical discretization and
// iteration order from the converged general-purpose BEM implementation.
use super::{Fallible, Input, Point};
mod table;
#[allow(clippy::approx_constant)]
const PI: f64 = 3.14159; // printed constant, line 150
pub(super) fn radians(deg: f64) -> f64 {
    deg * PI / 180.
}
pub(super) const COUNT: usize = 41;
const LAST: usize = COUNT - 1;
fn weight(i: usize) -> f64 {
    if i == 0 || i == LAST {
        1.
    } else if i % 2 == 1 {
        4.
    } else {
        2.
    }
}
fn loss(d: &Input, r: f64, tip: f64) -> f64 {
    let exponent = d.blades as f64 * (d.radius - r).max(0.) / (2. * d.radius * tip.atan().sin());
    2. / PI * (2. * exponent).exp_m1().sqrt().atan()
}
fn drag_angle(deg: f64) -> f64 {
    if deg < 0. {
        deg - 3.
    } else {
        deg + 4.
    }
}
pub(super) fn limited(p: &Point, narrow: bool) -> bool {
    let alpha = p.alpha * 180. / PI;
    let angle = if narrow { drag_angle(alpha) } else { alpha };
    p.chord > 0. && (!(60000. ..=260000.).contains(&p.re) || !(-19. ..=24.).contains(&angle))
}

// Lines 570–670: Aitken delta-squared on Re = 2 Gamma/(nu Cl).
fn section(k: f64, seed: &mut f64) -> Fallible<(f64, f64, f64)> {
    for _ in 0..80 {
        let mut seq = [0.; 3];
        let mut cl = 0.;
        for re in &mut seq {
            cl = table::sample(*seed, 0.).0;
            *re = k / cl;
            *seed = *re;
        }
        let [x, y, z] = seq;
        if (y - z).abs() < 20. {
            *seed = z.clamp(50000., 350000.);
            return Ok((z, cl, table::sample(*seed, 0.).1));
        }
        let den = 2. * y - x - z;
        if den.abs() > 1e-10 {
            *seed = (y * y - x * z) / den;
        }
    }
    Err("NAL の局所 Re が収束しません")
}

pub(super) fn sample_sections(d: &Input) -> Vec<Point> {
    let omega = d.rpm * PI / 30.;
    let dr = d.span() / LAST as f64;
    (0..COUNT)
        .map(|i| {
            let r = if i == LAST {
                d.radius
            } else {
                d.hub + i as f64 * dr
            };
            Point {
                r,
                phi: d.speed.atan2(omega * r),
                thickness: 0.137,
                ..Default::default()
            }
        })
        .collect()
}

pub(super) fn design(d: &Input, points: &mut [Point]) -> Fallible<(f64, f64)> {
    let omega = d.rpm * PI / 30.;
    let v = d.speed;
    let dr = d.span() / LAST as f64;
    let scale = d.rho * PI * (v * d.radius).powi(2) / 2.;
    let pc = d.power / (scale * v);
    let mut eps = [0.; COUNT];
    let mut w = [0.; COUNT];
    let mut f = [0.; COUNT];
    let mut z = 0.;
    for _ in 0..100 {
        let old = z;
        let tip = points[LAST].phi.tan();
        let mut sums = [0.; 4];
        for (i, p) in points.iter_mut().enumerate() {
            let x = omega * p.r / v;
            let (s, c) = p.phi.sin_cos();
            let a = 0.5 * z * c * (c - eps[i] * s);
            let ap = 0.5 * z * c * (s + eps[i] * c) / x;
            p.phi = (1. + a).atan2(x * (1. - ap));
            w[i] = v * (1. + a).hypot(x * (1. - ap));
            f[i] = loss(d, p.r, tip);
            let (s, c) = p.phi.sin_cos();
            let g = 4. * p.r * x * f[i] * s * c / d.radius.powi(2) * weight(i) * dr / 3.;
            let di = g * (1. - eps[i] * s / c);
            let dj = g * (1. + eps[i] * c / s);
            sums[0] += di;
            sums[1] += di * (s + eps[i] * c) * c / (2. * x);
            sums[2] += dj;
            sums[3] += dj * (c - eps[i] * s) * c / 2.;
        }
        let [i1, i2, j1, j2] = sums;
        z = 2. * pc / (j1 + (j1 * j1 + 4. * pc * j2).sqrt());
        let mut re = 80000.;
        for (i, p) in points.iter_mut().enumerate() {
            p.theta = p.phi;
            if i == LAST {
                eps[i] = eps[i - 1];
                continue;
            }
            p.gamma = 2. * PI * p.r * f[i] * v * z * p.phi.sin() * p.phi.cos() / d.blades as f64;
            (p.re, p.cl, p.cd) = section(2. * p.gamma / d.nu, &mut re)?;
            p.chord = p.re * d.nu / w[i];
            eps[i] = p.cd / p.cl;
        }
        if (1. - old / z).abs() <= 1e-4 {
            return Ok((d.power, scale * z * (i1 - z * i2)));
        }
    }
    Err("NAL の設計反復が収束しません")
}

pub(super) fn analyze(d: &Input, points: &mut [Point]) -> Fallible<(f64, f64)> {
    let omega = d.rpm * PI / 30.;
    let v = d.speed;
    let dr = d.span() / LAST as f64;
    let mut tip = v / (omega * d.radius);
    let mut induction = [[0.; 2]; COUNT];
    let mut sum = [0.; 2];
    // Lines 860–1100 deliberately carry a and a' across radial stations.
    let (mut a, mut ap) = (0., 0.);
    for _ in 0..4 {
        sum = [0.; 2];
        for (i, p) in points.iter_mut().enumerate() {
            if (p.r - d.hub - i as f64 * dr).abs() > 1e-8 * d.radius
                || p.r <= 0.
                || (i == LAST && p.chord != 0.)
            {
                return Err("NAL の半径または翼端形状が不正です");
            }
            let axial = v * (1. + a);
            let tangential = omega * p.r * (1. - ap);
            if axial <= 0. || tangential <= 0. {
                return Err("NAL の正流範囲外です");
            }
            let w = axial.hypot(tangential);
            p.phi = axial.atan2(tangential);
            p.alpha = p.theta - p.phi;
            p.re = w * p.chord / d.nu;
            let degrees = p.alpha * 180. / PI;
            (p.cl, p.cd) = table::sample(p.re, degrees);
            // §6, Fig 23: only the drag branches move, not Cl or the
            // design geometry. Use the opposite shift for the lookup.
            if d.narrow_bucket {
                let source = drag_angle(degrees);
                p.cd = table::sample(p.re, source).1;
            }
            p.cd *= d.drag_factor.unwrap_or(1.);
            p.gamma = 0.5 * w * p.chord * p.cl;
            let f = loss(d, p.r, tip);
            if i == LAST {
                a = 2. * induction[i - 1][0] - induction[i - 2][0];
                ap = 2. * induction[i - 1][1] - induction[i - 2][1];
                tip = p.phi.tan();
            } else {
                let (s, c) = p.phi.sin_cos();
                let q = d.blades as f64 * w * w * p.chord / (2. * PI * p.r * f * v * v);
                let disc = 1. + q * (p.cl * c - p.cd * s);
                if disc < 0. {
                    return Err("NAL の誘導係数に実数解がありません");
                }
                a = (disc.sqrt() - 1.) / 2.;
                ap = q * (p.cl * s + p.cd * c) * v / (4. * omega * p.r * (1. + a));
            }
            induction[i] = [a, ap];
            let flux = weight(i) * (1. + a) * p.r * f;
            sum[0] += flux * a * v;
            sum[1] += flux * ap * (omega * p.r).powi(2);
        }
    }
    let scale = 4. * PI * d.rho * v * dr / 3.;
    Ok((scale * sum[1], scale * sum[0]))
}
