import { sparSection } from "../design/spar";
import { ScanLine, ChevronLeft, ChevronRight } from "lucide-react";
import { degrees, type CalculatedCase } from "../model";
import { profile, hasFX } from "../preview/profile";
export function Inspector({
  item,
  index,
  set,
}: {
  item: CalculatedCase;
  index: number;
  set: (n: number) => void;
}) {
  const pts = item.result.points,
    p = pts[index],
    d = item.design;
  const spar = d.smooth?.spar;
  const section = spar && sparSection(d, p.thickness, spar.position);
  const inside = spar && (p.r - d.hub) / (d.radius - d.hub) <= spar.end / 100;
  const angle = p.theta * degrees;
  const displayAngle = inside ? 0 : angle;
  const outline = Array.from({ length: 96 }, (_, i) => {
    const [x, h] = profile((i * Math.PI) / 48, p.thickness, d);
    return [172 * (x - 0.5), -172 * h].join(",");
  }).join(" ");
  const scale = Math.min(
    1,
    74 / (172 * Math.abs(Math.sin(inside ? 0 : p.theta)) + 30),
  );
  return (
    <section className="inspector card">
      <h3>
        <ScanLine size={17} />
        翼断面{" "}
        <small>
          r/R <b>{(p.r / d.radius).toFixed(3)}</b>
        </small>
      </h3>
      <svg
        className="foilPlot"
        viewBox="0 0 224 88"
        role="img"
        aria-label={
          inside ? "翼弦を水平にした断面と円筒桁" : "翼断面の模式図と取付角"
        }
      >
        <path d="M6 44H218 M112 4V84" stroke="#bccbd7" strokeDasharray="4 3" />
        {p.chord > 0 ? (
          <g
            transform={`translate(112 44) scale(${item.clockwise ? -1 : 1} 1) rotate(${displayAngle}) scale(${scale})`}
          >
            <polygon
              fill="var(--foil-fill)"
              stroke="var(--plot)"
              strokeWidth="1.7"
              points={outline}
            />
            <path
              d="M-100 0H100"
              stroke="var(--color-accent-foreground)"
              strokeDasharray="5 3"
            />
            {section && spar && inside && (
              <g
                transform={`translate(${172 * (section.x - 0.5)} ${-172 * section.center})`}
                data-spar=""
              >
                <circle
                  r={
                    (172 * (spar.diameter / 2 + spar.allowance)) /
                    (1000 * p.chord)
                  }
                  fill="none"
                  stroke="var(--plot-secondary)"
                  strokeWidth="1"
                  strokeDasharray="2 1"
                />
                <circle
                  r={(172 * spar.diameter) / (2000 * p.chord)}
                  fill="var(--plot-secondary)"
                  fillOpacity=".2"
                  stroke="var(--plot-secondary)"
                  strokeWidth="1.4"
                />
              </g>
            )}
          </g>
        ) : (
          <text x="112" y="36" textAnchor="middle" fontSize="12">
            翼弦長 0
          </text>
        )}
        {inside && (
          <text x="6" y="12" fontSize="10" fill="var(--muted)">
            翼弦水平　桁 Ø{spar.diameter} mm
          </text>
        )}
        <text x="219" y="81" textAnchor="end" fill="#687c8e" fontSize="10">
          {hasFX(d) ? "FX63-137" : d.catalogThickness ? d.polarName : "模式図"}
        </text>
      </svg>
      <div className="station">
        <button
          disabled={!index}
          title="根元側へ"
          onClick={() => set(index - 1)}
        >
          <ChevronLeft />
        </button>
        <input
          type="range"
          aria-label="翼断面の半径位置"
          min={0}
          max={pts.length - 1}
          value={index}
          onChange={(e) => set(+e.target.value)}
        />
        <button
          disabled={index === pts.length - 1}
          title="翼端側へ"
          onClick={() => set(index + 1)}
        >
          <ChevronRight />
        </button>
      </div>
      <dl>
        {[
          ["半径", p.r.toFixed(3), "m"],
          ["翼弦長", (p.chord * 1000).toFixed(1), "mm"],
          ...(section
            ? [
                [
                  inside ? "桁位置の翼厚" : "翼厚（桁範囲外）",
                  (p.chord * 1000 * section.depth).toFixed(1),
                  "mm",
                ],
              ]
            : []),
          ...(section && spar && inside
            ? [
                [
                  "桁と外形の隙間",
                  (p.chord * 1000 * section.radius - spar.diameter / 2).toFixed(
                    2,
                  ),
                  "mm",
                ],
              ]
            : []),
          ["取付角", angle.toFixed(2), "°"],
          ["迎角", (p.alpha * degrees).toFixed(2), "°"],
          ["レイノルズ数", Math.round(p.re).toLocaleString("en-US"), ""],
        ].map(([label, v, u]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {v} <small>{u}</small>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
