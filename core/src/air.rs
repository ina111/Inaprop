//! Standard atmosphere and moist air for the browser's environmental inputs.
use wasm_bindgen::prelude::*;

/// Geometric altitude (m) to standard temperature (°C) and pressure (hPa).
/// US Standard Atmosphere 1976, lower three layers (PDAS).
#[wasm_bindgen]
pub fn standard_atmosphere(altitude: f64) -> Vec<f64> {
    let h = altitude * 6369. / (6369000. + altitude);
    let (base, temp, ratio, gradient) = if h < 11. {
        (0., 288.15, 1., -6.5)
    } else if h < 20. {
        (11., 216.65, 0.22336110, 0.)
    } else {
        (20., 216.65, 0.054032950, 1.)
    };
    let delta = h - base;
    let t = temp + gradient * delta;
    let factor = if gradient == 0. {
        (-34.163195 * delta / temp).exp()
    } else {
        (temp / t).powf(34.163195 / gradient)
    };
    vec![t - 273.15, 1013.25 * ratio * factor]
}

/// ASHRAE Fundamentals 2017 ch. 1, eqs. 5–6. Saturation pressure in Pa.
fn saturation(t: f64) -> f64 {
    let log_p = if t <= 273.16 {
        -5674.5359 / t + 6.3925247 - 9.677843e-3 * t
            + 6.2215701e-7 * t.powi(2)
            + 2.0747825e-9 * t.powi(3)
            - 9.484024e-13 * t.powi(4)
            + 4.1635019 * t.ln()
    } else {
        -5800.2206 / t + 1.3914993 - 4.8640239e-2 * t + 4.1764768e-5 * t.powi(2)
            - 1.4452093e-8 * t.powi(3)
            + 6.5459673 * t.ln()
    };
    log_p.exp()
}

/// Density (kg/m³) and kinematic viscosity (m²/s).
#[wasm_bindgen]
pub fn air_properties(celsius: f64, humidity: f64, hpa: f64) -> Result<Vec<f64>, String> {
    if !(-100.0..=200.0).contains(&celsius) {
        return Err("気温は−100〜200 °Cで入力してください。".into());
    }
    if !(0.0..=100.0).contains(&humidity) {
        return Err("相対湿度は0〜100 %で入力してください。".into());
    }
    let t = celsius + 273.15;
    let pressure = hpa * 100.;
    let vapor = humidity * 0.01 * saturation(t);
    if !pressure.is_finite() || pressure <= vapor {
        return Err("現地気圧は水蒸気分圧より大きい正の値にしてください。".into());
    }
    let rho = ((pressure - vapor) / 287.05 + vapor / 461.5) / t;
    // Dry-air Sutherland approximation, neglecting composition effects on mu.
    let mu = 1.458e-6 * t.powf(1.5) / (t + 110.4);
    Ok(vec![rho, mu / rho])
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn sea_level_and_stratosphere() {
        for (z, t, p, rho) in [
            (0., 15., 1013.25, 1.225),
            (11000., -56.38, 226.99, 0.3648),
            (20000., -56.5, 55.29, 0.08891),
            (30000., -46.64, 11.97, 0.01841),
        ] {
            let a = standard_atmosphere(z);
            assert!((a[0] - t).abs() < 0.02 && (a[1] - p).abs() < 0.03, "{a:?}");
            let v = air_properties(a[0], 0., a[1]).unwrap();
            assert!((v[0] - rho).abs() < 0.0001, "{v:?}");
            if z == 0. {
                assert!((v[1] - 1.4607e-5).abs() < 1e-9);
            }
        }
    }
    #[test]
    fn moisture_and_invalid_states() {
        assert!((saturation(293.15) - 2338.8).abs() < 0.2);
        assert!((saturation(253.15) - 103.26).abs() < 0.1);
        let v = air_properties(20., 50., 1013.25).unwrap();
        assert!((v[0] - 1.1989).abs() < 0.0001);
        assert!(air_properties(20., 101., 1013.25).is_err());
        assert!(air_properties(40., 100., 55.).is_err());
    }
}
