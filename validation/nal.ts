// NAL TR-1071 Fig 9b, PDF page 19, pdftoppm -scale-to 1760
// crop x=230 y=110. Ordinates of chord (m) and blade angle / 100 (degrees).
// The printed scale is phi/10 in tens of degrees (check Fig 9a against Table 2).
const yChord = [
  926, 920, 915, 910, 907, 903, 901, 901, 902, 904, 906, 909, 914, 919, 926,
  933, 943, 959,
];
const yAngle = [
  479, 512, 541, 569, 593, 615, 635, 653, 671, 687, 700, 714, 725, 737, 747,
  756, 763, 765,
];
export const radius = 1.274;
export const geometry = yChord.map((y, i) => {
  const f = i < 16 ? 0.2 + i * 0.05 : i === 16 ? 0.99 : 1;
  const origin = 960 - f;
  return [
    (f * 1.287) / radius,
    (origin - y) / 690 / radius,
    (origin - yAngle[i]) / 6.9,
  ];
});

// Fig 22a/b, PDF p.27, pdftoppm -scale-to 1800, crop origin (600,160).
// Selected clearly distinguishable experimental symbols, not theory curves.
// Treat CT and CQ independently because the two scans have slightly different
// abscissas. One representative center per cluster. Table 4: 21 m/s.
type Samples = [number, number][];
export const thrust: [number, Samples][] = [
  [
    -2,
    [
      [126, 297],
      [150, 332],
      [175, 372],
      [201, 417],
      [228, 471],
      [260, 531],
      [294, 641],
    ],
  ],
  [
    0,
    [
      [177, 314],
      [200, 341],
      [226, 389],
      [260, 444],
      [293, 510],
      [330, 617],
    ],
  ],
  [
    2,
    [
      [200, 258],
      [229, 297],
      [257, 336],
      [292, 395],
      [330, 457],
      [372, 551],
    ],
  ],
  [
    3,
    [
      [208, 226],
      [225, 270],
      [255, 310],
      [289, 358],
      [326, 416],
      [366, 493],
      [412, 618],
    ],
  ],
  [
    4,
    [
      [270, 290],
      [286, 309],
      [325, 362],
      [365, 424],
      [410, 510],
      [462, 654],
    ],
  ],
];
export const torque: [number, Samples][] = [
  [
    -2,
    [
      [133, 1054],
      [156, 1083],
      [181, 1121],
      [204, 1163],
      [230, 1218],
      [260, 1287],
      [291, 1385],
    ],
  ],
  [
    0,
    [
      [184, 1034],
      [206, 1057],
      [230, 1105],
      [263, 1163],
      [293, 1236],
      [327, 1349],
    ],
  ],
  [
    2,
    [
      [208, 951],
      [235, 987],
      [263, 1026],
      [297, 1090],
      [333, 1166],
      [370, 1282],
    ],
  ],
  [
    3,
    [
      [216, 897],
      [232, 942],
      [261, 978],
      [295, 1023],
      [330, 1090],
      [367, 1183],
      [410, 1331],
    ],
  ],
  [
    4,
    [
      [276, 933],
      [292, 949],
      [330, 1008],
      [369, 1082],
      [412, 1192],
      [458, 1362],
    ],
  ],
];

export type Series = {
  name: "CT" | "CQ";
  pitch: number;
  points: [number, number, number, number][];
};

// Table 2 (NOT the trimmed tunnel specimen). Radius and chord in m, beta
// in radians. Printed tip angle is the limiting value for zero chord.
export const aircraft = [
  [0.34, 0.203, 1.235],
  [0.408, 0.232, 1.174],
  [0.476, 0.256, 1.117],
  [0.544, 0.277, 1.062],
  [0.612, 0.292, 1.01],
  [0.68, 0.307, 0.962],
  [0.748, 0.326, 0.916],
  [0.816, 0.34, 0.874],
  [0.884, 0.347, 0.834],
  [0.952, 0.35, 0.797],
  [1.02, 0.348, 0.763],
  [1.088, 0.341, 0.731],
  [1.156, 0.331, 0.701],
  [1.224, 0.317, 0.673],
  [1.292, 0.299, 0.646],
  [1.36, 0.278, 0.622],
  [1.428, 0.252, 0.599],
  [1.496, 0.222, 0.577],
  [1.564, 0.184, 0.557],
  [1.632, 0.149, 0.538],
  [1.7, 0, 0.521],
];
