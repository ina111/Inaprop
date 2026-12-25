// Each sample is [J, CT measured, CT simulated, CP measured, CP simulated, CT fitted, CP fitted].
export function plot(curves: number[][][]) {
  const blue = "#125dc1",
    grey = "#65758c",
    green = "#00805c";
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="940" height="586" viewBox="0 0 940 586" font-family="sans-serif" font-size="13" fill="#233650">
<title>APC Slow Flyer 10×4.7 — UIUC measurements vs Inaprop</title>
<rect width="940" height="586" fill="white"/>
<text x="38" y="35" font-size="19" font-weight="bold">APC Slow Flyer 10×4.7</text>
<circle cx="374" cy="29" r="4" fill="${blue}"/><text x="386" y="34">UIUC wind tunnel</text>
<path d="M530 29h26" stroke="${grey}" stroke-width="2" stroke-dasharray="5 4"/><text x="564" y="34">Default</text><path d="M655 29h26" stroke="${green}" stroke-width="3"/><text x="690" y="34">Fitted at 4014 rpm, J = 0.399</text>`,
  ];
  for (const [col, data] of curves.entries()) {
    const left = 66 + col * 455,
      x = (j: number) => left + (380 * (j - 0.1)) / 0.7;
    svg.push(
      `<text x="${left + 190}" y="77" text-anchor="middle" font-weight="bold" font-size="16">${col ? "6020 rpm · holdout" : "4014 rpm · includes fit point"}</text>`,
    );
    for (const row of [0, 1]) {
      const top = 105 + 232 * row;
      const ymax = row ? 0.08 : 0.12,
        ymin = row ? -0.08 : -0.12;
      const y = (v: number) => top + (175 * (ymax - v)) / (ymax - ymin);
      svg.push(
        `<text x="${left - 47}" y="${top - 7}" font-weight="bold">${row ? "CP" : "CT"}</text>`,
      );
      for (let k = row ? -2 : -3; k <= (row ? 2 : 3); k++) {
        const v = k * 0.04;
        svg.push(
          `<path d="M${left} ${y(v)}h380" stroke="${k ? "#e2e9f0" : "#8193a7"}"/><text text-anchor="end" x="${left - 9}" y="${y(v) + 4}">${v.toFixed(2)}</text>`,
        );
      }
      for (let k = 1; k <= 8; k++)
        svg.push(
          `<text x="${x(k / 10)}" y="${top + 196}" text-anchor="middle">${k / 10}</text>`,
        );
      svg.push(
        `<polyline fill="none" stroke="${grey}" stroke-width="2" stroke-dasharray="5 4" points="${data.map((d) => x(d[0]).toFixed(2) + "," + y(d[2 * row + 2]).toFixed(2)).join(" ")}"/>`,
        `<polyline fill="none" stroke="${green}" stroke-width="2"  points="${data.map((d) => x(d[0]).toFixed(2) + "," + y(d[5 + row]).toFixed(2)).join(" ")}"/>`,
      );
      for (const d of data)
        svg.push(
          `<circle cx="${x(d[0]).toFixed(2)}" cy="${y(d[2 * row + 1]).toFixed(2)}" r="3.6" fill="${blue}"/>`,
        );
    }
  }
  return (
    svg.join("\n") +
    '<text x="470" y="570" text-anchor="middle">Advance ratio J = V / (nD)</text></svg>\n'
  );
}
