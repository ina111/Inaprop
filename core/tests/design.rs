use serde_json::{json, Value};
#[allow(clippy::approx_constant)] // Airfoil.cs specifies 6.28 for DCl_dAlpha.
fn inputs(custom: bool, method: &str) -> Value {
    let root = json!({"pos":0,"cl":0.6,"zero":0,"slope":6.28,"min":-1.5,"max":2,"cdmin":0.014,"at":0.5,"k":0.004,"reference":100000,"exponent":-0.4,"thickness":0});
    let mut tip = root.clone();
    tip["pos"] = json!(1);
    let mut sections = vec![root.clone(), tip];
    if custom {
        let mut mid = root;
        mid["pos"] = json!(0.4);
        mid["cl"] = json!(0.8);
        mid["cdmin"] = json!(0.01);
        sections.insert(1, mid)
    }
    json!({"method":method,"speed":8,"rpm":if custom{180}else{120},"radius":1.6,"hub":if custom{0.15}else{0.},"power":250,"rho":1.225,"nu":1.46e-5,"blades":if custom{3}else{2},"sections":sections})
}
fn solve(input: &Value) -> Value {
    serde_json::from_str(&inaprop::calculate(&input.to_string()).unwrap()).unwrap()
}
fn val(v: &Value) -> f64 {
    v.as_f64().unwrap()
}

#[test]
fn fixed_polar_independent_quadrature() {
    // validation/reference.ts, 8192 midpoints, Cl=0.6 and Cd=0.01404.
    for (m, hub, expected) in [
        ("Larrabee", 0., 28.01905),
        ("Larrabee", 0.32, 28.01110),
        ("BEM", 0., 28.07496),
        ("BEM", 0.32, 28.06863),
    ] {
        let mut d = inputs(false, m);
        d["hub"] = json!(hub);
        for s in d["sections"].as_array_mut().unwrap() {
            s["exponent"] = json!(0);
        }
        let r = solve(&d);
        assert!((val(&r["thrust"]) - expected).abs() < 2e-5);
        assert!((val(&r["power"]) - 250.).abs() < 1e-6);
        assert_eq!(val(&r["points"][49]["chord"]), 0.);
        assert_eq!(val(&r["points"][49]["r"]), 1.6);
        for p in r["points"].as_array().unwrap() {
            assert!(
                (2. * val(&p["gamma"]) - val(&p["re"]) * 1.46e-5 * val(&p["cl"])).abs() < 1e-12
            );
        }
    }
}
#[test]
fn adkins_table_one() {
    // The paper does not provide its complete polar. Use Cd=0.01 as in the audit.
    let mut d = inputs(false, "BEM");
    d["hub"] = json!(0.1524);
    d["radius"] = json!(0.8763);
    d["rpm"] = json!(2400);
    d["speed"] = json!(49.1744);
    d["power"] = json!(52198.991);
    for s in d["sections"].as_array_mut().unwrap() {
        s["cl"] = json!(0.7);
        s["cdmin"] = json!(0.01);
        s["k"] = json!(0);
        s["exponent"] = json!(0);
    }
    let r = solve(&d);
    assert!((val(&r["thrust"]) / 923.49529 - 1.).abs() < 0.003);
    assert!((val(&r["points"][0]["phi"]).to_degrees() - 54.8118).abs() < 0.2);
}
#[test]
fn section_endpoints_and_power() {
    for method in ["Larrabee", "BEM"] {
        let mut d = inputs(true, method);
        d["sections"][2]["cl"] = json!(0.73);
        let r = solve(&d);
        assert!((val(&r["power"]) - 250.).abs() < 1e-6);
        assert_eq!(val(&r["points"][49]["cl"]), 0.73);
        assert_eq!(val(&r["points"][0]["r"]), 0.15);
    }
}
#[test]
fn reject_invalid() {
    let mut input = inputs(false, "BEM");
    input["hub"] = json!(1.6);
    assert!(inaprop::calculate(&input.to_string()).is_err());
    input["hub"] = json!(0);
    input["sections"][1]["pos"] = json!(0);
    assert!(inaprop::calculate(&input.to_string()).is_err());
}
#[test]
fn vortex_panels_and_replay() {
    for custom in [false, true] {
        let mut d = inputs(custom, "Harada");
        let r = solve(&d);
        assert!((val(&r["power"]) - 250.).abs() < 1e-6);
        let hub = val(&d["hub"]);
        let dr = (1.6 - hub) / 50.;
        for (i, p) in r["points"].as_array().unwrap().iter().enumerate() {
            assert!((val(&p["r"]) - hub - (i as f64 + 0.5) * dr).abs() < 1e-12)
        }
        d["analysis"] = r["points"].clone();
        let replay = solve(&d);
        for key in ["power", "thrust"] {
            assert!((val(&replay[key]) / val(&r[key]) - 1.).abs() < 1e-6);
        }
    }
}
#[test]
fn off_design() {
    for m in ["Larrabee", "BEM", "Harada"] {
        let mut d = inputs(false, m);
        let r = solve(&d);
        d["analysis"] = r["points"].clone();
        let result = solve(&d);
        for key in ["thrust", "power"] {
            assert!((val(&result[key]) / val(&r[key]) - 1.).abs() < 0.01);
        }
        d["pitch"] = json!(3.);
        let high = solve(&d);
        assert!(val(&high["power"]) > val(&result["power"]));
        assert!(val(&high["thrust"]) > val(&result["thrust"]));
        d["pitch"] = json!(-3.);
        let low = solve(&d);
        assert!(val(&low["thrust"]) < val(&result["thrust"]));
        d["pitch"] = json!(0.);
        d["blades"] = json!(3);
        assert!(val(&solve(&d)["thrust"]) > val(&result["thrust"]));
    }
}
#[test]
fn signed_loads_not_efficiency() {
    let mut d = inputs(false, "BEM");
    d["analysis"] = solve(&d)["points"].clone();
    d["speed"] = json!(14.);
    let r = solve(&d);
    assert!(val(&r["thrust"]) < 0.);
    assert!(r["efficiency"].is_null());
}

#[test]
fn measured_polar_roundtrip_and_validation() {
    let mut d = inputs(false, "BEM");
    d["polar"] = json!([
 {"re":50000,"rows":[[-10,-0.4,0.05],[0,0.4,0.025],[10,1.0,0.03]]},
 {"re":300000,"rows":[[-10,-0.5,0.04],[0,0.5,0.015],[10,1.2,0.02]]}]);
    let r = solve(&d);
    let mid = &r["points"][25];
    let w = ((val(&mid["re"]) - 50000.) / 250000.).clamp(0., 1.);
    let alpha = 10. * (0.6 - 0.4 - w * 0.1) / (0.6 + w * 0.1);
    assert!((val(&mid["alpha"]).to_degrees() - alpha).abs() < 1e-8);
    d["analysis"] = r["points"].clone();
    let a = solve(&d);
    assert!((val(&a["points"][25]["cl"]) - 0.6).abs() < 1e-7);
    d["polar"][0]["rows"][0][0] = json!(-11);
    assert!(inaprop::calculate(&d.to_string()).is_err())
}

// Prescribe geometry without invoking a design routine. Recover both
// induction velocities from the returned Re and phi and compare the forces
// of the blade to the axial and angular momentum fluxes of each annulus.
#[test]
fn annular_momentum_balance() {
    use std::f64::consts::PI;
    let mut d = inputs(true, "BEM");
    let omega = 6. * PI;
    let blade: Vec<_> = (0..50)
        .map(|i| {
            let f = i as f64 / 49.;
            let r = 0.15 + 1.45 * f;
            let theta = 8f64.atan2(omega * r) + (0.12 - 0.04 * f);
            json!({"r":r,"theta":theta,"chord":0.08*(1.-f),
            "phi":0,"alpha":0,"cl":0,"cd":0,"gamma":0,"re":0,"thickness":0})
        })
        .collect();
    d["analysis"] = json!(blade);
    for pitch in [-9., 0., 3.] {
        d["pitch"] = json!(pitch);
        let a = solve(&d);
        for p in &a["points"].as_array().unwrap()[..49] {
            let (r, c, phi) = (val(&p["r"]), val(&p["chord"]), val(&p["phi"]));
            let w = val(&p["re"]) * 1.46e-5 / c;
            let (s, t) = phi.sin_cos();
            let axial = w * s;
            let swirl = omega * r - w * t;
            let tip = (phi.tan() * r / 1.6).atan();
            let loss = 2. / PI * (-1.5 * (1. - r / 1.6) / tip.sin()).exp().acos();
            let flux = 4. * PI * r * loss * axial;
            let q = 1.5 * c * w * w;
            let (cl, cd) = (val(&p["cl"]), val(&p["cd"]));
            assert!((q * (cl * t - cd * s) - flux * (axial - 8.)).abs() < 1e-5);
            assert!((q * r * (cl * s + cd * t) - flux * r * swirl).abs() < 1e-5);
        }
    }
}

#[test]
fn tabulated_lift_limits_override_analytic_bounds() {
    let mut d = inputs(false, "BEM");
    d["polar"] = json!([{"re":100000,"rows":[[-5,-0.2,0.04],[8,1.1,0.02]]}]);
    for s in d["sections"].as_array_mut().unwrap() {
        s["max"] = json!(0.4);
    }
    let a = solve(&d);
    assert!((val(&a["points"][20]["cl"]) - 0.6).abs() < 1e-8);
    d["polar"] = Value::Null;
    assert!(inaprop::calculate(&d.to_string()).is_err());
}

#[test]
fn minimum_drag_at_fixed_circulation() {
    let mut d = inputs(false, "Harada");
    d["polar"] =
        json!([{"re":100000,"rows":[[-6,-0.4,0.04],[0,0.2,0.015],[6,0.8,0.016],[10,1.2,0.05]]}]);
    let baseline = solve(&d);
    d["optimizeCl"] = json!(true);
    let a = solve(&d);
    assert!(val(&a["thrust"]) > val(&baseline["thrust"]));
    assert!((val(&a["power"]) - 250.).abs() < 1e-6);
    assert!((val(&a["points"][25]["cl"]) - 0.8).abs() < 1e-5);
    d["analysis"] = a["points"].clone();
    let replay = solve(&d);
    assert!((val(&replay["power"]) - 250.).abs() < 1e-4);
}

#[test]
fn viterna_rejects_invalid_limits_and_reverse_incidence() {
    let mut d = inputs(false, "BEM");
    d["polar"] = json!([{"re":100000,"rows":[[-15,-0.6,0.15],[0,0.3,0.02],[20,1.0,0.24]]}]);
    d["cd90"] = json!(0.);
    assert!(inaprop::calculate(&d.to_string()).is_err());
    d["cd90"] = json!(1.8);
    d["polar"][0]["rows"][0][0] = json!(-90.);
    assert!(inaprop::calculate(&d.to_string()).is_err());
    d["polar"][0]["rows"][0][0] = json!(-15.);
    d["analysis"] = solve(&d)["points"].clone();
    d["pitch"] = json!(120.);
    assert!(inaprop::calculate(&d.to_string())
        .unwrap_err()
        .contains("±90"));
}

#[test]
fn nal_appendix_b() {
    let mut d = inputs(false, "NAL");
    for (key, n) in [
        ("radius", 1.287),
        ("hub", 0.2574),
        ("speed", 21.1976),
        ("rpm", 300.),
        ("power", 1200.),
        ("nu", 1.4607e-5),
    ] {
        d[key] = json!(n);
    }
    let r = solve(&d);
    d["analysis"] = r["points"].clone();
    let a = solve(&d);
    // Last printed place of each Appendix B result (BASIC vs f64).
    for (result, t, p, eta) in [
        (&r, 50.8694, 1200., 89.8592),
        (&a, 50.8281, 1199.04, 89.8581),
    ] {
        assert_eq!(result["points"].as_array().unwrap().len(), 41);
        assert!((val(&result["thrust"]) - t).abs() < 0.0001);
        assert!((val(&result["power"]) - p).abs() < 0.01);
        assert!((val(&result["efficiency"]) - eta).abs() < 0.0001);
    }
}

#[test]
fn operating_points_replay_fixed_geometry() {
    let mut d = inputs(false, "Harada");
    d["analysis"] = solve(&d)["points"].clone();
    d["speed"] = json!(9);
    for drive in [
        json!({"kind":"power","value":250}),
        json!({"kind":"torque","value":20}),
        json!({"kind":"human","ratio":1.5,"efficiency":90,"curve":[[60,200],[100,300]]}),
        json!({"kind":"motor","ratio":0.2,"efficiency":80,"curve":[[400,6],[800,4]]}),
    ] {
        d["drive"] = drive.clone();
        let r = solve(&d);
        let n = val(&r["rpm"]);
        let omega = n * std::f64::consts::PI / 30.;
        let expected = match drive["kind"].as_str().unwrap() {
            "power" => {
                assert!((n - 126.89465).abs() < 0.001);
                250.
            }
            "torque" => 20. * omega,
            "human" => (200. + (n / 1.5 - 60.) * 2.5) * 0.9,
            _ => (6. - (n / 0.2 - 400.) / 200.) * omega / 0.2 * 0.8,
        };
        assert!((val(&r["power"]) - expected).abs() < 0.0001);
        let mut fixed = d.clone();
        fixed["drive"] = Value::Null;
        fixed["rpm"] = json!(n);
        assert!((val(&solve(&fixed)["thrust"]) - val(&r["thrust"])).abs() < 1e-7);
    }
    d["drive"] = json!({"kind":"human","ratio":1,"efficiency":90,"curve":[[150,20],[170,30]]});
    assert!(inaprop::calculate(&d.to_string()).is_err());
}
#[test]
fn smooth_blade_replays_at_target_power() {
    let mut d = inputs(false, "Harada");
    d["smooth"] = json!({"secondary":7,"minimum":vec![0.18;50]});
    let r = solve(&d);
    assert!(r["points"]
        .as_array()
        .unwrap()
        .iter()
        .all(|p| val(&p["chord"]) >= 0.18));
    assert!((val(&r["power"]) - 250.).abs() < 0.00001);
    d["analysis"] = r["points"].clone();
    assert!((val(&r["thrust"]) - val(&solve(&d)["thrust"])).abs() < 1e-7);
}

#[test]
fn drag_uncertainty_changes_loads_on_frozen_geometry() {
    for method in ["Harada", "BEM", "Larrabee", "NAL"] {
        let mut d = inputs(false, method);
        if method == "NAL" {
            d["hub"] = json!(0.2574);
            d["radius"] = json!(1.287);
            d["power"] = json!(1200);
            d["rpm"] = json!(300);
            d["speed"] = json!(21.1976);
        }
        d["analysis"] = solve(&d)["points"].clone();
        let reference = solve(&d);
        d["dragFactor"] = json!(1.2);
        let high = solve(&d);
        assert!(val(&high["power"]) > val(&reference["power"]), "{method}");
        assert!(
            val(&high["efficiency"]) < val(&reference["efficiency"]),
            "{method}"
        );
        assert_eq!(
            high["points"][10]["chord"],
            reference["points"][10]["chord"]
        );
        d["dragFactor"] = json!(0.);
        assert!(inaprop::calculate(&d.to_string()).is_err());
    }
}

#[test]
fn thrust_control_replays_the_fixed_blade_and_reports_capacity() {
    for method in ["Harada", "BEM", "Larrabee"] {
        let mut d = inputs(false, method);
        d["analysis"] = solve(&d)["points"].clone();
        d["rpm"] = json!(116.);
        let reference = solve(&d);
        d["targetThrust"] = reference["thrust"].clone();
        d["rpm"] = json!(120.);
        d["drive"] =
            json!({"kind":"human","ratio":1.5,"efficiency":95,"curve":[[60,220],[100,200]]});
        let out = solve(&d);
        assert!((val(&out["rpm"]) - 116.).abs() < 1e-4);
        assert!((val(&out["power"]) - val(&reference["power"])).abs() < 1e-4);
        assert!(
            (val(&out["availablePower"]) - (220. - (116. / 1.5 - 60.) * 0.5) * 0.95).abs() < 1e-4
        );
        d["drive"] = json!({"kind":"power","value":10});
        let low = solve(&d);
        assert!(val(&low["power"]) > val(&low["availablePower"]));
        assert_eq!(val(&low["availablePower"]), 10.);
        d["targetThrust"] = json!(0.);
        assert!(inaprop::calculate(&d.to_string()).is_err());
    }
}
