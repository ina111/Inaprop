use serde::{Deserialize, Serialize};
use std::f64::consts::PI;
mod bem;
mod drive;
mod larrabee;
mod nal;
mod performance;
mod polar;
mod sections;
mod vortex;
const N: usize = 50;
type Fallible<T> = Result<T, &'static str>;
#[derive(Deserialize, Clone)]
struct Section {
    pos: f64,
    cl: f64,
    zero: f64,
    slope: f64,
    min: f64,
    max: f64,
    cdmin: f64,
    at: f64,
    k: f64,
    reference: f64,
    exponent: f64,
    thickness: f64,
}
#[derive(Clone, Copy, Deserialize, PartialEq)]
enum Method {
    Harada,
    Larrabee,
    #[serde(rename = "NAL")]
    Nal,
    #[serde(rename = "BEM")]
    Bem,
    #[serde(other)]
    Unknown,
}

#[derive(Deserialize, Clone)]
pub(super) struct Input {
    method: Method,
    speed: f64,
    rpm: f64,
    radius: f64,
    hub: f64,
    power: f64,
    rho: f64,
    nu: f64,
    blades: u32,
    sections: Vec<Section>,
    polar: Option<Vec<polar::Curve>>,
    cd90: Option<f64>,
    #[serde(default, rename = "optimizeCl")]
    optimize_cl: bool,
    #[serde(default, rename = "narrowBucket")]
    narrow_bucket: bool,
    #[serde(rename = "dragFactor")]
    drag_factor: Option<f64>,
    drive: Option<drive::Drive>,
    #[serde(rename = "targetThrust")]
    target_thrust: Option<f64>,
    smooth: Option<vortex::Smooth>,
    analysis: Option<Vec<Point>>,
    #[serde(default)]
    pitch: f64,
}
#[derive(Serialize, Deserialize, Default, Clone)]
struct Point {
    r: f64,
    chord: f64,
    phi: f64,
    theta: f64,
    gamma: f64,
    re: f64,
    cl: f64,
    cd: f64,
    alpha: f64,
    thickness: f64,
}
#[derive(Serialize)]
pub(super) struct Output {
    #[serde(rename = "availablePower", skip_serializing_if = "Option::is_none")]
    available_power: Option<f64>,
    rpm: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    secondary: Option<Secondary>,
    power: f64,
    thrust: f64,
    efficiency: Option<f64>,
    points: Vec<Point>,
    limited: usize,
    extrapolated: usize,
}

#[derive(Serialize)]
struct Secondary {
    efficiency: f64,
    power: f64,
    thrust: f64,
    limited: usize,
}
impl Input {
    fn omega(&self) -> f64 {
        self.rpm * PI / 30.
    }
    fn span(&self) -> f64 {
        self.radius - self.hub
    }
    fn dr(&self) -> f64 {
        self.span() / (N - 1) as f64
    }
    fn validate(&self) -> Fallible<()> {
        if self
            .drag_factor
            .is_some_and(|f| f <= 0. || self.analysis.is_none())
        {
            return Err("抗力倍率は固定形状の解析で正の値を指定してください");
        }
        let s = &self.sections;
        if self.hub < 0. || self.span() <= 0.0001 {
            return Err("半径はハブ半径より 0.0001 m 以上大きくしてください");
        }
        if [self.speed, self.rpm, self.rho, self.nu, self.power]
            .iter()
            .any(|&v| v <= 0.)
            || !(1..=16).contains(&self.blades)
        {
            return Err("運転条件と空気物性には正の数、翼枚数には 1〜16 の整数を指定してください");
        }
        if s.len() < 2
            || s[0].pos != 0.
            || s.last().unwrap().pos != 1.
            || s.windows(2).any(|w| w[0].pos >= w[1].pos)
        {
            return Err("翼断面の位置は 0 から 1 まで昇順に設定してください");
        }
        if s.iter().any(|a| {
            a.cl <= 0.
                || a.thickness < 0.
                || (self.polar.is_none()
                    && (a.slope <= 0.
                        || a.min > a.max
                        || (self.analysis.is_none() && (a.cl < a.min || a.cl > a.max))
                        || a.reference <= 0.
                        || a.cdmin < 0.
                        || a.k < 0.))
        }) {
            return Err("翼型の揚力係数・上下限・抗力・翼厚・基準 Re を確認してください");
        }
        Ok(())
    }
    pub(super) fn solve(mut self) -> Fallible<Output> {
        if self
            .target_thrust
            .is_some_and(|t| t <= 0. || self.drive.is_none())
        {
            return Err("必要推力は正の値で、駆動側の上限を指定してください");
        }
        if let Some(drive) = self.drive.take() {
            if self.analysis.is_none() {
                return Err("駆動条件には解析形状が必要です");
            }
            return drive.balance(&mut self);
        }
        self.fixed()
    }
    fn fixed(&self) -> Fallible<Output> {
        self.validate()?;
        self.validate_polar()?;
        if self.method == Method::Nal
            && (self.polar.is_some() || self.cd90.is_some() || self.hub <= 0.)
        {
            return Err("NAL 付録B は内蔵の FX63-137 専用です。ハブ半径を正にしてください");
        }
        let mut points = match &self.analysis {
            Some(blade) => self.replay_geometry(blade)?,
            None if self.method == Method::Nal => nal::sample_sections(self),
            None => self.sample_sections(),
        };
        let (power, thrust) = self.evaluate(&mut points)?;
        self.output(points, power, thrust)
    }

    fn replay_geometry(&self, blade: &[Point]) -> Fallible<Vec<Point>> {
        // BEM can replay Appendix B directly on its original 41 stations.
        let valid = match self.method {
            Method::Nal => blade.len() == nal::COUNT,
            Method::Bem => blade.len() == nal::COUNT || blade.len() == N,
            _ => blade.len() == N,
        };
        if !valid {
            return Err("設計データが不足しています");
        }
        if blade.iter().any(|a| a.chord < 0.) || blade.windows(2).any(|pair| pair[1].r <= pair[0].r)
        {
            return Err("解析形状の半径・翼弦を確認してください");
        }
        if matches!(self.method, Method::Larrabee | Method::Bem)
            && ((blade[0].r - self.hub).abs() > self.radius * 1e-7
                || (blade[blade.len() - 1].r - self.radius).abs() > self.radius * 1e-7)
        {
            return Err("解析形状の半径が設計条件と一致しません");
        }
        let pitch = match self.method {
            Method::Nal => nal::radians(self.pitch),
            _ => self.pitch.to_radians(),
        };
        let mut points = blade.to_vec();
        for point in &mut points {
            point.theta += pitch;
        }
        Ok(points)
    }

    fn evaluate(&self, points: &mut [Point]) -> Fallible<(f64, f64)> {
        match (self.method, self.analysis.is_some()) {
            (Method::Larrabee, false) => self.design_momentum(points, bem::Model::Larrabee),
            (Method::Bem, false) => self.design_momentum(points, bem::Model::Adkins),
            (Method::Larrabee | Method::Bem, true) => self.analyze_momentum(points),
            (Method::Nal, false) => nal::design(self, points),
            (Method::Nal, true) => nal::analyze(self, points),
            (Method::Harada, false) => vortex::design(self, points),
            (Method::Harada, true) => vortex::analyze(self, points),
            (Method::Unknown, _) => Err("設計法を選んでください"),
        }
    }

    fn secondary(&self, points: &[Point]) -> Fallible<Option<Secondary>> {
        if self.analysis.is_some() || self.method != Method::Harada {
            return Ok(None);
        }
        let Some(speed) = self.smooth.as_ref().and_then(|s| s.secondary) else {
            return Ok(None);
        };
        let alt = Self {
            speed,
            pitch: 0.,
            analysis: Some(points.to_vec()),
            ..self.clone()
        };
        let result = alt.fixed()?;
        Ok(Some(Secondary {
            efficiency: result.efficiency.ok_or("第2速度の効率が未定義です")?,
            power: result.power,
            thrust: result.thrust,
            limited: result.limited,
        }))
    }

    fn output(&self, p: Vec<Point>, power: f64, thrust: f64) -> Fallible<Output> {
        let efficiency = (power > 0. && thrust >= 0.).then(|| thrust * self.speed / power * 100.);
        if !thrust.is_finite()
            || efficiency.is_some_and(|v| !v.is_finite())
            || !power.is_finite()
            || (self.analysis.is_none() && power <= 0.)
            || p.iter().any(|a| {
                a.chord < 0.
                    || ![a.chord, a.re, a.phi, a.theta, a.gamma, a.alpha, a.cl, a.cd]
                        .iter()
                        .all(|v| v.is_finite())
            })
        {
            return Err("計算が収束しません。設計条件を変更してください");
        }
        Ok(Output {
            available_power: None,
            secondary: self.secondary(&p)?,
            rpm: self.rpm,
            power,
            thrust,
            efficiency,
            limited: p
                .iter()
                .filter(|a| {
                    if self.method == Method::Nal {
                        nal::limited(a, self.narrow_bucket && self.analysis.is_some())
                    } else {
                        self.limits(a)
                    }
                })
                .count(),
            extrapolated: p.iter().filter(|a| self.extrapolates(a)).count(),
            points: p,
        })
    }
}
