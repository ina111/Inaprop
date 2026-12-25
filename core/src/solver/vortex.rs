use super::*;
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
fn influence(input: &Input, centers: &[f64]) -> Matrix {
    let mut t = 0.;
    let times: Vec<_> = (0..=100)
        .map(|i| {
            t += (1. - 2. / (1. + (i as f64 / 40.).exp())) * 0.0495 + 0.0005;
            let (s, c) = (input.omega() * t).sin_cos();
            [-input.speed * t, c, -s]
        })
        .collect();
    centers
        .iter()
        .map(|&y| {
            // Legacy wake has two opposing helices, independent of the load multiplier.
            let mut edge = vec![[0.; 2]; N + 1];
            for (j, e) in edge.iter_mut().enumerate() {
                for side in [-1., 1.] {
                    let r = side * (input.hub + j as f64 * input.dr());
                    let offset = |[x, u, v]: Vector| [x, r * u - y, r * v];
                    for pair in times.windows(2) {
                        let a = offset(pair[0]);
                        let b = offset(pair[1]);
                        let l = sub(b, a);
                        let cross = [
                            a[1] * l[2] - a[2] * l[1],
                            a[2] * l[0] - a[0] * l[2],
                            a[0] * l[1] - a[1] * l[0],
                        ];
                        let norm2 = dot(cross, cross);
                        if norm2 > 0. {
                            let scale = dot(sub(unit(b), unit(a)), l) / (4. * PI * norm2);
                            e[0] += cross[0] * scale;
                            e[1] += cross[2] * scale;
                        }
                    }
                }
            }
            edge.windows(2)
                .map(|v| [v[1][0] - v[0][0], v[1][1] - v[0][1]])
                .collect()
        })
        .collect()
}
fn velocity(row: &[[f64; 2]], g: &[f64], u: f64, w: f64) -> [f64; 2] {
    row.iter()
        .zip(g)
        .fold([u, w], |[x, z], (k, g)| [x - k[0] * g, z - k[1] * g])
}
fn wake(input: &Input) -> (Vec<f64>, Matrix) {
    let dr = input.dr();
    let centers: Vec<_> = (0..N).map(|i| input.hub + (i as f64 + 0.5) * dr).collect();
    let k = influence(input, &centers);
    (centers, k)
}
pub(super) fn analyze(input: &Input, p: &mut [Point]) -> Fallible<(f64, f64)> {
    let (centers, k) = wake(input);
    let (u, w, dr) = (input.speed, input.omega(), input.dr());
    let mut g = [0.; N];

    for a in p.iter_mut() {
        a.gamma = 0.;
    }
    for _ in 0..500 {
        let (mut power, mut thrust, mut error) = (0., 0., 0.);
        for (i, a) in p.iter_mut().enumerate() {
            let wt = w * centers[i];
            let [x, z] = velocity(&k[i], &g, u, wt);
            let v = (x * x + z * z).sqrt();
            a.phi = x.atan2(z);
            a.alpha = a.theta - a.phi;
            a.re = a.chord * v / input.nu;
            a.cl = 0.6;
            a.cd = 0.014;
            g[i] = 0.5 * a.chord * v * a.cl;
            let change = 0.2 * (g[i] - a.gamma);
            a.gamma += change;
            error += change * change;
            let lift = input.rho * g[i] * dr * 2.;
            thrust += lift * (z - x * a.cd / a.cl);
            power += lift * (x + z * a.cd / a.cl) * wt;
        }
        if error < 1e-6 {
            return Ok((power, thrust));
        }
        if !error.is_finite() {
            break;
        }
    }
    Err("性能解析が収束しません")
}
pub(super) fn design(input: &Input, p: &mut [Point]) -> Fallible<(f64, f64)> {
    let (centers, k) = wake(input);
    let (u, w, dr) = (input.speed, input.omega(), input.dr());
    let mut g = [0.2; N];
    let mut target = input.power;
    let mut order: Vec<_> = (0..N).collect();
    let mut seed = 1234567u32;
    let mut random = || {
        seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
        (seed >> 8) as usize % N
    };
    let scale = input.blades as f64 * input.rho * dr;
    let drag: Vec<_> = p.iter().map(|a| a.cd / a.cl).collect();
    // With factor=0, the lift/drag projections reduce to quadratic forms
    // in circulation. Evaluate both coordinate trials from a single derivative.
    let mut tq = vec![[0.; N]; N];
    let mut pq = tq.clone();
    for i in 0..N {
        for j in 0..N {
            let [x, z] = k[i][j];
            tq[i][j] = scale * (drag[i] * x - z);
            pq[i][j] = -scale * (x + drag[i] * z) * centers[i] * w;
        }
    }
    let lt: Vec<_> = (0..N)
        .map(|i| scale * (w * centers[i] - drag[i] * u))
        .collect();
    let lp: Vec<_> = (0..N)
        .map(|i| scale * (u + drag[i] * w * centers[i]) * centers[i] * w)
        .collect();
    let total = |linear: &[f64], q: &[[f64; N]], g: &[f64]| {
        (0..N)
            .map(|i| g[i] * (linear[i] + (0..N).map(|j| q[i][j] * g[j]).sum::<f64>()))
            .sum::<f64>()
    };
    let mut power = total(&lp, &pq, &g);
    let mut thrust = total(&lt, &tq, &g);
    for _ in 0..32 {
        let mut step = 0.02;
        while step > 1e-6 {
            for _ in 0..101 {
                for _ in 0..N {
                    order.swap(random(), random());
                }
                let mut moved = false;
                for &i in &order {
                    let (mut dt, mut dp) = (lt[i], lp[i]);
                    for j in 0..N {
                        dt += (tq[i][j] + tq[j][i]) * g[j];
                        dp += (pq[i][j] + pq[j][i]) * g[j];
                    }
                    let cost = |t: f64, p: f64| -t + 0.1 * (p - target).powi(2);
                    let mut best = cost(thrust, power);
                    let mut delta = 0.;
                    for d in [step, -step] {
                        let score = cost(
                            thrust + d * (dt + d * tq[i][i]),
                            power + d * (dp + d * pq[i][i]),
                        );
                        if score < best {
                            best = score;
                            delta = d;
                        }
                    }
                    delta = delta.max(-g[i]);
                    if delta != 0. {
                        g[i] += delta;
                        thrust += delta * (dt + delta * tq[i][i]);
                        power += delta * (dp + delta * pq[i][i]);
                        moved = true;
                    }
                }
                if !moved {
                    break;
                }
            }
            step /= 2.;
        }
        if (input.power - power).powi(2) <= 0.5 {
            for (i, a) in p.iter_mut().enumerate() {
                let [x, z] = velocity(&k[i], &g, u, w * centers[i]);
                a.r = input.hub + i as f64 * dr;
                a.phi = x.atan2(z);
                a.theta = a.phi + a.alpha;
                a.gamma = g[i];
                a.chord = 2. * g[i] / (x * x + z * z).sqrt() / a.cl;
                a.re = 2. * g[i] / input.nu / a.cl;
            }
            return Ok((power, thrust));
        }
        target += 0.5 * (input.power - power);
    }
    Err("渦法が収束しません。入力動力を確認してください")
}
