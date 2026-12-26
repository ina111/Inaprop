use super::{Deserialize, Fallible, Input, Point, Section};

// Common alpha grid per propeller, radians internally and degrees in CSV/JSON.
// Rows in each curve are [alpha_deg, Cl, Cd], including post-stall if available.
#[derive(Deserialize, Clone)]
pub(super) struct Curve {
    re: f64,
    rows: Vec<[f64; 3]>,
}
struct Slice<'a> {
    lo: &'a Curve,
    hi: &'a Curve,
    t: f64,
}
// Viterna equations, Wind Turbine Post-Stall Airfoil Performance Characteristics Guidelines. Match the signed endpoint
// independently on each side, including any measured post-stall branch.
fn viterna(alpha: f64, edge: [f64; 3], cd90: f64) -> (f64, f64) {
    let (se, ce) = edge[0].to_radians().sin_cos();
    let (s, c) = alpha.sin_cos();
    let a = (edge[1] - cd90 * se * ce) * se / (ce * ce);
    let b = (edge[2] - cd90 * se * se) / ce;
    (cd90 * s * c + a * c * c / s, cd90 * s * s + b * c)
}

impl Slice<'_> {
    fn row(&self, i: usize) -> [f64; 3] {
        let a = self.lo.rows[i];
        let b = self.hi.rows[i];
        [
            a[0],
            a[1] + self.t * (b[1] - a[1]),
            a[2] + self.t * (b[2] - a[2]),
        ]
    }
    fn coefficients(&self, alpha: f64, cd90: Option<f64>) -> (f64, f64) {
        let angle = alpha.to_degrees();
        let grid = &self.lo.rows;
        if let Some(cd) = cd90 {
            let last = grid.len() - 1;
            if angle < grid[0][0] || angle > grid[last][0] {
                // Trial angles can exceed 90 degrees during root finding.
                // Reject such points on convergence, never report a clamped solution.
                let edge = self.row(if angle < 0. { 0 } else { last });
                return viterna(alpha.clamp(-super::PI / 2., super::PI / 2.), edge, cd);
            }
        }
        let j = grid
            .partition_point(|a| a[0] < angle)
            .clamp(1, grid.len() - 1);
        let a = self.row(j - 1);
        let b = self.row(j);
        let u = ((angle - a[0]) / (b[0] - a[0])).clamp(0., 1.);
        (a[1] + u * (b[1] - a[1]), a[2] + u * (b[2] - a[2]))
    }
    fn inverse(&self, cl: f64) -> Fallible<(f64, f64)> {
        // Prefer the lowest drag positive-slope crossing if there are multiple branches.
        let mut best = None;
        let mut a = self.row(0);
        for i in 1..self.lo.rows.len() {
            let b = self.row(i);
            if b[1] > a[1] && a[1] <= cl && cl <= b[1] {
                let u = (cl - a[1]) / (b[1] - a[1]);
                let cd = a[2] + u * (b[2] - a[2]);
                if best.is_none_or(|(_, v)| cd < v) {
                    best = Some(((a[0] + u * (b[0] - a[0])).to_radians(), cd))
                }
            }
            a = b;
        }
        best.ok_or("設計 Cl が翼型ポーラの正勾配領域にありません")
    }
}
impl Input {
    pub(super) fn validate_polar(&self) -> Fallible<()> {
        let Some(grid) = &self.polar else {
            return Ok(());
        };
        if grid.is_empty()
            || grid.windows(2).any(|w| w[0].re >= w[1].re)
            || grid.iter().any(|c| {
                c.re <= 0.
                    || c.rows.len() < 2
                    || c.rows.len() != grid[0].rows.len()
                    || c.rows.windows(2).any(|w| w[0][0] >= w[1][0])
                    || c.rows
                        .iter()
                        .zip(&grid[0].rows)
                        .any(|(a, b)| a[0] != b[0] || a[2] < 0.)
            })
        {
            return Err("翼型ポーラは正の Re、共通の昇順迎角、非負の Cd が必要です");
        }
        if let Some(cd) = self.cd90 {
            let rows = &grid[0].rows;
            if cd <= 0.
                || rows[0][0] >= 0.
                || rows[0][0] <= -90.
                || rows.last().unwrap()[0] <= 0.
                || rows.last().unwrap()[0] >= 90.
            {
                return Err(
                    "Viterna 外挿には正の Cd90 と −90°〜0°、0°〜90° の内側に両端の迎角が必要です",
                );
            }
        }
        Ok(())
    }
    pub(super) fn extrapolates(&self, p: &Point) -> bool {
        self.cd90.is_some()
            && p.chord > 0.
            && self.polar.as_ref().is_some_and(|grid| {
                let rows = &grid[0].rows;
                p.alpha.to_degrees() < rows[0][0] || p.alpha.to_degrees() > rows.last().unwrap()[0]
            })
    }
    pub(super) fn check_angle(&self, p: &Point) -> Fallible<()> {
        if self.extrapolates(p) && p.alpha.abs() > super::PI / 2. {
            return Err("Viterna 外挿の適用範囲（迎角 ±90°）を超えています");
        }
        Ok(())
    }
    fn slice(&self, re: f64) -> Option<Slice<'_>> {
        let grid = self.polar.as_ref()?;
        let j = grid.partition_point(|c| c.re < re);
        let lo = &grid[j.saturating_sub(1)];
        let hi = &grid[j.min(grid.len() - 1)];
        let t = if hi.re > lo.re {
            (re - lo.re) / (hi.re - lo.re)
        } else {
            0.
        };
        Some(Slice { lo, hi, t })
    }
    pub(super) fn coefficients(&self, a: &Section, alpha: f64, re: f64) -> (f64, f64) {
        if let Some(slice) = self.slice(re) {
            let (cl, cd) = slice.coefficients(alpha, self.cd90);
            return (cl, cd * self.drag_factor.unwrap_or(1.));
        }
        let cl = ((alpha - a.zero) * a.slope).clamp(a.min, a.max);
        (cl, a.drag(cl, re) * self.drag_factor.unwrap_or(1.))
    }
    pub(super) fn operating_point(&self, a: &Section, re: f64) -> Fallible<(f64, f64)> {
        if let Some(slice) = self.slice(re) {
            return slice.inverse(a.cl);
        }
        Ok((a.zero + a.cl / a.slope, a.drag(a.cl, re)))
    }
    // Power balancing changes circulation after each lift search. Keep the
    // updated chord inside the upper Reynolds limit throughout that iteration.
    pub(super) fn bounded_lift(&self, s: &Section, gamma: f64) -> Section {
        let mut a = s.clone();
        if let Some(grid) = &self.polar {
            if self.optimize_cl && grid.len() > 1 {
                let floor = 2. * gamma / self.nu / grid.last().unwrap().re;
                a.cl = a.cl.max(floor * (1. + 1e-12));
            }
        }
        a
    }
    // At fixed circulation K = Re Cl = 2 Gamma / nu. Blade drag is
    // proportional to Cd/Cl, with Re changing for every trial Cl.
    pub(super) fn best_lift(&self, a: &Section, gamma: f64) -> Fallible<f64> {
        let Some(grid) = &self.polar else {
            return Ok(a.cl);
        };
        if gamma == 0. {
            return Ok(a.cl);
        }
        let k = 2. * gamma / self.nu;
        let mut cl = a.cl;
        let mut ratio = self.operating_point(a, k / cl)?.1 / cl;
        let max = grid
            .iter()
            .flat_map(|c| &c.rows)
            .map(|r| r[1])
            .fold(0., f64::max);
        // With multiple curves search only within the measured Reynolds
        // interval. A single curve is explicitly independent of Reynolds.
        let (min, max) = if grid.len() > 1 {
            (k / grid.last().unwrap().re, max.min(k / grid[0].re))
        } else {
            (0., max)
        };
        if min >= max {
            return Ok(a.cl);
        }
        // Scan globally before refining near the best positive-slope crossing.
        let mut step = (max - min) / 256.;
        for pass in 0..4 {
            let (base, count) = if pass == 0 {
                (min - step, 257)
            } else {
                (cl - 8. * step, 16)
            };
            for i in 1..=count {
                let trial = base + i as f64 * step;
                if trial <= 0. || trial < min || trial > max {
                    continue;
                }
                if let Ok((_, cd)) = self.slice(k / trial).unwrap().inverse(trial) {
                    if cd / trial < ratio {
                        ratio = cd / trial;
                        cl = trial;
                    }
                }
            }
            step /= 8.;
        }
        Ok(cl)
    }
    pub(super) fn limits(&self, p: &Point) -> bool {
        if p.chord == 0. {
            return false;
        }
        if let Some(grid) = &self.polar {
            let rows = &grid[0].rows;
            let alpha = p.alpha.to_degrees();
            return p.re < grid[0].re
                || p.re > grid[grid.len() - 1].re
                || alpha < rows[0][0]
                || alpha > rows[rows.len() - 1][0];
        }
        let a = self.section(p.r);
        let raw = (p.alpha - a.zero) * a.slope;
        (p.re < 10000. && a.exponent != 0.) || raw < a.min || raw > a.max
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn signed_viterna_matches_both_edges_and_broadside() {
        let curve = Curve {
            re: 100000.,
            rows: vec![[-15., -0.6, 0.15], [0., 0.3, 0.02], [20., 1.0, 0.24]],
        };
        let sl = Slice {
            lo: &curve,
            hi: &curve,
            t: 0.,
        };
        for edge in [curve.rows[0], curve.rows[2]] {
            let sign = edge[0].signum();
            let a = edge[0].to_radians();
            let (cl, cd) = sl.coefficients(a + sign * 1e-10, Some(1.8));
            assert!((cl - edge[1]).abs() < 1e-8 && (cd - edge[2]).abs() < 1e-8);
            let (cl, cd) = sl.coefficients(sign * 90f64.to_radians(), Some(1.8));
            assert!(cl.abs() < 1e-12 && (cd - 1.8).abs() < 1e-12);
            for i in 0..90 {
                let alpha = sign * (i as f64).to_radians();
                if alpha.abs() <= a.abs() {
                    assert_eq!(
                        sl.coefficients(alpha, None),
                        sl.coefficients(alpha, Some(1.8))
                    );
                } else {
                    let (cl, cd) = sl.coefficients(alpha, Some(1.8));
                    assert!(cd >= 0. && cl * sign > 0.);
                }
            }
        }
    }
}
