use super::{Input, Point, N, PI};
impl Input {
    pub(super) fn larrabee(&self, p: &mut [Point]) -> (f64, f64) {
        let (u, w, b) = (self.speed, self.omega(), self.blades as f64);
        let lambda = u / w / self.radius;
        let (mut j1, mut j2) = (0., 0.);
        let mut params = Vec::new();
        for a in p.iter() {
            let x = w * a.r / u;
            let xi = a.r / self.radius;
            let f = b / 2. * (lambda * lambda + 1.).sqrt() / lambda * (1. - xi);
            let loss = 2. / PI * (-f).exp().acos();
            let g = loss * x * x / (1. + x * x);
            let dl = a.cd / a.cl;
            let j = g * (1. + dl * x) * xi / N as f64;
            j1 += 4. * j;
            j2 += 2. * j * x * x / (1. + x * x);
            params.push((x, xi, g, dl, loss));
        }
        let pc = self.power / self.scale() / u;
        let z = j1 / (2. * j2) * ((1. + 4. * j2 * pc / j1 / j1).sqrt() - 1.);
        let (mut t, mut q) = (0., 0.);
        for (a, (x, xi, g, dl, loss)) in p.iter_mut().zip(params) {
            let ad = 0.5 * z / (x * x + 1.);
            let aa = ad * x * x;
            a.gamma = 2. * PI * a.r * z * u * x / (1. + x * x) * loss / b;
            a.chord = 4. * PI / b * lambda * g / (1. + x * x).sqrt() * z / a.cl * self.radius;
            a.phi = (lambda / xi * (1. + z / 2.)).atan();
            a.theta = a.phi + a.alpha;
            let v = w * a.r * (1. - ad);
            a.re = (u * u + v * v).sqrt() * a.chord / self.nu;
            t += self.rho * v * b * a.gamma * (1. - dl / x) * self.dr();
            q += self.rho * u * (1. + aa) * b * a.gamma * (1. + dl * x) * self.dr() * a.r;
        }
        (q * w, t)
    }
}
