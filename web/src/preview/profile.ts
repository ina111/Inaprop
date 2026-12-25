// Shared schematic envelope. The lift/drag model does not supply coordinates.
export function profile(angle: number, thickness: number) {
  const x = (1 - Math.cos(angle)) / 2;
  const h =
    5 *
      (thickness || 0.12) *
      (0.2969 * Math.sqrt(x) -
        0.126 * x -
        0.3516 * x * x +
        0.2843 * x ** 3 -
        0.1036 * x ** 4) *
      Math.sign(Math.sin(angle)) +
    0.08 * x * (1 - x);
  return [x, h];
}
