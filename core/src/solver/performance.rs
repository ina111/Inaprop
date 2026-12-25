// Off-design propeller BEM. Project the axial and tangential momentum
// equations onto the local velocity and its normal. This avoids dividing
// by cos(phi) and the singular induction-factor denominators at low load.
use super::{bem::loss, Fallible, Input, Point, PI};

impl Input {
    fn element(&self, p: &mut Point) -> Fallible<(f64, f64)> {
        let r = p.r;
        let wt = self.omega() * r;
        let v = self.speed;
        let section = self.section(r);
        let b = self.blades as f64;
        let sigma = if r > 0. {
            b * p.chord / (2. * PI * r)
        } else {
            0.
        };
        let mut lo = 0.;
        let mut hi = PI / 2.;
        let mut w = v.hypot(wt);
        for _ in 0..72 {
            let phi = if p.chord == 0. {
                v.atan2(wt)
            } else {
                (lo + hi) / 2.
            };
            let (s, c) = phi.sin_cos();
            // Continue the local helical pitch to the tip for the Prandtl factor.
            let h = r * s;
            let tip_sin = h / h.hypot(self.radius * c);
            let f = if p.chord == 0. {
                1.
            } else {
                loss(b, r / self.radius, tip_sin)
            };
            let factor = sigma / (4. * s * f);
            let alpha = p.theta - phi;

            let parallel = v * s + wt * c;
            // W (1 + sigma Cd / (4 F sin phi)) = V sin phi + omega r cos phi.
            let mut settled = false;
            for _ in 0..60 {
                let (_, cd) = self.coefficients(&section, alpha, w * p.chord / self.nu);
                let next = parallel / (1. + factor * cd);
                if (next - w).abs() < 1e-10 * parallel {
                    w = next;
                    settled = true;
                    break;
                }
                w = next;
            }
            if !settled {
                return Err("局所レイノルズ数の反復が収束しません");
            }
            let (cl, cd) = self.coefficients(&section, alpha, w * p.chord / self.nu);
            let residual = wt * s - v * c - factor * cl * w;
            if residual.abs() < 1e-9 * v.hypot(wt) {
                p.phi = phi;
                p.alpha = alpha;
                self.check_angle(p)?;
                p.cl = cl;
                p.re = w * p.chord / self.nu;
                p.cd = cd;
                p.gamma = 0.5 * w * p.chord * cl;
                let q = 0.5 * self.rho * b * w * w * p.chord;
                return Ok((q * (cl * s + p.cd * c) * wt, q * (cl * c - p.cd * s)));
            }
            if residual > 0. {
                hi = phi
            } else {
                lo = phi
            }
        }
        Err("正流域に流入角の解がありません。取付角と運転条件を確認してください")
    }

    pub(super) fn analyze_momentum(&self, points: &mut [Point]) -> Fallible<(f64, f64)> {
        let (mut power, mut thrust) = (0., 0.);
        // Composite two-point Gauss quadrature. Integrate inside the intervals,
        // never at the singular tip. A zero-chord tip approaches as sqrt(R-r).
        for pair in points.windows(2) {
            let (a, b) = (&pair[0], &pair[1]);
            let dr = b.r - a.r;
            for t in [0.5 - 0.5 / 3f64.sqrt(), 0.5 + 0.5 / 3f64.sqrt()] {
                let r = a.r + t * dr;
                let chord = if b.chord == 0. && b.r == self.radius {
                    a.chord * (1. - t).sqrt()
                } else {
                    a.chord * (1. - t) + b.chord * t
                };
                let mut local = Point {
                    r,
                    chord,
                    theta: a.theta * (1. - t) + b.theta * t,
                    ..Default::default()
                };
                let (dp, dt) = self.element(&mut local)?;
                power += dp * dr / 2.;
                thrust += dt * dr / 2.;
            }
        }
        for a in points {
            // For a finite-chord cut tip use the limiting interior station for display.
            let r = a.r;
            if a.chord > 0. {
                a.r = r.clamp(1e-6 * self.radius, (1. - 1e-6) * self.radius)
            }
            self.element(a)?;
            a.r = r;
        }
        Ok((power, thrust))
    }
}
