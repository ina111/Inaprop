// Larrabee (1979), light-load axial and swirl factors in Eqs. 12–19.
pub(super) fn induction(z: f64, s: f64, c: f64) -> (f64, f64) {
    (0.5 * z * c * c, 0.5 * z * s * s)
}
