// NAL TR-1071. Center ordinates of the printed THEORY lines only.
// pdftoppm -scale-to S -x X -y Y. Columns spaced by 0.1 in J.
// Nulls denote occlusion, merged traces or samples outside the plot.
type Trace = (number | null)[];
type Figure = {
  id: string;
  quantity: "CT" | "CQ" | "eta";
  origin: number;
  scale: number;
  speed?: number;
  curves: [number, Trace][];
};
export const figures: Figure[] = [
  // PDF p25 S1800 X615 Y127. X = 67+360(J-1)
  {
    id: "19",
    quantity: "CT",
    origin: 593,
    scale: 7200,
    curves: [
      [13, [114, 156, 208, 263, 318, 360, 400, 456, 530, 622, 708]],
      [25, [82, 116, 160, 211, 258, 296, 340, 401, 477, 558, 637]],
    ],
  },
  // PDF p26 S1800 X50 Y314. X = 118+356(J-1)
  {
    id: "20",
    quantity: "CQ",
    origin: 579,
    scale: 35800,
    curves: [
      [13, [97, 96, 120, 160, 198, 228, 260, 321, 418, 530, 616]],
      [25, [84, 78, 90, 114, 139, 163, 197, 266, 366, 482, 574]],
    ],
  },
  // PDF p26 S1800 X421 Y1090. X = 513(J-1)
  {
    id: "21",
    quantity: "eta",
    origin: 1028,
    scale: 1028,
    curves: [
      [13, [136, 138, 137, 126, 138, 154, 180, 235, 406]],
      [17, [118, 112, 108, 106, 110, 116, 128, 160, 249]],
      [21, [110, 102, 98, 95, 97, 100, 110, 133, 196]],
      [25, [104, 96, 92, 88, 88, 90, 98, 116, 168]],
    ],
  },
  // PDF p27 S1800 X600 Y160. X = 91+360(J-1.4) or 90+359(J-1.4)
  {
    id: "22a",
    quantity: "CT",
    origin: 557,
    scale: 7180,
    speed: 21,
    curves: [
      [-2, [328, 398, 482, 563, 642]],
      [0, [270, 312, 373, 450, 530, 612]],
      [2, [220, 256, 296, 344, 412, 490, 563]],
      [4, [null, 206, 240, 274, 314, 374, 444, 514, 597]],
    ],
  },
  {
    id: "22b",
    quantity: "CQ",
    origin: 1433,
    scale: 35650,
    speed: 21,
    curves: [
      [-2, [1105, 1181, 1286, 1393]],
      [0, [1026, 1062, 1126, 1230, 1344, null]],
      [2, [962, 982, 1010, 1066, 1156, 1275, 1387]],
      [4, [875, 910, 932, 956, 996, 1075, 1184, 1310, 1412]],
    ],
  },
  // PDF p28 S1580 X252 Y97. X = 89+490(J-1.4)
  {
    id: "22c",
    quantity: "eta",
    origin: 944,
    scale: 898,
    speed: 21,
    curves: [
      [-2, [136, 145, 174, 267]],
      [0, [null, 136, 144, 164, 223]],
      [2, [null, null, 136, 142, 158, 195, 316]],
      [4, [null, 130, 132, 134, 140, 152, 177, 240, 442]],
    ],
  },
  // PDF p29 S1570 X76 Y130. X origins 30,519,253. Widths per J 312,314,451.
  {
    id: "24a",
    quantity: "CQ",
    origin: 501,
    scale: 31200,
    curves: [
      [13, [78, 80, 98, 128, 158, 188, 224, 262, 321, 408, 501]],
      [25, [null, 64, 74, 96, 118, 139, 170, 226, 291, 366, 440]],
    ],
  },
  {
    id: "24b",
    quantity: "CT",
    origin: 501,
    scale: 6250,
    curves: [
      [13, [88, 121, 167, 222, 269, 302, 334, 391, 474, 560, 629]],
      [25, [62, 87, 127, 169, 209, 242, 282, 335, 418, 508, 581]],
    ],
  },
  {
    id: "24c",
    quantity: "eta",
    origin: 1703,
    scale: 896,
    curves: [
      [13, [930, 926, 932, 952, null, 976, 964, null, null]],
      [17, [null, 904, 904, 908, 914, 916, 920, 995, null]],
      [21, [null, 896, 892, 890, 894, 896, 903, 952, 1220]],
      [25, [915, 890, 885, 884, 884, 887, 892, 926, 1168]],
    ],
  },
];

// Calibrate x from the top and bottom borders of the scanned graph.
// [pixel columns, left J, left and right x at top and bottom, top and
// bottom y, J span]. Never align to the predicted curve.
const axes: Record<
  string,
  [number[], number, number, number, number, number, number, number, number]
> = {
  "19": [
    [103, 139, 175, 211, 247, 282, 318, 354, 390, 426, 462],
    1,
    67.5,
    536,
    64,
    532,
    54,
    808,
    1.3,
  ],
  "20": [
    [153, 189, 225, 260, 296, 331, 367, 403, 438, 474, 509],
    1,
    118,
    581,
    118,
    580,
    42,
    685,
    1.3,
  ],
  "21": [
    [51, 103, 154, 205, 256, 308, 359, 411, 462],
    1,
    0,
    513,
    0,
    513,
    0,
    514,
    1,
  ],
  "22a": [
    [163, 199, 235, 271, 307, 343, 379, 415, 451],
    1.4,
    91.5,
    524,
    90,
    521,
    198,
    772,
    1.2,
  ],
  "22b": [
    [162, 198, 234, 270, 306, 342, 378, 414, 450],
    1.4,
    93,
    524,
    89,
    519,
    863,
    1504,
    1.2,
  ],
  "22c": [
    [139, 188, 237, 286, 335, 384, 433, 482, 531],
    1.4,
    89,
    579,
    90,
    579,
    46,
    495,
    1,
  ],
  "24a": [
    [61, 92, 124, 155, 186, 217, 249, 280, 311, 343, 374],
    1,
    30,
    438,
    28,
    435,
    33,
    594,
    1.3,
  ],
  "24b": [
    [550, 581, 613, 644, 675, 706, 738, 769, 800, 832, 863],
    1,
    519,
    927,
    517,
    924,
    33,
    688,
    1.3,
  ],
  "24c": [
    [298, 343, 388, 433, 478, 523, 568, 614, 659],
    1,
    253,
    705,
    250,
    702,
    807,
    1255,
    1,
  ],
};
export function coordinate(id: string, i: number, y: number) {
  const [xs, j0, l, r, l2, r2, top, bottom, width] = axes[id];
  const h = (y - top) / (bottom - top),
    left = l + (l2 - l) * h,
    right = r + (r2 - r) * h;
  return {
    j: j0 + ((xs[i] - left) * width) / (right - left),
    x: xs[i],
    dx: width / (right - left),
  };
}
