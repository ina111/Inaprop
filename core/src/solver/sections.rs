use super::{Input, Point, Section, N};

impl Section {
    // Analytic polar only. Avoid a singular power law at unloaded endpoints.
    pub(super) fn drag(&self, cl: f64, re: f64) -> f64 {
        (self.cdmin + self.k * (cl - self.at).powi(2))
            * (re.max(10_000.) / self.reference).powf(self.exponent)
    }
}
impl Input {
    // Section positions refer to the active span, from hub (0) to tip (1).
    pub(super) fn section(&self, r: f64) -> Section {
        let s = &self.sections;
        let pos = ((r - self.hub) / self.span()).clamp(0., 1.);
        let j = s.partition_point(|v| v.pos < pos).max(1);
        let (a, b) = (&s[j - 1], &s[j]);
        let t = (pos - a.pos) / (b.pos - a.pos);
        let mix = |f: fn(&Section) -> f64| f(a) * (1. - t) + f(b) * t;
        Section {
            pos,
            cl: mix(|v| v.cl),
            zero: mix(|v| v.zero),
            slope: mix(|v| v.slope),
            min: mix(|v| v.min),
            max: mix(|v| v.max),
            cdmin: mix(|v| v.cdmin),
            at: mix(|v| v.at),
            k: mix(|v| v.k),
            reference: mix(|v| v.reference),
            exponent: mix(|v| v.exponent),
            thickness: mix(|v| v.thickness),
        }
    }
    pub(super) fn sample_sections(&self) -> Vec<Point> {
        (0..N)
            .map(|i| {
                let r = if i == N - 1 {
                    self.radius
                } else {
                    self.hub + self.dr() * i as f64
                };
                let s = self.section(r);
                Point {
                    r,
                    cl: s.cl,
                    cd: s.drag(s.cl, s.reference),
                    alpha: s.zero + s.cl / s.slope,
                    thickness: s.thickness,
                    ..Default::default()
                }
            })
            .collect()
    }
}
