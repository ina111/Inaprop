// Natural cubic spline, matching Interpolator.cs and Prop.Spline_Interpolate.
pub(super) fn resample(x: &[f64], y: Vec<f64>, count: usize) -> Vec<f64> {
    let n = x.len();
    let mut a = vec![0.; n];
    let mut sup = a.clone();
    for i in 1..n - 1 {
        let h = x[i] - x[i - 1];
        let k = x[i + 1] - x[i];
        let d = (h + k) / 3. - h / 6. * sup[i - 1];
        sup[i] = k / 6. / d;
        a[i] = ((y[i + 1] - y[i]) / k - (y[i] - y[i - 1]) / h - h / 6. * a[i - 1]) / d;
    }
    for i in (1..n - 1).rev() {
        a[i] -= sup[i] * a[i + 1];
    }
    (0..count)
        .map(|i| {
            let v = x[0] + 1e-8 + i as f64 * (x[n - 1] - x[0]) / count as f64;
            let j = x.partition_point(|t| *t < v).clamp(1, n - 1);
            let h = x[j] - x[j - 1];
            let u = v - x[j - 1];
            let w = h - u;
            ((y[j - 1] - a[j - 1] / 6. * (w + h) * u) * w + (y[j] - a[j] / 6. * (u + h) * w) * u)
                / h
        })
        .collect()
}
