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

export function plotNal(series: import("./nal").Series[]) {
  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="510" viewBox="0 0 1000 510" font-family="sans-serif" font-size="13" fill="#213047">
 <title>NAL TR-1071 · Fig. 22 — digitized observations and BEM predictions</title>
 <rect width="1000" height="510" fill="white"/>
 <text x="30" y="36" font-size="20" font-weight="bold">FX63-137 · 21 m/s</text>
 <circle cx="397" cy="30" r="4" fill="#114ba0"/><text x="410" y="35">NAL Fig. 22</text>
 <path d="M550 30h28" stroke="#b3450c" stroke-width="2.5"/><text x="590" y="35">Inaprop BEM</text>
 <text x="964" y="35" text-anchor="end">Advance ratio J →</text>`,
  ];
  for (const [i, s] of series.entries()) {
    const left = 67 + (i % 5) * 187,
      top = i < 5 ? 98 : 318;
    const x = (j: number) => left + ((j - 1.4) * 150) / 1.2;
    const y = (v: number) =>
      top + 150 * (i < 5 ? (0.055 - v) / 0.075 : (0.016 - v) / 0.018);
    out.push(
      `<text x="${left + 75}" y="${top - 13}" font-size="15" font-weight="bold" text-anchor="middle">${s.name} · ${s.pitch > 0 ? "+" : ""}${s.pitch}°</text>`,
    );
    for (const v of i < 5
      ? [-0.02, 0, 0.02, 0.04]
      : [0, 0.004, 0.008, 0.012, 0.016]) {
      out.push(
        `<path d="M${left} ${y(v)}h150" stroke="${v === 0 ? "#8096b0" : "#dce4ee"}"/>`,
      );
      if (i % 5 === 0)
        out.push(
          `<text x="${left - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`,
        );
    }
    for (const j of [1.4, 1.8, 2.2, 2.6])
      out.push(
        `<text x="${x(j)}" y="${top + 170}" text-anchor="middle">${j}</text>`,
      );
    out.push(
      `<polyline fill="none" stroke="#b3450c" stroke-width="2.5" points="${s.points.map(([j, , v]) => x(j).toFixed(2) + "," + y(v).toFixed(2)).join(" ")}"/>`,
    );
    for (const [j, v] of s.points)
      out.push(
        `<circle cx="${x(j).toFixed(2)}" cy="${y(v).toFixed(2)}" r="3.6" fill="#114ba0"/>`,
      );
  }
  return out.join("\n") + "</svg>\n";
}
