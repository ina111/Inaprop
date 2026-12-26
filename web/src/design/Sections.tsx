import { ShapeSettings } from "./ShapeSettings";
import { PolarInput } from "./PolarInput";
import { Button } from "../components/ui/button";
import { NumberField } from "../components/ui/NumberField";
import { useRef, useState } from "react";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import type { Design, foil } from "../model";
import { hasFX } from "../preview/profile";

type Section = typeof foil;
const modelFields = {
  zero: "零揚力角 (rad)",
  slope: "揚力傾斜 (1/rad)",
  min: "最小 Cl",
  max: "最大 Cl",
  cdmin: "最小 Cd",
  at: "最小 Cd 時の Cl",
  k: "抗力係数 k",
  reference: "基準 Re",
  exponent: "Re 指数",
};
const keys = Object.keys(modelFields) as (keyof typeof modelFields)[];
const percent = (n: number) => Number((100 * n).toPrecision(10));
function validPositions(s: Section[]) {
  return s.every(
    (a, j) => Number.isFinite(a.pos) && (!j || a.pos > s[j - 1].pos),
  );
}
function midpoint(a: Section, b: Section) {
  const s = { ...a };
  for (const k of [...keys, "pos", "cl", "thickness"] as const)
    s[k] = (a[k] + b[k]) / 2;
  return s;
}

export function Sections({
  design: d,
  update,
  choose,
}: {
  design: Design;
  update: (v: Design) => void;
  choose: (fraction: number) => void;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const [selected, pick] = useState(0);
  const [individual, split] = useState(d.sections.length > 2);
  const [confirming, confirmAll] = useState(false);
  const s = d.sections;
  const i = Math.min(selected, s.length - 1);
  const section = s[i];
  const radius = (pos: number) => d.hub + pos * (d.radius - d.hub);
  const search = d.smooth || (d.method === "Harada" && d.polar && d.optimizeCl);
  const variable = s.some(
    (a) =>
      !Object.is(a.cl, s[0].cl) ||
      (!d.catalogThickness && !Object.is(a.thickness, s[0].thickness)) ||
      (!d.polar &&
        (a.name !== s[0].name || keys.some((k) => !Object.is(a[k], s[0][k])))),
  );
  const validPosition = validPositions(s);
  const byPoint = individual || variable || !validPosition;
  const interior = i > 0 && i < s.length - 1;
  function focus(j: number, pos = s[j].pos) {
    split(true);
    pick(j);
    confirmAll(false);
    const ratio = radius(pos) / d.radius;
    if (Number.isFinite(ratio) && ratio >= 0 && ratio <= 1) choose(ratio);
  }
  function patch(v: Partial<Section>, target = i) {
    confirmAll(false);
    if (byPoint) split(true);
    update({
      ...d,
      sections: s.map((a, j) =>
        !byPoint || target === j ? { ...a, ...v } : a,
      ),
    });
  }
  function uniform() {
    // Retain unused model data when a polar is active.
    const next = s.map((a) =>
      d.polar
        ? {
            ...a,
            cl: section.cl,
            thickness: d.catalogThickness ? a.thickness : section.thickness,
          }
        : { ...section, pos: a.pos },
    );
    update({ ...d, sections: next });
    split(false);
    pick(0);
    confirmAll(false);
  }
  const after = Math.min(i, s.length - 2);
  const inserted = midpoint(s[after], s[after + 1]);
  function add() {
    const next = s.slice();
    next.splice(after + 1, 0, inserted);
    update({ ...d, sections: next });
    focus(after + 1, inserted.pos);
    requestAnimationFrame(() => {
      const field = grid.current?.querySelector<HTMLInputElement>(
        '[data-active="true"] input',
      );
      grid.current?.scrollIntoView({ block: "nearest" });
      field?.focus({ preventScroll: true });
      field?.select();
    });
  }
  function remove() {
    update({ ...d, sections: s.filter((_, j) => i !== j) });
    focus(i - 1);
  }
  const name = (j: number) =>
    j === 0 ? "ハブ端" : j === s.length - 1 ? "翼端" : "中間 " + j;
  const positionOK = (j: number) =>
    Number.isFinite(s[j].pos) &&
    (!j || s[j].pos > s[j - 1].pos) &&
    (j === s.length - 1 || s[j].pos < s[j + 1].pos);
  const liftName = search ? "初期 Cl" : "設計 Cl";
  const validLift = (a: Section) =>
    a.cl > 0 && (d.polar !== null || (a.cl >= a.min && a.cl <= a.max));
  const maxCl = Math.max(1, ...s.map((a) => a.cl));
  const graphOK =
    validPosition && Number.isFinite(maxCl) && s.every((a) => a.cl > 0);
  const x = (a: Section) => 9 + 242 * a.pos;
  const y = (a: Section) => 52 - (44 * a.cl) / maxCl;
  function revealGrid() {
    focus(i);
    requestAnimationFrame(() =>
      grid.current?.scrollIntoView({ block: "nearest" }),
    );
  }
  return (
    <section className="foilSection">
      <h2>翼型の選択</h2>
      <PolarInput
        design={d}
        update={(next) => {
          confirmAll(false);
          update(next);
        }}
      />
      <h2>断面の設計</h2>
      <p>
        設計 Cl は目標の揚力係数です。同じ循環なら、Cl
        を大きくすると翼弦は短くなります。
      </p>
      {d.method === "Harada" && (
        <label>
          設計 Cl の決め方
          <select
            aria-label="循環に応じた設計 Cl"
            value={
              d.smooth ? "smooth" : d.polar && d.optimizeCl ? "search" : "fixed"
            }
            onChange={(e) =>
              update({
                ...d,
                smooth: e.target.value === "smooth" ? {} : undefined,
                optimizeCl: e.target.value !== "fixed",
              })
            }
          >
            <option value="fixed">指定した Cl を使用</option>
            <option value="smooth">滑らかな形状を探索・桁を考慮</option>
            {d.polar && (
              <option value="search">断面ごとに抗力を最小化（研究用）</option>
            )}
          </select>
        </label>
      )}
      {d.smooth ? (
        <ShapeSettings
          design={d}
          update={(next) => {
            const spar = next.smooth?.spar;
            if (spar && !d.smooth?.spar)
              choose(radius(spar.end / 200) / d.radius);
            update(next);
          }}
        />
      ) : search ? (
        <p>
          隣の断面との連続性を考慮しないため、翼弦や取付角が急変する場合があります。
        </p>
      ) : null}
      <div
        className="switch spanModes"
        role="group"
        aria-label="断面の設定範囲"
      >
        <button
          type="button"
          aria-pressed={!byPoint}
          disabled={!validPosition}
          onClick={() => {
            if (variable) confirmAll(true);
            else {
              split(false);
              confirmAll(false);
            }
          }}
        >
          全体を一括
        </button>
        <button type="button" aria-pressed={byPoint} onClick={revealGrid}>
          位置ごと
        </button>
      </div>
      {confirming && byPoint && (
        <div className="applyAll">
          <p>各位置の設定を「{name(i)}」の値で上書きしますか？</p>
          <Button size="sm" variant="outline" onClick={() => confirmAll(false)}>
            キャンセル
          </Button>
          <Button size="sm" onClick={uniform}>
            全体に適用
          </Button>
        </div>
      )}
      {byPoint ? (
        <>
          <p>ハブ端を 0%、翼端を 100% として、設定点の間を線形補間します。</p>
          <div ref={grid} className="pointEditor">
            {graphOK && (
              <>
                <div className="plotCaption">
                  {liftName} の分布 <span>ハブ端 → 翼端</span>
                </div>
                <svg
                  className="spanPlot"
                  viewBox="0 0 260 60"
                  role="img"
                  aria-label={liftName + " の分布"}
                >
                  <path
                    d="M9 8V52H251V8M130 8V52"
                    fill="none"
                    stroke="#dce5ef"
                    strokeDasharray="3 3"
                  />
                  <polyline
                    fill="none"
                    stroke="var(--plot)"
                    strokeWidth="1.6"
                    points={s.map((a) => x(a) + "," + y(a)).join(" ")}
                  />
                  {s.map((a, j) => (
                    <g
                      key={j}
                      onClick={() => focus(j)}
                      style={{ cursor: "pointer" }}
                    >
                      <circle
                        cx={x(a)}
                        cy={y(a)}
                        r={j === i ? 5 : 3.5}
                        fill={j === i ? "var(--marker-orange)" : "white"}
                        stroke={j === i ? "#9d5626" : "var(--plot)"}
                        strokeWidth="1.5"
                      />
                      <circle cx={x(a)} cy={y(a)} r="9" fill="transparent" />
                    </g>
                  ))}
                </svg>
              </>
            )}
            <div className="stationPicker">
              <div>
                <span>設定点</span>
                <span>位置 %</span>
                <span>半径 m</span>
                <span>{liftName}</span>
              </div>
              {s.map((a, j) => (
                <div key={j} data-active={i === j} onClick={() => focus(j)}>
                  <button
                    type="button"
                    aria-pressed={i === j}
                    title="最寄りの計算断面を3Dで確認"
                  >
                    {name(j)}
                  </button>
                  {j === 0 || j === s.length - 1 ? (
                    <span>{percent(a.pos)}</span>
                  ) : (
                    <input
                      type="number"
                      step="any"
                      aria-label={name(j) + " の位置 (%)"}
                      aria-invalid={!positionOK(j)}
                      value={Number.isFinite(a.pos) ? percent(a.pos) : ""}
                      onFocus={() => focus(j)}
                      onChange={(e) => {
                        const pos = e.target.valueAsNumber / 100;
                        patch({ pos }, j);
                        focus(j, pos);
                      }}
                    />
                  )}
                  <span>
                    {Number.isFinite(radius(a.pos))
                      ? radius(a.pos).toFixed(3)
                      : "—"}
                  </span>
                  <input
                    type="number"
                    step="any"
                    aria-label={name(j) + " の" + liftName}
                    aria-invalid={!validLift(a)}
                    value={Number.isFinite(a.cl) ? a.cl : ""}
                    onFocus={() => focus(j)}
                    onChange={(e) => patch({ cl: e.target.valueAsNumber }, j)}
                  />
                </div>
              ))}
            </div>
            <div className="pointActions">
              <Button
                size="sm"
                variant="ghost"
                title="断面を追加"
                disabled={
                  !validPosition ||
                  !(
                    inserted.pos > s[after].pos &&
                    inserted.pos < s[after + 1].pos
                  )
                }
                onClick={add}
              >
                <Plus />{" "}
                {validPosition
                  ? Number(percent(inserted.pos).toFixed(3)) + "% に追加"
                  : "設定点を追加"}
              </Button>
              {interior && (
                <Button
                  size="sm"
                  variant="ghost"
                  title="断面を削除"
                  onClick={remove}
                >
                  <Trash2 />
                  削除
                </Button>
              )}
            </div>
          </div>
          <h3>
            {name(i)}の設定
            <small>
              {validPosition && d.radius > 0
                ? "r/R " + (radius(section.pos) / d.radius).toFixed(3)
                : "位置を確認"}
            </small>
          </h3>
        </>
      ) : (
        <p>ハブ端から翼端まで同じ値を使います。</p>
      )}
      {(!byPoint || !d.catalogThickness) && (
        <div className="inputs">
          {!byPoint && (
            <NumberField
              label={liftName}
              value={section.cl}
              invalid={!validLift(section)}
              change={(cl) => patch({ cl })}
            />
          )}
          {!d.catalogThickness && (
            <NumberField
              label="翼厚比"
              unit="%"
              value={percent(section.thickness)}
              change={(v) => patch({ thickness: v / 100 })}
            />
          )}
        </div>
      )}
      {d.smooth ? (
        <p>初期 Cl は探索の出発点です。最終的な Cl は性能計算で決まります。</p>
      ) : (
        search && <p>入力値を起点に、各計算断面で Cl を探索します。</p>
      )}
      {!d.catalogThickness && (
        <p>
          翼厚比は形状と CAD に反映します。0% は
          {hasFX(d) ? "FX63-137 の標準厚" : "12% の近似形状"}を使います。
        </p>
      )}
      {!d.polar && (
        <details className="modelDetails">
          <summary>
            揚力・抗力の近似式
            <ChevronDown />
          </summary>
          <p>{byPoint ? name(i) : "全体"}に適用します。翼型名は記録用です。</p>
          <div className="inputs">
            <label className="wide">
              翼型名
              <input
                value={section.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            {keys.map((k) => (
              <NumberField
                key={k}
                label={modelFields[k]}
                value={section[k]}
                change={(n) => patch({ [k]: n })}
              />
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
