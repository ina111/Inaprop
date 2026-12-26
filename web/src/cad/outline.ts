export type Outline = { width: number[]; camber: number[] };
// Selig format only. Normalize neither incidence nor chord silently.
export function readOutline(text: string): Outline {
  const rows = text
    .trim()
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) =>
      line
        .trim()
        .split(/[\s,]+/)
        .map(Number),
    );
  if (rows[0]?.length !== 2 || rows[0]?.some(Number.isNaN)) rows.shift();
  if (
    rows.length < 7 ||
    rows.length > 10000 ||
    rows.some(
      (row) =>
        row.length !== 2 ||
        !row.every(Number.isFinite) ||
        row[0] < 0 ||
        row[0] > 1 ||
        Math.abs(row[1]) > 0.5,
    )
  )
    throw Error("正規化した Selig 形式の x, y 座標を指定してください。");
  const nose = rows.findIndex(([x]) => x === 0);
  const upper = rows.slice(0, nose + 1).reverse(),
    lower = rows.slice(nose);
  for (const side of [upper, lower])
    if (
      side.length < 3 ||
      side.at(-1)![0] !== 1 ||
      side.some(([x], i) => i && x <= side[i - 1][0])
    )
      throw Error(
        "後縁 (x=1) → 前縁 (x=0) → 後縁 (x=1) の順に並べてください。",
      );
  function height(side: number[][], x: number) {
    const j = side.findIndex(([v], i) => i > 0 && v >= x);
    const [x1, y1] = side[j - 1],
      [x2, y2] = side[j];
    return y1 + ((x - x1) / (x2 - x1)) * (y2 - y1);
  }
  const camber: number[] = [],
    width: number[] = [];
  for (const x of new Set(rows.map(([x]) => x))) {
    if (x !== 0 && x !== 1 && height(upper, x) <= height(lower, x))
      throw Error("上面・下面が交差しています。上面から指定してください。");
  }
  for (let i = 0; i <= 48; i++) {
    const x = (1 - Math.cos((Math.PI * i) / 48)) / 2,
      a = height(upper, x),
      b = height(lower, x);
    camber.push((a + b) / 2);
    width.push(a - b);
  }
  return { camber, width };
}
