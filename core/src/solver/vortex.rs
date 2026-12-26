mod lift;
mod smooth;
use super::*;
use lift::Lift;
use std::{cell::RefCell, rc::Rc};
type Vector = [f64; 3];
fn sub(a: Vector, b: Vector) -> Vector {
    std::array::from_fn(|i| a[i] - b[i])
}
fn dot(a: Vector, b: Vector) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn unit(a: Vector) -> Vector {
    let norm = dot(a, a).sqrt();
    a.map(|v| v / norm)
}
type Matrix = Vec<Vec<[f64; 2]>>;
// Harada §3.1–3.3, prescribed helices convected at the free-stream speed.
// Resolve the near wake in panel widths and the far wake in radians.
fn influence(
    input: &Input,
    centers: &[f64],
    dr: f64,
    length: f64,
    refinement: f64,
) -> Fallible<Matrix> {
    let advance = input.speed / input.omega();
    let end = length * input.radius / advance;
    let mut tracks = Vec::new();
    for blade in 0..input.blades {
        let phase = 2. * PI * blade as f64 / input.blades as f64;
        let mut angle = 0.;
        let mut track = Vec::new();
        loop {
            let (s, c) = (phase + angle).sin_cos();
            track.push([-angle * advance, c, -s]);
            if angle >= end {
                break;
            }
            if track.len() > 4096 {
                return Err("後流の分割上限を超えました。前進率を確認してください");
            }
            let step =
                (0.1 * dr / input.radius.hypot(advance) + 0.07 * angle).min(PI / 48.) / refinement;
            angle = (angle + step).min(end);
        }
        tracks.push(track)
    }
    let mut matrix = vec![vec![[0.; 2]; centers.len()]; centers.len()];
    let mut previous = vec![[0.; 2]; centers.len()];
    let mut edge = previous.clone();
    let mut norms = vec![0.; centers.len()];
    for j in 0..=centers.len() {
        edge.fill([0.; 2]);
        let r = input.hub + j as f64 * dr;
        for track in &tracks {
            let offset = |[x, u, v]: Vector| [x, r * u, r * v];
            let mut a = offset(track[0]);
            for (norm, y) in norms.iter_mut().zip(centers) {
                *norm = ((a[1] - y).powi(2) + a[2].powi(2)).sqrt();
            }
            for &point in &track[1..] {
                let b = offset(point);
                let l = sub(b, a);
                let bb = b[0] * b[0] + b[2] * b[2];
                let ab = a[0] * b[0] + a[2] * b[2];
                // Finite vortex segment in endpoint form. Adjacent segments
                // share one distance. Only the radial offset varies by station.
                for ((e, norm), &y) in edge.iter_mut().zip(&mut norms).zip(centers) {
                    let ay = a[1] - y;
                    let by = b[1] - y;
                    let nb = (bb + by * by).sqrt();
                    let product = *norm * nb;
                    let denom = product + (ab + ay * by);
                    let cx = ay * l[2] - a[2] * l[1];
                    let cz = a[0] * l[1] - ay * l[0];
                    let scale = if denom > 1e-6 * product {
                        (*norm + nb) / (product * denom)
                    } else {
                        // Nearly antiparallel endpoints lose precision in the sum.
                        let cy = a[2] * l[0] - a[0] * l[2];
                        let cross2 = cx * cx + cy * cy + cz * cz;
                        if cross2 == 0. {
                            0.
                        } else {
                            dot(sub(unit([b[0], by, b[2]]), unit([a[0], ay, a[2]])), l) / cross2
                        }
                    };
                    e[0] += cx * scale;
                    e[1] += cz * scale;
                    *norm = nb;
                }
                a = b;
            }
        }
        if j > 0 {
            for ((row, e), prev) in matrix.iter_mut().zip(&edge).zip(&previous) {
                row[j - 1] = [(e[0] - prev[0]) / (4. * PI), (e[1] - prev[1]) / (4. * PI)];
            }
        }
        std::mem::swap(&mut previous, &mut edge);
    }
    Ok(matrix)
}

#[derive(PartialEq)]
struct MeshKey {
    radius: f64,
    hub: f64,
    blades: u32,
    advance: f64,
    count: usize,
    length: f64,
    refinement: f64,
}

// Each worker retains at most one matrix, shared across pitch changes.
thread_local! {
    static LAST_MESH: RefCell<Option<(MeshKey, Rc<Matrix>)>> = const { RefCell::new(None) };
}

fn velocity(row: &[[f64; 2]], g: &[f64], u: f64, w: f64) -> [f64; 2] {
    row.iter()
        .zip(g)
        .fold([u, w], |[x, z], (k, g)| [x - k[0] * g, z - k[1] * g])
}
struct Wake<'a> {
    d: &'a Input,
    lift: Option<Lift>,
    k: Rc<Matrix>,
    sections: Vec<Section>,
    centers: Vec<f64>,
    dr: f64,
}
impl<'a> Wake<'a> {
    fn new(d: &'a Input) -> Fallible<Self> {
        Self::mesh(d, N, 20., 1.)
    }
    fn mesh(d: &'a Input, count: usize, length: f64, refinement: f64) -> Fallible<Self> {
        let dr = d.span() / count as f64;
        let centers: Vec<_> = (0..count).map(|i| d.hub + (i as f64 + 0.5) * dr).collect();
        let key = MeshKey {
            radius: d.radius,
            hub: d.hub,
            blades: d.blades,
            advance: d.speed / d.omega(),
            count,
            length,
            refinement,
        };
        let k = LAST_MESH.with_borrow_mut(|last| -> Fallible<_> {
            if let Some((saved, k)) = last {
                if *saved == key {
                    return Ok(Rc::clone(k));
                }
            }
            let k = Rc::new(influence(d, &centers, dr, length, refinement)?);
            *last = Some((key, Rc::clone(&k)));
            Ok(k)
        })?;
        let sections = centers.iter().map(|&r| d.section(r)).collect();
        Ok(Self {
            d,
            k,
            lift: None,
            sections,
            centers,
            dr,
        })
    }
    fn speed(&self, i: usize) -> f64 {
        self.centers[i] * self.d.omega()
    }
    fn scale(&self) -> f64 {
        self.d.blades as f64 * self.d.rho * self.dr
    }
    fn induced(&self, g: &[f64]) -> Vec<[f64; 2]> {
        self.k.iter().map(|row| velocity(row, g, 0., 0.)).collect()
    }
    fn drag_ratio(&self, s: &Section, gamma: f64) -> Fallible<f64> {
        if let Some(table) = &self.lift {
            return Ok(table.ratio(gamma, self.d.nu));
        }
        Ok(self.d.operating_point(s, 2. * gamma / s.cl / self.d.nu)?.1 / s.cl)
    }
    // Scale an entire candidate circulation distribution onto P=P_target.
    // Induced velocities are linear in circulation, drag is not.
    fn balance(&self, g: &mut [f64]) -> Fallible<(f64, f64)> {
        let flow = self.induced(g);
        let (mut lo, mut hi) = (0., 1.);
        let mut factor = 1.;
        for _ in 0..80 {
            let (mut t, mut p) = (0., 0.);
            for (i, &[dx, dz]) in flow.iter().enumerate() {
                let a = &self.sections[i];
                let gamma = g[i] * factor;
                let drag = self.drag_ratio(a, gamma)?;
                let x = self.d.speed + factor * dx;
                let z = self.speed(i) + factor * dz;
                t += gamma * (z - drag * x);
                p += gamma * (x + drag * z) * self.speed(i);
            }
            p *= self.scale();
            if (p - self.d.power).abs() < 1e-11 * self.d.power {
                for v in g {
                    *v *= factor
                }
                return Ok((p, t * self.scale()));
            }
            if p < self.d.power {
                lo = factor;
                if hi == factor {
                    hi *= 2.;
                    factor = hi;
                    continue;
                }
            } else {
                hi = factor
            }
            factor = (lo + hi) / 2.;
        }
        Err("渦法の動力制約を満たせません")
    }
    // Gradient of T after imposing the power constraint by radial scaling.
    // Differentiate both the induced velocity and Gamma*Cd(Re)/Cl.
    fn gradient(&self, g: &[f64]) -> Fallible<Vec<f64>> {
        let mut dt = vec![0.; N];
        let mut dp = vec![0.; N];
        for (i, row) in self.k.iter().enumerate() {
            let a = &self.sections[i];
            let wt = self.speed(i);
            let [x, z] = velocity(row, g, self.d.speed, wt);
            let re = 2. * g[i] / a.cl / self.d.nu;
            let e = self.drag_ratio(a, g[i])?;
            let de = if self.d.polar.is_some() {
                let u = 1e-5;
                ((1. + u) * self.drag_ratio(a, g[i] * (1. + u))? - e) / u
            } else if re > 10_000. {
                e * (1. + a.exponent)
            } else {
                e
            };
            dt[i] += z - de * x;
            dp[i] += wt * (x + de * z);
            for (j, &[u, w]) in row.iter().enumerate() {
                dt[j] += g[i] * (e * u - w);
                dp[j] -= wt * g[i] * (u + e * w);
            }
        }
        let along = |v: &[f64]| v.iter().zip(g).map(|(a, b)| a * b).sum::<f64>();
        let multiplier = along(&dt) / along(&dp);
        Ok(dt.iter().zip(dp).map(|(t, p)| t - multiplier * p).collect())
    }
}

pub(super) fn design(d: &Input, p: &mut [Point]) -> Fallible<(f64, f64)> {
    let mut wake = Wake::new(d)?;
    let multi = d.polar.as_ref().is_some_and(|grid| grid.len() > 1);
    if !d.optimize_cl || d.polar.is_none() {
        return optimise(&wake, p, 0, multi);
    }
    let global = Lift::new(d)?;
    let local = multi.then(|| global.local(d));
    let mut best = None;
    for table in [Some(global), local].into_iter().flatten() {
        wake.lift = Some(table);
        // A steep rise in drag at low Re can trap a tip-loaded start at
        // zero root circulation. Rank feasible blades after fixed-power replay.
        for seed in 0..if multi { 4 } else { 1 } {
            let mut trial = p.to_vec();
            if let Ok((power, thrust)) = optimise(&wake, &mut trial, seed, multi) {
                if best.as_ref().is_none_or(|&(_, t, _)| thrust > t) {
                    best = Some((power, thrust, trial));
                }
            }
        }
    }
    let (power, thrust, blade) = best.ok_or("渦法の翼型最適化が収束しません")?;
    p.clone_from_slice(&blade);
    Ok((power, thrust))
}
fn optimise(wake: &Wake, p: &mut [Point], seed: usize, smooth: bool) -> Fallible<(f64, f64)> {
    let d = wake.d;
    // Rising, falling, bell-shaped and flat circulation seeds.
    let mut g: Vec<_> = wake
        .centers
        .iter()
        .map(|r| {
            let x = (r - d.hub) / d.span();
            let shape = match seed {
                1 => 1. - x,
                2 => (x * (1. - x)).sqrt(),
                3 => 1.,
                _ => r / d.radius,
            };
            d.power * shape / (d.radius.powi(2) * d.omega() * d.rho * d.speed * d.blades as f64)
        })
        .collect();
    let mut loads = wake.balance(&mut g)?;
    let mut step = wake.dr;
    for _ in 0..1500 {
        let grad = wake.gradient(&g)?;
        let mut trial: Vec<_> = g
            .iter()
            .zip(grad)
            .map(|(x, y)| (x + step * y).max(0.))
            .collect();
        // A large ascent step may require a Cl outside the table.
        // Backtrack without accepting an infeasible circulation distribution.
        let next = match wake.balance(&mut trial) {
            Err(_) if step > 1e-10 * wake.dr => {
                step *= 0.5;
                continue;
            }
            result => result?,
        };
        if next.1 > loads.1 {
            let gain = next.1 - loads.1;
            g = trial;
            loads = next;
            if gain > 1e-10 * loads.1.abs() {
                step *= 1.3;
                continue;
            }
        } else if step > 1e-10 * wake.dr {
            step *= 0.5;
            continue;
        }
        if loads.1 <= 0. {
            break;
        }
        for (i, a) in p.iter_mut().enumerate() {
            let [x, z] = velocity(&wake.k[i], &g, d.speed, wake.speed(i));
            let mut s = wake.sections[i].clone();
            if let Some(table) = &wake.lift {
                s.cl = table.cl(g[i], d.nu);
            }
            a.r = wake.centers[i];
            a.gamma = g[i];
            a.cl = s.cl;
            a.thickness = s.thickness;
            a.re = 2. * a.gamma / a.cl / d.nu;
            (a.alpha, a.cd) = d.operating_point(&s, a.re)?;
            a.phi = x.atan2(z);
            a.theta = a.alpha + a.phi;

            a.chord = a.re * d.nu / x.hypot(z);
        }
        if smooth {
            return smooth::fit(wake, p);
        }
        return Ok(loads);
    }
    Err("渦法の推力最適化が収束しません")
}

pub(super) fn analyze(d: &Input, p: &mut [Point]) -> Fallible<(f64, f64)> {
    analyze_mesh(&Wake::new(d)?, p)
}
fn analyze_mesh(wake: &Wake, p: &mut [Point]) -> Fallible<(f64, f64)> {
    let d = wake.d;
    let mut g = vec![0.; p.len()];
    for (i, a) in p.iter().enumerate() {
        if (a.r - wake.centers[i]).abs() > d.radius * 1e-7 {
            return Err("渦法の翼素位置が異なります。再設計してください");
        }
        let seed_cl = if d.optimize_cl && d.polar.is_some() {
            0.6
        } else {
            wake.sections[i].cl
        };
        g[i] = 0.5 * a.chord * d.speed.hypot(wake.speed(i)) * seed_cl;
    }
    // Steep tabulated lift gradients need smaller circulation updates.
    let damping = if d.polar.as_ref().is_some_and(|grid| grid.len() > 1) {
        0.1
    } else {
        0.4
    };
    let rate = (damping * wake.dr / p.iter().map(|a| a.chord).fold(0., f64::max)).min(damping);
    for _ in 0..4000 {
        let (mut power, mut thrust, mut residual) = (0., 0., 0.0_f64);
        for (i, a) in p.iter_mut().enumerate() {
            let [x, z] = velocity(&wake.k[i], &g, d.speed, wake.speed(i));
            let w = x.hypot(z);
            a.phi = x.atan2(z);
            a.alpha = a.theta - a.phi;
            a.re = a.chord * w / d.nu;
            let s = &wake.sections[i];
            (a.cl, a.cd) = d.coefficients(s, a.alpha, a.re);
            a.gamma = 0.5 * a.chord * w * a.cl;
            residual = residual.max((a.gamma - g[i]).abs());
            let q = 0.5 * wake.scale() * w * a.chord;
            thrust += q * (a.cl * z - a.cd * x);
            power += q * (a.cl * x + a.cd * z) * wake.speed(i);
        }
        if residual <= 1e-9 * d.radius * d.speed {
            for point in p.iter() {
                d.check_angle(point)?;
            }
            return Ok((power, thrust));
        }
        for (old, a) in g.iter_mut().zip(p.iter()) {
            *old += rate * (a.gamma - *old)
        }
    }
    Err("渦法の性能解析が収束しません")
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn test_input(blades: u32) -> Input {
        let root = json!({"pos":0,"cl":0.6,"zero":0,"slope":6.25,"min":-1.5,"max":2,"cdmin":0.014,"at":0.5,"k":0.004,"reference":100000,"exponent":-0.4,"thickness":0});
        let mut tip = root.clone();
        tip["pos"] = json!(1);
        serde_json::from_value(json!({"method":"Harada","speed":8,"rpm":120,"radius":1.6,"hub":0.2,"power":250,"rho":1.225,"nu":1.46e-5,"blades":blades,"sections":[root,tip]})).unwrap()
    }

    #[test]
    fn pitch_reuses_wake_but_changed_advance_does_not() {
        let mut d = test_input(2);
        let original = Wake::new(&d).unwrap().k;
        d.pitch = 3.;
        assert!(Rc::ptr_eq(&original, &Wake::new(&d).unwrap().k));
        d.rpm *= 1.2;
        let changed = Wake::new(&d).unwrap().k;
        assert_ne!(original, changed);
    }

    #[test]
    fn wake_convergence() {
        // Same smooth physical blade on every grid. No redesign between runs.
        for blades in [2, 3] {
            let d = test_input(blades);
            let run = |n, length, refinement| {
                let wake = Wake::mesh(&d, n, length, refinement).unwrap();
                let mut blade: Vec<_> = wake
                    .centers
                    .iter()
                    .map(|&r| {
                        let f = (r - d.hub) / d.span();
                        Point {
                            r,
                            chord: 0.16 * (PI * f).sin(),
                            theta: d.speed.atan2(d.omega() * r) + 0.14,
                            ..Default::default()
                        }
                    })
                    .collect();
                let (p, t) = analyze_mesh(&wake, &mut blade).unwrap();
                println!("B={blades} N={n} L/R={length} refinement={refinement} T={t:.6} P={p:.6}");
                [t, p]
            };
            let base = run(50, 20., 1.);
            for (coarse, fine) in [
                (run(50, 10., 1.), run(50, 40., 1.)),
                (run(50, 20., 0.5), run(50, 20., 2.)),
                (run(25, 20., 1.), run(100, 20., 1.)),
            ] {
                for j in 0..2 {
                    let delta = (base[j] - fine[j]).abs();
                    assert!(delta < (coarse[j] - base[j]).abs());
                    assert!(delta / fine[j].abs() < 0.005);
                }
            }
        }
    }
}

#[cfg(test)]
mod harada_test;
