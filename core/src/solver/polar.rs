use super::{Deserialize, Fallible, Input, Point, Section};

// Common alpha grid per propeller, radians internally and degrees in CSV/JSON.
// Rows in each curve are [alpha_deg, Cl, Cd], including post-stall if available.
#[derive(Deserialize)]
pub(super) struct Curve {
    re: f64,
    rows: Vec<[f64; 3]>,
}
struct Slice<'a> {
    lo: &'a Curve,
    hi: &'a Curve,
    t: f64,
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
    fn coefficients(&self, alpha: f64) -> (f64, f64) {
        let angle = alpha.to_degrees();
        let grid = &self.lo.rows;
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
            return slice.coefficients(alpha);
        }
        let cl = ((alpha - a.zero) * a.slope).clamp(a.min, a.max);
        (cl, a.drag(cl, re))
    }
    pub(super) fn operating_point(&self, a: &Section, re: f64) -> Fallible<(f64, f64)> {
        if let Some(slice) = self.slice(re) {
            return slice.inverse(a.cl);
        }
        Ok((a.zero + a.cl / a.slope, a.drag(a.cl, re)))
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
