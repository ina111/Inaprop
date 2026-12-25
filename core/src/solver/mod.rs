use serde::{Deserialize, Serialize};
use std::f64::consts::PI;
mod bem;
mod larrabee;
mod sections;
mod spline;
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
#[derive(Deserialize)]
pub(super) struct Input {
    method: String,
    speed: f64,
    rpm: f64,
    radius: f64,
    hub: f64,
    power: f64,
    rho: f64,
    nu: f64,
    blades: u32,
    sections: Vec<Section>,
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
    power: f64,
    thrust: f64,
    efficiency: f64,
    points: Vec<Point>,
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
    fn scale(&self) -> f64 {
        0.5 * self.rho * self.speed.powi(2) * PI * self.span().powi(2)
    }

    fn validate(&self) -> Fallible<()> {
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
            a.slope <= 0.
                || a.cl <= 0.
                || a.cl < a.min
                || a.cl > a.max
                || a.reference <= 0.
                || a.cdmin < 0.
                || a.k < 0.
                || a.thickness < 0.
        }) {
            return Err("翼型の揚力係数・上下限・抗力・翼厚・基準 Re を確認してください");
        }
        Ok(())
    }
    pub(super) fn solve(&self) -> Fallible<Output> {
        self.validate()?;
        let mut p;
        let (power, thrust) = if let Some(base) = &self.analysis {
            if base.len() != N {
                return Err("設計データが不足しています");
            }
            p = base.clone();
            for a in &mut p {
                a.theta += self.pitch.to_radians();
            }
            vortex::analyze(self, &mut p)?
        } else {
            p = self.sample_sections();
            match self.method.as_str() {
                "Larrabee" => self.larrabee(&mut p),
                "BEM" => self.bem(&mut p)?,
                "Harada" => vortex::design(self, &mut p)?,
                _ => return Err("設計法を選んでください"),
            }
        };
        let efficiency = thrust * self.speed / power * 100.;
        if !efficiency.is_finite()
            || power <= 0.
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
            power,
            thrust,
            efficiency,
            points: p,
        })
    }
}
