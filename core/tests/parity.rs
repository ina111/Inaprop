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
#[test]
fn compare_csharp() {
    for line in include_str!("csharp.jsonl").lines() {
        let fixture: Value = serde_json::from_str(line).unwrap();
        let method = fixture["method"].as_str().unwrap();
        let input = inputs(fixture["custom"] == true, method);
        let result: Value =
            serde_json::from_str(&inaprop::calculate(&input.to_string()).unwrap()).unwrap();
        println!(
            "{method} {} {} {}",
            result["thrust"], result["power"], result["efficiency"]
        );
        let check = |a: &Value, b: &Value, tol: f64| {
            let y = b.as_f64().unwrap();
            assert!(
                (a.as_f64().unwrap() - y).abs() <= tol * y.abs().max(1.),
                "{a} vs {y}"
            )
        };
        for (key, old) in [
            ("power", "Power_Output"),
            ("thrust", "Thrust"),
            ("efficiency", "Efficiency"),
        ] {
            check(
                &result[key],
                &fixture[old],
                if method == "Harada" { 1e-5 } else { 1e-9 },
            );
        }
        assert_eq!(result["points"].as_array().unwrap().len(), 50);
        for (i, row) in fixture["rows"].as_array().unwrap().iter().enumerate() {
            for (j, key) in ["r", "chord", "phi", "theta", "gamma", "re", "cl", "cd"]
                .iter()
                .enumerate()
            {
                if method == "Harada" && (1..=5).contains(&j) {
                    check(&result["points"][i][key], &row[j], 0.01);
                    continue;
                }
                check(&result["points"][i][key], &row[j], 1e-8);
            }
        }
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
