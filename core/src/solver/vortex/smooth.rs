use super::{analyze_mesh, Fallible, Point, Wake, N};

// Uniform cubic B-spline, with control values obtained by local averaging.
// Extrapolate linearly at the ends so that linear twist is reproduced.
fn spline(values: &[f64], blend: bool) -> Vec<f64> {
    let mut c = vec![];
    for k in 0..=7 {
        let i = k * 7;
        let n = 3.min(i).min(N - 1 - i);
        c.push(values[i - n..=i + n].iter().sum::<f64>() / (2 * n + 1) as f64);
    }
    // Branch switches in the minimum-drag polar can introduce jumps
    // larger than a single knot interval. Blend interior controls once.
    if blend {
        let controls = c.clone();
        for i in 1..7 {
            c[i] += (controls[i - 1] - 2. * controls[i] + controls[i + 1]) / 8.;
        }
    }
    c.push(2. * c[7] - c[6]);
    c.insert(0, 2. * c[0] - c[1]);
    (0..N)
        .map(|i| {
            let j = (i / 7).min(6);
            let t = i as f64 / 7. - j as f64;
            (c[j] * (1. - t).powi(3)
                + c[j + 1] * (4. - 6. * t * t + 3. * t.powi(3))
                + c[j + 2] * (4. - 6. * (1. - t).powi(2) + 3. * (1. - t).powi(3))
                + c[j + 3] * t.powi(3))
                / 6.
        })
        .collect()
}

fn match_power(w: &Wake, blade: &mut [Point]) -> Fallible<(f64, f64)> {
    let target = w.d.power;
    let mut previous = None;
    let mut pitch = 0.;
    for _ in 0..18 {
        let (p, t) = analyze_mesh(w, blade)?;
        if (p - target).abs() < 1e-8 * target {
            return Ok((p, t));
        }
        let slope = match previous {
            Some((last, angle)) if pitch != angle => (p - last) / (pitch - angle),
            _ => target / 0.12,
        };
        if slope <= 0. {
            return Err("動力に対応する取付角が見つかりません");
        }
        previous = Some((p, pitch));
        let step = ((target - p) / slope).clamp(-0.08, 0.08);
        pitch += step;
        for a in blade.iter_mut() {
            a.theta += step
        }
    }
    Err("動力の調整が収束しません")
}

// Polar table interpolation and local Cl choices can produce abrupt changes
// between stations. Re-solve the actual blade at the requested shaft power.
pub(super) fn fit(w: &Wake, blade: &mut [Point]) -> Fallible<(f64, f64)> {
    let chord = spline(
        &blade.iter().map(|p| p.chord).collect::<Vec<_>>(),
        w.lift.is_some(),
    );

    // With a fixed Cl target, prefer the original chord scale. Near stall
    // a nearby scale may be needed for a converged positive-thrust solution.
    for scale in [1., 1.05, 0.95, 1.15, 0.85, 1.3] {
        let mut trial = blade.to_vec();
        let mut angles = Vec::with_capacity(N);
        for (i, a) in trial.iter_mut().enumerate() {
            a.chord = scale * chord[i];
            let speed = w.d.speed.hypot(w.speed(i));
            let mut section = w.sections[i].clone();
            section.cl = 2. * a.gamma / (speed * a.chord).max(1e-12);
            let alpha =
                w.d.operating_point(&section, speed * a.chord / w.d.nu)
                    .map_or(a.alpha, |v| v.0);
            angles.push(a.phi + alpha);
        }
        for (point, theta) in trial.iter_mut().zip(spline(&angles, false)) {
            point.theta = theta;
        }
        if let Ok((power, thrust)) = match_power(w, &mut trial) {
            if thrust > 0. {
                blade.clone_from_slice(&trial);
                return Ok((power, thrust));
            }
        }
    }
    Err("滑らかな形状で指定動力と正の推力を満たせません")
}
