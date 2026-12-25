// Join only adjacent readable samples. Rings = paper, lines = Wasm.
export function plotTheory(rows) {
  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="1190" height="924" viewBox="0 0 1190 924" font-family="sans-serif" font-size="13" fill="#24354c">
<title>NAL TR-1071 • theory and Appendix B replay</title>
<rect width="1190" height="924" fill="white"/>
<text x="33" y="37" font-weight="bold" font-size="20">NAL TR-1071 · Theory replay</text>
<circle cx="535" cy="31" r="4" stroke="#24354c" stroke-width="2" fill="white"/><text x="548" y="36">Published theory</text>
<path d="M709 31h30" stroke="#24354c" stroke-width="2.5"/><text x="750" y="36">Rust / Wasm</text>
<text x="1156" y="36" text-anchor="end">Advance ratio J →</text>`,
  ];
  const colors = ["#1559a6", "#b65214", "#008274", "#93469d"];
  for (const [i, id] of [
    "19",
    "20",
    "21",
    "22a",
    "22b",
    "22c",
    "24b",
    "24a",
    "24c",
  ].entries()) {
    const group = rows.filter((r) => r.fig === id);
    const pitch = id.startsWith("22");
    const q = group[0].quantity;
    const x0 = 67 + (i % 3) * 389,
      y0 = 121 + Math.floor(i / 3) * 285;
    const ticks =
      q === "CT"
        ? [-0.02, 0, 0.02, 0.04, 0.06, 0.08]
        : q === "CQ"
          ? [-0.004, 0, 0.004, 0.008, 0.012, 0.016]
          : [50, 60, 70, 80, 90, 100];
    const xs = pitch
      ? [1.5, 1.7, 1.9, 2.1, 2.3]
      : [1.1, 1.3, 1.5, 1.7, 1.9, 2.1];
    const x = (j) => x0 + (319 * (j - xs[0])) / (xs.at(-1) - xs[0]);
    const y = (v) =>
      y0 + (170 * (ticks.at(-1) - v)) / (ticks.at(-1) - ticks[0]);
    const point = (r, k) =>
      [x(r.j), y(r[k] * (q === "eta" ? 100 : 1))].map((n) => n.toFixed(2));
    out.push(
      `<text x="${x0}" y="${y0 - 41}" font-size="16" font-weight="bold">Fig. ${id} · ${q === "eta" ? "Efficiency (%)" : q}</text>`,
    );
    for (const tick of ticks)
      out.push(
        `<path d="M${x0} ${y(tick)}h319" stroke="${tick ? "#dfe7ee" : "#92a4b5"}"/><text x="${x0 - 7}" y="${y(tick) + 4}" text-anchor="end">${tick}</text>`,
      );
    for (const v of xs)
      out.push(
        `<text x="${x(v)}" y="${y0 + 189}" text-anchor="middle">${v}</text>`,
      );
    for (const [k, key] of [...new Set(group.map((r) => r.series))].entries()) {
      const c = colors[pitch ? k : (key - 13) / 4],
        data = group.filter((r) => r.series === key);
      out.push(
        `<text x="${x0 + k * 78}" y="${y0 - 16}" fill="${c}" font-weight="bold">${key}${pitch ? "°" : " m/s"}</text>`,
      );
      const path = data
        .map(
          (r, n) =>
            (n && r.j - data[n - 1].j < 0.14 ? "L" : "M") +
            point(r, "predicted").join(" "),
        )
        .join(" ");
      out.push(
        `<path d="${path}" fill="none" stroke="${c}" stroke-width="2.1"/>`,
      );
      for (const r of data) {
        const [cx, cy] = point(r, "paper");
        out.push(
          `<circle cx="${cx}" cy="${cy}" r="3.5" stroke="${c}" stroke-width="1.4" fill="none"/>`,
        );
      }
    }
  }
  return out.join("\n") + "</svg>\n";
}
