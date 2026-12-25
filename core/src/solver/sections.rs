use super::{Input, Point, Section, N};
impl Input {
    pub(super) fn sample_sections(&self) -> Vec<Point> {
        let s = &self.sections;
        let mut p = Vec::new();
        for i in 0..N {
            // WingSection.Transration samples at i/n, while geometry uses i/(n-1).
            let x = i as f64 / N as f64 + 1e-11;
            let j = s.partition_point(|v| v.pos < x);
            let (a, b) = (&s[j - 1], &s[j]);
            let mix = |f: fn(&Section) -> f64| f(a) + (f(b) - f(a)) * (x - a.pos) / (b.pos - a.pos);
            let cl = mix(|v| v.cl);
            let cd = (mix(|v| v.k) * (cl - mix(|v| v.at)).powi(2) + mix(|v| v.cdmin))
                * (100000. / mix(|v| v.reference)).powf(mix(|v| v.exponent));
            let alpha = cl / mix(|v| v.slope) + mix(|v| v.zero);
            let r = if i == 0 && self.hub == 0. {
                1e-6
            } else if i == N - 1 {
                self.radius
            } else {
                self.hub + self.dr() * i as f64
            };
            p.push(Point {
                r,
                cl,
                cd,
                alpha,
                thickness: mix(|v| v.thickness),
                ..Default::default()
            });
        }
        p
    }
}
