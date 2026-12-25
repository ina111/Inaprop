use super::{spline::resample, Fallible, Input, Point, N, PI};
impl Input {
    pub(super) fn bem(&self, p: &mut [Point]) -> Fallible<(f64, f64)> {
        const M: usize = 1000;
        let (u, b) = (self.speed, self.blades as f64);
        let l = u / self.omega() / self.radius;
        let pc = self.power / self.scale() / u;
        let radii: Vec<_> = p.iter().map(|a| a.r).collect();
        let cl = resample(&radii, p.iter().map(|a| a.cl).collect(), M);
        let cd = resample(&radii, p.iter().map(|a| a.cd).collect(), M);
        let xi: Vec<_> = (0..M)
            .map(|i| {
                if i == 0 && self.hub == 0. {
                    1e-6
                } else {
                    i as f64 / (M - 1) as f64 * (1. - self.hub / self.radius)
                        + self.hub / self.radius
                }
            })
            .collect();
        let (mut z, mut step, mut last) = (0.129_f64, 0.01, 0);
        let mut chord = vec![0.; M];
        let mut phi = chord.clone();
        let mut re = chord.clone();
        for _ in 0..4096 {
            let mut sums = [0.; 3];
            let mut prev = [0.; 3];
            for (i, &x) in xi.iter().enumerate() {
                let tan = (1. + z / 2.) * l / x;
                phi[i] = tan.atan();
                let (s, c) = phi[i].sin_cos();
                let f = b / 2. * (1. - x) / (((1. + z / 2.).atan()) * l).sin();
                let loss = 2. / PI * (-f).exp().acos();
                let eps = cd[i] / cl[i];
                let aa = z / 2. * c * c * (1. - eps * tan);
                let wc = 4. * PI * x * self.radius * loss * c * s * u * z / cl[i] / b;
                re[i] = wc / self.nu;
                chord[i] = wc / (u * (1. + aa) / s);
                let g = 4. * x * loss * x / l * c * s;
                let j = g * (1. + eps / tan);
                let values = [j, j / 2. * (1. - eps * tan) * c * c, g * (1. - eps * tan)];
                if i > 0 {
                    for k in 0..3 {
                        sums[k] += (prev[k] + values[k]) * (x - xi[i - 1]) / 2.;
                    }
                }
                prev = values;
            }
            let power = sums[0] * z + sums[1] * z * z;
            // Preserve CulcBEM's use of J2 in Tc until the theory review.
            let thrust = sums[2] * z - sums[1] * z * z;
            if !power.is_finite() {
                break;
            }
            if (pc - power).powi(2) <= 1e-9 {
                let r: Vec<_> = xi.iter().map(|x| x * self.radius).collect();
                let chord = resample(&r, chord, N);
                let phi = resample(&r, phi, N);
                let re = resample(&r, re, N);
                for (i, a) in p.iter_mut().enumerate() {
                    a.chord = chord[i];
                    a.phi = phi[i];
                    a.theta = a.phi + a.alpha;
                    a.re = re[i];
                }
                return Ok((power * self.scale() * u, thrust * self.scale()));
            }
            let dir = if pc > power { 1 } else { -1 };
            if dir == -last {
                step /= 2.;
                last = 0
            } else {
                z += step * dir as f64;
                last = dir
            }
        }
        Err("BEM が収束しません。回転数・速度・動力を確認してください")
    }
}
