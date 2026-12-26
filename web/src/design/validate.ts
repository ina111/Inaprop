import { deriveAir } from "./weather";
import type { Design } from "../model";

// Fast checks while typing. Rust still validates every request.
export function inputError(d: Design) {
  const a = d.drive;
  if (a) {
    if ("value" in a) {
      if (!(a.value > 0))
        return {
          key: "drive",
          message: "供給する動力・トルクには正の値を入力してください。",
        };
    } else if (
      !(a.ratio > 0 && a.efficiency > 0 && a.efficiency <= 100) ||
      a.curve.some(
        ([x, y], i) => !(x >= 0 && y >= 0) || (i > 0 && x <= a.curve[i - 1][0]),
      )
    )
      return {
        key: "drive",
        message:
          "変速比は正、効率は0%超〜100%、特性値は0以上で回転数を昇順にしてください。",
      };
  }
  if (d.smooth && d.method !== "Harada")
    return {
      key: "smooth",
      message: "滑らかな形状と桁の設計には原田法を指定してください。",
    };
  const spar = d.smooth?.spar;
  if (
    spar &&
    (!(spar.diameter > 0) ||
      !(spar.allowance >= 0) ||
      !(spar.position > 0 && spar.position < 100) ||
      !(spar.end > 0 && spar.end <= 100))
  )
    return {
      key: "smooth",
      message:
        "桁外径は正の値、片側の余裕は0以上、位置は0〜100%の内側、範囲は0%より大きく100%以下で指定してください。",
    };
  if (d.smooth?.secondary !== undefined && !(d.smooth.secondary > 0))
    return { key: "smooth", message: "第2速度には正の値を入力してください。" };
  if (d.weather && !d.directAir) {
    const air = deriveAir(d.weather);
    if ("message" in air) return air;
  }
  const positive = {
    radius: "半径",
    power: "入力動力",
    speed: "飛行速度",
    rpm: "回転数",
    rho: "空気密度",
    nu: "動粘性係数",
  };
  for (const key of Object.keys(positive) as (keyof typeof positive)[]) {
    if (!Number.isFinite(d[key]) || d[key] <= 0)
      return { key, message: positive[key] + "は正の数を入力してください。" };
  }
  if (!Number.isInteger(d.blades) || d.blades < 1 || d.blades > 16)
    return {
      key: "blades",
      message: "翼枚数は1〜16の整数で入力してください。",
    };
  if (!Number.isFinite(d.hub) || d.hub < 0 || d.radius - d.hub <= 0.0001)
    return {
      key: "hub",
      message: "ハブ半径は0以上、半径との差は0.0001 mより大きくしてください。",
    };
  if (d.method === "NAL" && d.hub === 0)
    return {
      key: "hub",
      message: "NALではハブ半径を正にしてください。標準条件も読み込めます。",
    };
  if (!Number.isFinite(d.pitch))
    return { key: "pitch", message: "取付角の増分を入力してください。" };
  if (d.cd90 !== null && !(Number.isFinite(d.cd90) && d.cd90 > 0))
    return { key: "cd90", message: "Cd90は正の数を入力してください。" };
  for (const [i, s] of d.sections.entries()) {
    const message =
      (i === 0
        ? "ハブ端"
        : i === d.sections.length - 1
          ? "翼端"
          : "中間 " + i) + "の";
    if (Object.entries(s).some(([k, v]) => k !== "name" && !Number.isFinite(v)))
      return {
        key: "sections",
        message: message + "数値をすべて入力してください。",
      };
    if (s.pos < 0 || s.pos > 1 || (i > 0 && s.pos <= d.sections[i - 1].pos))
      return {
        key: "sections",
        message:
          "設定点の位置はハブ端 0% から翼端 100% まで昇順にしてください。",
      };
    if (s.cl <= 0 || s.thickness < 0)
      return {
        key: "sections",
        message: message + "設計 Cl は正、翼厚比は0以上にしてください。",
      };
    if (
      !d.polar &&
      (s.cl < s.min ||
        s.cl > s.max ||
        s.reference <= 0 ||
        s.cdmin < 0 ||
        s.k < 0 ||
        s.slope <= 0)
    )
      return {
        key: "sections",
        message:
          message + "Cl の範囲・揚力傾斜・抗力・基準 Re を確認してください。",
      };
  }
}
