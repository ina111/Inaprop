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

// Keep the input domain exact: moving the endpoints would also move the
// selected operating condition relative to the pointer.
export function horizontalTicks(lo: number, hi: number, width: number) {
  const span = hi - lo;
  if (!(span > 0) || !Number.isFinite(span)) return [];
  const target = Math.max(3, Math.min(8, width / 70));
  const raw = span / target;
  const decade = 10 ** Math.floor(Math.log10(raw));
  // Compare spacing ratios so a half-step doesn't crowd the axis.
  const step =
    decade *
    [1, 2, 2.5, 5, 10].reduce((a, b) =>
      raw / decade < Math.sqrt(a * b) ? a : b,
    );
  const first = Math.ceil(lo / step - 1e-9);
  const last = Math.floor(hi / step + 1e-9);
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last))
    return [
      { left: 0, label: String(lo) },
      { left: 100, label: String(hi) },
    ];

  // Remove multiplication noise without rounding the labels of narrow ranges
  // to the same number.
  const digits = Math.min(
    17,
    Math.max(
      2,
      Math.ceil(Math.log10(Math.max(Math.abs(lo), Math.abs(hi)) / step)) + 2,
    ),
  );
  const ticks = Array.from({ length: last - first + 1 }, (_, i) => {
    const value = Number(((first + i) * step).toPrecision(digits));
    return {
      left: Math.max(0, Math.min(100, ((value - lo) / span) * 100)),
      label: String(value),
    };
  });
  const labelWidth = Math.max(...ticks.map((t) => t.label.length)) * 7 + 14;
  const stride = Math.max(
    1,
    Math.ceil(labelWidth / Math.max(1, width * (step / span))),
  );
  return ticks.filter((_, i) => i % stride === 0);
}
