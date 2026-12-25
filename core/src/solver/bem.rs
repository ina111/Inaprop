// Adkins & Liebeck (1994), Eqs. 7–21. Integrate dimensional loads, so
// the hub enters only as the inner integration limit, not a disk area.
use super::{Fallible, Input, Point, PI};
pub(super) fn loss(blades: f64, xi: f64, sin_tip: f64) -> f64 {
    let f = blades * (1. - xi).max(0.) / (2. * sin_tip);
    2. / PI * (-f).exp().acos()
}
#[derive(Clone, Copy)]
pub(super) enum Model {
    Adkins,
    Larrabee,
}

impl Input {
    // Returns dP/dr and dT/dr. Both methods prescribe circulation but
    // Larrabee uses uninduced flow for G and the light-load expansion.
    fn station(&self, r: f64, z: f64, model: Model, p: &mut Point) -> Fallible<(f64, f64)> {
        let foil = self.section(r);
        let v = self.speed;
        let b = self.blades as f64;
        let wt = self.omega() * r;
        let factor = 1. + z / 2.;
        let light = matches!(model, Model::Larrabee);
        let pitch = v * if light { 1. } else { factor };
        let sin_tip = pitch / pitch.hypot(self.omega() * self.radius);
        let f = loss(b, r / self.radius, sin_tip);
        let w0 = pitch.hypot(wt);
        let (s, c) = (pitch / w0, wt / w0);
        let gamma = 2. * PI * r * f * c * s * v * z / b;
        let wc = 2. * gamma / foil.cl;
        let re = wc / self.nu;
        let (alpha, cd) = self.operating_point(&foil, re)?;
        let e = cd / foil.cl;

        let phi = (v * factor).atan2(wt);
        let (axial, swirl, w) = if light {
            let (a, ap) = super::larrabee::induction(z, s, c);
            (a, ap, w0)
        } else {
            let a = z / 2. * c * (c - e * s);
            // cos(phi)/x = sin(phi)/(1+z/2), regular even at r=0.
            let ap = z / (2. * factor) * s * (s + e * c);
            (a, ap, v * (1. + a) / s)
        };
        *p = Point {
            r,
            chord: wc / w,
            phi,
            theta: phi + alpha,
            gamma,
            re,
            cl: foil.cl,
            cd,
            alpha,
            thickness: foil.thickness,
        };
        let lift = self.rho * b * gamma;
        // wt*(1-e*tan) is finite at the axis. The swirl term gives I2,
        // distinct from the axial term J2 in the power equation.
        Ok((
            lift * v * (1. + axial) * (1. + e * wt / pitch) * wt,
            lift * (1. - swirl) * (wt - e * pitch),
        ))
    }

    pub(super) fn design_momentum(
        &self,
        points: &mut [Point],
        model: Model,
    ) -> Fallible<(f64, f64)> {
        const M: usize = 2048;
        let loads = |z: f64| -> Fallible<(f64, f64)> {
            let mut point = Point::default();
            let (mut p, mut t) = (0., 0.);
            // Cosine mesh resolves the square-root loss function near the tip.
            let mut left = self.hub;
            for i in 1..=M {
                let right = self.hub + self.span() * 0.5 * (1. - (PI * i as f64 / M as f64).cos());
                let (dp, dt) = self.station((left + right) / 2., z, model, &mut point)?;
                p += dp * (right - left);
                t += dt * (right - left);
                left = right;
            }
            Ok((p, t))
        };
        let (mut lo, mut hi) = (0., 1.);
        while hi < 128. && loads(hi)?.0 < self.power {
            hi *= 2.;
        }
        for _ in 0..70 {
            let z = (lo + hi) / 2.;
            let (power, thrust) = loads(z)?;
            if !power.is_finite() {
                break;
            }
            if (power - self.power).abs() < 1e-9 * self.power {
                if thrust <= 0. || thrust * self.speed > power {
                    return Err("設計負荷が適用範囲外です");
                }
                for p in points {
                    self.station(p.r, z, model, p)?;
                }
                return Ok((power, thrust));
            }
            if power > self.power {
                hi = z
            } else {
                lo = z
            }
        }
        Err("指定動力を満たす解が見つかりません")
    }
}
