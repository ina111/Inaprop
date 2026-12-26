// Scale labels in powers of 1000. Data, readouts and exports keep their units.
export function verticalAxis(values: number[], includeZero = false) {
  const data = values.filter(Number.isFinite);
  let lo = data.length ? Math.min(...data) : 0;
  let hi = data.length ? Math.max(...data) : 1;
  if (includeZero) {
    lo = Math.min(0, lo);
    hi = Math.max(0, hi);
  }
  const peak = Math.max(Math.abs(lo), Math.abs(hi)) || 1;
  const exp =
    peak >= 1e5 || peak < 0.01
      ? Math.max(-321, Math.floor(Math.log10(peak) / 3) * 3)
      : 0;
  const scale = 10 ** exp;
  lo /= scale;
  hi /= scale;

  // Limit the resolution of nearly constant curves to five significant digits.
  const resolution = 10 ** (Math.floor(Math.log10(peak / scale)) - 4);
  const span = Math.max(hi - lo || (peak / scale) * 0.2, 4 * resolution);
  const raw = span / 4;
  const decade = 10 ** Math.floor(Math.log10(raw));
  const unit = [1, 2, 2.5, 5, 10].reduce((a, b) =>
    Math.abs(a - raw / decade) <= Math.abs(b - raw / decade) ? a : b,
  );
  const step = unit * decade;
  const digits = Math.max(
    0,
    (unit === 2.5 ? 1 : 0) - Math.floor(Math.log10(step)),
  );

  // Place round ticks inside the sweep instead of labelling arbitrary quartiles.
  // Radial distributions retain their zero baseline.
  const pad = (span - (hi - lo)) / 2 + 0.08 * span;
  const bottom = includeZero ? Math.floor(lo / step) * step : lo - pad;
  const top = includeZero
    ? Math.max(bottom + step, Math.ceil(hi / step) * step)
    : hi + pad;
  const first = Math.ceil(bottom / step - 1e-9);
  const last = Math.floor(top / step + 1e-9);
  const project = (v: number) => (100 * (top - v)) / (top - bottom);
  const ticks = Array.from({ length: last - first + 1 }, (_, i) => ({
    label: ((last - i) * step).toFixed(digits),
    top: project((last - i) * step),
  }));
  return { ticks, y: (v: number) => project(v / scale), exp };
}
