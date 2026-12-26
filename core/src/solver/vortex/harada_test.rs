// Harada JAXA-RR-06-032 Fig. 7, approximate digitisation of DAE51.
// Pixels in the 3600px-high PDF rendering cropped at (1340,2350).
// The figure contains no alpha data. Use a common lift coordinate in
// place of alpha ONLY for the pre-spline circulation/chord calculation.
use super::*;
use serde_json::json;
fn input() -> Input {
    type Trace = (u32, Vec<(u32, u32)>);
    let traces: Vec<Trace> =
        serde_json::from_str(include_str!("../../../tests/harada-fig7.json")).unwrap();
    let reynolds: Vec<_> = traces.iter().map(|(re, _)| *re as f64).collect();
    let polar: Vec<_> = (60..=300)
        .step_by(5)
        .map(|n| {
            let re = n as f64 * 1000.;
            let rows: Vec<_> = (0..=120)
                .map(|i| {
                    let cl = i as f64 / 100.;

                    let drag: Vec<_> = traces
                        .iter()
                        .map(|(_, trace)| {
                            let x: Vec<_> = trace.iter().map(|(_, py)| 812. - *py as f64).collect();
                            let cd: Vec<_> = trace
                                .iter()
                                .map(|(px, _)| (*px as f64 - 130.) * 0.07 / 765.)
                                .collect();
                            spline(&x, &cd, (431. * cl).clamp(x[0], *x.last().unwrap()))
                        })
                        .collect();
                    [cl, cl, spline(&reynolds, &drag, re)]
                })
                .collect();
            json!({"re":re,"rows":rows})
        })
        .collect();
    let root = json!({"pos":0,"cl":1,"zero":0,"slope":6.25,"min":-1.5,"max":2,"cdmin":0.014,"at":0.5,"k":0.004,"reference":100000,"exponent":-0.4,"thickness":0});
    let mut tip = root.clone();
    tip["pos"] = json!(1);
    serde_json::from_value(json!({"method":"Harada","speed":7.2,"rpm":240,"radius":1.6,"hub":0,"power":245,"rho":1.225,"nu":1.46e-5,"blades":2,"sections":[root,tip],"polar":polar,"optimizeCl":true})).unwrap()
}

// Paper specifies thrust. Iterate on power outside the normal design
// loop. The experimental drag plot cannot supply twist or fixed-blade replay.
fn at_thrust(mut d: Input, table: Lift) -> (f64, Vec<Point>) {
    let mut p = d.sample_sections();
    let mut lift = Some(table);
    for _ in 0..8 {
        let mut w = Wake::new(&d).unwrap();
        w.lift = lift.take();
        let (power, t) = optimise(&w, &mut p, 0, false).unwrap();
        if (t - 30.).abs() < 0.001 {
            return (100. * t * d.speed / power, p);
        }
        lift = w.lift.take();
        d.power *= 30. / t;
    }
    panic!("30 N operating point did not converge")
}

#[test]
fn harada_figures() {
    let d = input();
    let global = Lift::new(&d).unwrap();
    let local = global.local(&d);
    // Chord readings (mm) at r=0.112, 0.208, 0.304, 0.4, 0.496, 0.784, 0.976 m.
    // Broader tolerances for the sensitive low-lift branch in Fig. 16.
    for (figure, table, eta, reference, tolerance) in [
        (11, global, 88.2, [40., 64., 75., 78., 76., 57., 43.], 6.),
        (
            16,
            local,
            86.37,
            [58., 116., 137., 142., 137., 111., 91.],
            20.,
        ),
    ] {
        let (eff, p) = at_thrust(d.clone(), table);
        let chord = [3, 6, 9, 12, 15, 24, 30].map(|i| 1000. * p[i].chord);
        println!("Fig {figure}: eta {eff:.3}%, chord {chord:.1?} mm");
        assert!((eff - eta).abs() < 0.6);
        for (a, b) in chord.into_iter().zip(reference) {
            assert!((a - b).abs() < tolerance, "Fig {figure}: {a} vs {b}");
        }
        // Larrabee dashed lines at 0.4 m: approximately 58 and 116 mm.
        assert!(chord[3] > if figure == 11 { 58. } else { 116. });
    }
}
// Natural cubic spline on the nonuniform Reynolds grid (§3.5).
fn spline(x: &[f64], y: &[f64], at: f64) -> f64 {
    let n = x.len();
    let mut c = vec![0.; n];
    let mut m = vec![0.; n];
    for j in 1..n - 1 {
        let a = x[j] - x[j - 1];
        let b = x[j + 1] - x[j];
        let denom = 2. * (a + b) - a * c[j - 1];
        c[j] = b / denom;
        m[j] = (6. * ((y[j + 1] - y[j]) / b - (y[j] - y[j - 1]) / a) - a * m[j - 1]) / denom;
    }
    for j in (1..n - 1).rev() {
        m[j] -= c[j] * m[j + 1];
    }
    let j = x.partition_point(|v| *v < at).clamp(1, n - 1);
    let h = x[j] - x[j - 1];
    let b = (at - x[j - 1]) / h;
    let a = 1. - b;
    a * y[j - 1] + b * y[j] + ((a.powi(3) - a) * m[j - 1] + (b.powi(3) - b) * m[j]) * h * h / 6.
}
