import {
  box,
  curve,
  cylinder,
  join,
  lathe,
  move,
  place,
  plate,
  repeat,
  ring,
  sphere,
  tile,
  tube,
  type Geometry,
  type Matrix,
  type Vec3,
} from "./geometry";

export type SceneName =
  | "palco"
  | "vinil"
  | "globo"
  | "piano"
  | "guitarra"
  | "microfones"
  | "cabos"
  | "camarim";

export type Material = {
  color: Vec3;
  rough: number;
  metal?: number;
  coat?: number;
  glow?: Vec3;
  /** tratamento especial no shader */
  kind?: number;
};

export type Part = { shape: Geometry; look: Material; group?: number };

export type SceneModel = {
  parts: () => Part[];
  /** devolve a posição de cada grupo móvel naquele instante */
  pose: (time: number) => Matrix[];
  eye: Vec3;
  target: Vec3;
  key: Vec3;
  keyPower: number;
  studio: number;
  spots?: boolean;
  curtain?: boolean;
  flecks?: number;
  /** de onde saem os raios do globo */
  rays?: Vec3;
  /** altura da peça, para enquadrar em tela estreita */
  tall?: number;
};

const LACQUER: Material = { color: [0.012, 0.01, 0.011], rough: 0.3, coat: 1 };
const CHROME: Material = { color: [0.86, 0.84, 0.82], rough: 0.14, metal: 1 };
const GOLD: Material = { color: [0.98, 0.68, 0.36], rough: 0.2, metal: 1 };
const BRASS: Material = { color: [0.9, 0.6, 0.26], rough: 0.32, metal: 1 };
const RUBBER: Material = { color: [0.03, 0.028, 0.03], rough: 0.7 };
const WINE: Material = { color: [0.26, 0.012, 0.03], rough: 0.25, coat: 1 };
const IVORY: Material = { color: [0.86, 0.8, 0.7], rough: 0.32, coat: 0.6 };
const SKIN: Material = { color: [0.42, 0.38, 0.33], rough: 0.6 };
const WOOD: Material = { color: [0.24, 0.07, 0.035], rough: 0.35, coat: 0.7 };
const EBONY: Material = { color: [0.05, 0.028, 0.022], rough: 0.42 };
const FELT: Material = { color: [0.5, 0.02, 0.05], rough: 0.95 };
const CLOTH: Material = { color: [0.19, 0.14, 0.1], rough: 0.95, kind: 6 };
const MESH: Material = { color: [0.82, 0.78, 0.74], rough: 0.26, metal: 1, kind: 5 };
const VINYL: Material = { color: [0.012, 0.011, 0.012], rough: 0.28, kind: 3 };
const SUNBURST: Material = { color: [1, 1, 1], rough: 0.3, coat: 1, kind: 4 };

const CROWD: Material = { color: [0, 0, 0], rough: 1, kind: 8 };
const PHONE: Material = { color: [0, 0, 0], rough: 1, glow: [0.6, 0.36, 0.3], kind: 11 };
const BULB: Material = { color: [0.3, 0.2, 0.12], rough: 0.4, glow: [3.4, 1.9, 0.85], kind: 9 };

export const FLOOR_LOOK: Material = {
  color: [0.034, 0.018, 0.017],
  rough: 0.32,
  kind: 1,
};
export const VELVET_LOOK: Material = {
  color: [0.2, 0.008, 0.024],
  rough: 0.95,
  kind: 2,
};
export const WALL_LOOK: Material = {
  color: [1, 0.72, 0.52],
  rough: 1,
  kind: 7,
};

const QUARTER = Math.PI / 2;

function pole(x: number, z: number, from: number, to: number, radius = 0.022) {
  return move(cylinder(radius, to - from, 14), [x, (from + to) / 2, z]);
}

function drum(radius: number, depth: number, look: Material, front = false): Part[] {
  const lugs = repeat(8, (i) => {
    const angle = (i / 8) * Math.PI * 2;
    return move(
      box(0.035, depth * 0.55, 0.035, 0.012),
      [Math.cos(angle) * (radius + 0.012), 0, Math.sin(angle) * (radius + 0.012)],
      [0, -angle, 0]
    );
  });
  const top = depth / 2;

  return [
    { shape: cylinder(radius, depth, 44), look },
    {
      shape: join(
        lugs,
        move(ring(radius + 0.01, 0.022, 44), [0, top, 0]),
        move(ring(radius + 0.01, 0.022, 44), [0, -top, 0])
      ),
      look: CHROME,
    },
    {
      shape: move(cylinder(radius - 0.01, 0.01, 44), [0, top + 0.008, 0]),
      look: front ? { ...LACQUER, coat: 0.6 } : SKIN,
    },
  ];
}

function set(parts: Part[], at: Vec3, turn: Vec3 = [0, 0, 0], scale = 1): Part[] {
  return parts.map((part) => ({ ...part, shape: move(part.shape, at, turn, scale) }));
}

function cymbal(radius: number): Geometry {
  return lathe(
    [
      [0, 0.075],
      [radius * 0.1, 0.07],
      [radius * 0.2, 0.035],
      [radius * 0.24, 0.026],
      [radius * 0.6, 0.012],
      [radius, -0.012],
      [radius, -0.018],
      [0, 0.02],
    ],
    56
  );
}

function amplifier(width: number, height: number): Part[] {
  return [
    {
      shape: join(
        move(box(width, height, 0.52, 0.045), [0, height / 2, 0]),
        move(box(width, 0.36, 0.44, 0.045), [0, height + 0.2, 0])
      ),
      look: { ...RUBBER, rough: 0.45, coat: 0.35 },
    },
    {
      shape: join(
        move(box(width - 0.16, height - 0.16, 0.03), [0, height / 2, 0.25]),
        move(box(width - 0.16, 0.12, 0.03), [0, height + 0.27, 0.21])
      ),
      look: CLOTH,
    },
    {
      shape: join(
        move(box(width - 0.13, 0.016, 0.03, 0.006), [0, height - 0.07, 0.265]),
        move(box(width - 0.13, 0.016, 0.03, 0.006), [0, 0.07, 0.265]),
        move(box(0.016, height - 0.13, 0.03, 0.006), [-width / 2 + 0.07, height / 2, 0.265]),
        move(box(0.016, height - 0.13, 0.03, 0.006), [width / 2 - 0.07, height / 2, 0.265]),
        move(box(width - 0.16, 0.075, 0.03, 0.01), [0, height + 0.13, 0.215]),
        repeat(7, (i) =>
          move(
            cylinder(0.024, 0.03, 16, 0.006),
            [-width / 2 + 0.2 + i * 0.105, height + 0.13, 0.24],
            [QUARTER, 0, 0]
          )
        )
      ),
      look: GOLD,
    },
    {
      shape: move(sphere(0.02, 12, 8), [width / 2 - 0.17, height + 0.13, 0.24]),
      look: { ...RUBBER, glow: [2.4, 0.35, 0.16] },
    },
  ];
}

function microphone(): Part[] {
  // de pé: cabeça para cima, corpo afinando para baixo
  return [
    { shape: move(sphere(0.29, 44, 24), [0, 0.2, 0]), look: MESH },
    {
      shape: join(move(ring(0.285, 0.03, 48), [0, 0.17, 0]), move(ring(0.2, 0.016, 40), [0, -0.1, 0])),
      look: GOLD,
    },
    {
      shape: lathe(
        [
          [0.24, 0.05],
          [0.225, -0.04],
          [0.19, -0.12],
          [0.165, -0.4],
          [0.135, -1.05],
          [0.13, -1.22],
          [0.1, -1.26],
          [0, -1.26],
        ],
        44
      ),
      look: { ...LACQUER, rough: 0.34 },
    },
  ];
}

const GUITAR_BODY: [number, number][] = curve(
  [
    [0, -1.02], [0.44, -0.95], [0.72, -0.68], [0.75, -0.32], [0.57, 0.02],
    [0.51, 0.26], [0.62, 0.5], [0.59, 0.72], [0.42, 0.68], [0.27, 0.5],
    [0.16, 0.62], [-0.12, 0.74], [-0.42, 0.74], [-0.6, 0.5], [-0.54, 0.22],
    [-0.57, 0], [-0.75, -0.32], [-0.72, -0.68], [-0.44, -0.95],
  ],
  7,
  true
);

function guitar(): Part[] {
  const wider = GUITAR_BODY.map(([x, y]): [number, number] => [x * 1.014, y * 1.012 - 0.002]);
  const turned = (radius: number, height: number, x: number, y: number, z: number) =>
    move(cylinder(radius, height, 24, radius * 0.25), [x, y, z], [QUARTER, 0, 0]);
  const head: [number, number][] = [
    [-0.1, 2.24], [-0.15, 2.36], [-0.17, 2.72], [-0.07, 2.79], [0, 2.75],
    [0.07, 2.79], [0.17, 2.72], [0.15, 2.36], [0.1, 2.24],
  ];

  return [
    { shape: move(plate(GUITAR_BODY, 0.17, 0.05), [0, 0, -0.06]), look: WOOD },
    { shape: move(plate(wider, 0.035, 0.012), [0, 0, 0.035]), look: IVORY },
    { shape: move(plate(GUITAR_BODY, 0.1, 0.045), [0, 0, 0.05]), look: SUNBURST },
    { shape: move(box(0.19, 1.8, 0.11, 0.045), [0, 1.4, 0.06]), look: WOOD },
    { shape: move(box(0.2, 1.92, 0.03, 0.01), [0, 1.3, 0.13]), look: EBONY },
    { shape: move(plate(head, 0.07, 0.015), [0, 0, 0.07]), look: LACQUER },
    {
      shape: join(
        repeat(20, (i) =>
          move(box(0.2, 0.009, 0.012, 0.004), [0, 2.22 - 1.62 * (1 - 0.94 ** (i + 1)) * 1.35, 0.148])
        ),
        ...[0.4, -0.12].map((y) => move(box(0.4, 0.17, 0.05, 0.02), [0, y, 0.135])),
        ...[-1, 1].flatMap((side) =>
          [2.42, 2.54, 2.66].map((y) =>
            join(
              move(cylinder(0.02, 0.05, 14), [side * 0.1, y, 0.12], [QUARTER, 0, 0]),
              move(box(0.07, 0.055, 0.035, 0.016), [side * 0.225, y, 0.06])
            )
          )
        )
      ),
      look: CHROME,
    },
    {
      shape: join(
        ...[0.4, -0.12].map((y) => move(box(0.5, 0.26, 0.035, 0.012), [0, y, 0.105])),
        ...[2.05, 1.86, 1.68, 1.52, 1.24, 1.0].map((y) =>
          move(box(0.11, 0.055, 0.006, 0.002), [0, y, 0.146])
        )
      ),
      look: IVORY,
    },
    {
      shape: join(
        move(box(0.46, 0.06, 0.07, 0.02), [0, -0.4, 0.135]),
        move(box(0.5, 0.075, 0.07, 0.03), [0, -0.58, 0.135]),
        turned(0.065, 0.075, 0.52, -0.34, 0.13),
        turned(0.065, 0.075, 0.55, -0.6, 0.13),
        turned(0.065, 0.075, 0.31, -0.52, 0.13),
        turned(0.065, 0.075, 0.33, -0.78, 0.13)
      ),
      look: GOLD,
    },
    {
      shape: repeat(6, (i) =>
        move(box(0.0055, 2.98, 0.0055, 0.002), [-0.07 + i * 0.028, 0.9, 0.178])
      ),
      look: CHROME,
    },
  ];
}

function jack(): Part[] {
  return [
    {
      shape: lathe(
        [
          [0, 1.05], [0.045, 1.02], [0.085, 0.94], [0.095, 0.88], [0.06, 0.8],
          [0.06, 0.77], [0.105, 0.72], [0.105, 0.66],
        ],
        40
      ),
      look: GOLD,
    },
    { shape: move(cylinder(0.1, 0.03, 40), [0, 0.645, 0]), look: RUBBER },
    { shape: lathe([[0.105, 0.63], [0.105, 0.02], [0.2, 0.02], [0.2, -0.05]], 40), look: GOLD },
    {
      shape: lathe(
        [
          [0.2, -0.04], [0.225, -0.07], [0.225, -0.2], [0.21, -0.22], [0.21, -0.25],
          [0.225, -0.27], [0.225, -0.78], [0.2, -0.86], [0.12, -0.95], [0.09, -0.98],
        ],
        48
      ),
      look: LACQUER,
    },
    {
      shape: join(move(ring(0.214, 0.014, 48), [0, -0.235, 0]), move(ring(0.105, 0.018, 32), [0, -0.96, 0])),
      look: GOLD,
    },
  ];
}

function stretch(shape: Geometry, [x, y, z]: Vec3): Geometry {
  return shape.map((value, i) => {
    const slot = i % 8;
    if (slot > 5) return value;
    const factor = [x, y, z][slot % 3];
    // a normal estica ao contrário; o shader normaliza depois
    return slot < 3 ? value * factor : value / factor;
  });
}

// quem está na grade: cabeça, ombros e, às vezes, braço para cima
function crowd(): Part[] {
  const chance = (seed: number) => Math.abs((Math.sin(seed * 127.1) * 43758.5) % 1);
  const people: Part[] = [];

  for (let row = 0; row < 2; row += 1) {
    for (let i = 0; i < 17; i += 1) {
      const id = row * 40 + i + 1;
      const x = (i - 8) * 0.72 + row * 0.34 + (chance(id) - 0.5) * 0.24;
      const z = 5 + row * 1 + (chance(id + 9) - 0.5) * 0.3;
      const y = 0.78 + row * 0.16 + chance(id + 4) * 0.2;
      const group = 1 + (id % 3);
      const body = join(
        stretch(move(sphere(0.125, 18, 12), [0, 0.15, 0]), [0.92, 1.12, 1]),
        stretch(
          lathe([[0.06, 0.08], [0.085, 0.025], [0.16, -0.015], [0.21, -0.07], [0.225, -0.16], [0.2, -0.45], [0.19, -0.9]], 20),
          [1.45, 1, 0.8]
        )
      );
      if (chance(id + 33) > 0.6) {
        // cabelo comprido
        body.push(...stretch(move(sphere(0.15, 14, 10), [0, 0.1, 0.03]), [1, 1.25, 0.8]));
      }
      const arms: Geometry[] = [];
      const raised = chance(id + 21);
      const turn: Vec3 = [0, chance(id + 2) - 0.5, 0];
      const films = raised > 0.42 && raised < 0.56;

      if (raised > 0.42) {
        for (const side of raised > 0.72 ? [-1, 1] : [1]) {
          const reach = 0.46 + chance(id + side) * 0.14;
          const lean = 0.3 + chance(id + side * 5) * 0.1;
          const hand: Vec3 = [side * lean, reach, -0.1];
          arms.push(
            // ombro ao cotovelo, cotovelo ao punho
            tube([[side * 0.25, -0.13, 0], [side * 0.4, 0.02, -0.03], [side * 0.43, 0.09, -0.05]], 0.05, 10),
            tube([[side * 0.43, 0.06, -0.05], [side * (lean + 0.05), reach * 0.62, -0.08], hand], 0.036, 10),
            stretch(move(sphere(0.047, 12, 8), [side * lean, (reach + 0.05) / 1.25, -0.1]), [1, 1.25, 1]),
            // indicador e mindinho para cima
            ...(!films && chance(id + 50) > 0.45
              ? [-0.032, 0.032].map((x) =>
                  tube([[side * lean + x, reach + 0.07, -0.1], [side * lean + x * 1.35, reach + 0.17, -0.1]], 0.012, 6)
                )
              : [])
          );
        }
      }

      people.push({ shape: move(join(body, ...arms), [x, y, z], turn), look: CROWD, group });

      if (films) {
        // filmando: a tela fica virada para quem segura
        const phone = move(box(0.21, 0.12, 0.016, 0.006), [0.36, 0.68, -0.08], [-0.12, 0, 0.05]);
        people.push({ shape: move(phone, [x, y, z], turn), look: PHONE, group });
      }
    }
  }

  return people;
}

// arco de lâmpadas atrás da bateria
function arch(): Part[] {
  const upright = (radius: number, thickness: number) =>
    move(ring(radius, thickness, 96), [0, 1.1, -2.9], [QUARTER, 0, 0]);

  return [
    { shape: join(upright(2.82, 0.03), upright(2.46, 0.03)), look: GOLD },
    {
      shape: repeat(46, (i) => {
        const angle = (i / 46) * Math.PI * 2;
        return move(sphere(0.055, 12, 8), [Math.sin(angle) * 2.64, 1.1 + Math.cos(angle) * 2.64, -2.86]);
      }),
      look: BULB,
    },
  ];
}

function stage(): Part[] {
  const kit: Part[] = [
    ...set(drum(0.47, 0.46, WINE, true), [0, 0.92, -1.05], [QUARTER, 0, 0]),
    ...[-0.29, 0.29].flatMap((x) =>
      set(drum(0.22, 0.27, WINE), [x, 1.58, -1.15], [0.42, 0, x * -0.4])
    ),
    ...set(drum(0.32, 0.5, WINE), [0.92, 0.88, -1.25]),
    ...set(drum(0.26, 0.17, CHROME), [-0.82, 1.08, -1.05], [0.1, 0, 0]),
    // cada prato balança por conta própria (ver a pose do palco)
    { shape: cymbal(0.46), look: BRASS, group: 4 },
    { shape: cymbal(0.52), look: BRASS, group: 5 },
    { shape: cymbal(0.28), look: BRASS, group: 6 },
    { shape: move(cymbal(0.28), [-1.26, 1.3, -0.95], [Math.PI, 0, 0]), look: BRASS },
    {
      shape: join(
        pole(-1.28, -1.45, 0.45, 2.05),
        pole(1.25, -1.55, 0.45, 2.2),
        pole(-1.26, -0.95, 0.45, 1.5),
        pole(-0.82, -1.05, 0.45, 1),
        ...[-1, 1].map((side) =>
          tube([[side * 0.4, 0.9, -1.1], [side * 0.62, 0.46, -0.75]], 0.018)
        ),
        pole(0, -1.15, 1.35, 1.6, 0.03)
      ),
      look: CHROME,
    },
  ];

  const stands = [-1.75, 1.75].flatMap((x): Part[] => [
    {
      shape: join(
        move(cylinder(0.24, 0.045, 40, 0.02), [x, 0.03, 1]),
        pole(x, 1, 0.05, 1.32),
        pole(x, 1, 1.32, 1.6, 0.014)
      ),
      look: { ...CHROME, color: [0.4, 0.38, 0.37] },
    },
    ...set(microphone(), [x, 1.72, 0.96], [-0.95, 0, 0], 0.28),
    ...set(
      [
        { shape: box(0.88, 0.4, 0.46, 0.04), look: { ...RUBBER, rough: 0.5, coat: 0.3 } },
        { shape: move(box(0.76, 0.29, 0.02), [0, 0, 0.235]), look: CLOTH },
      ],
      [x, 0.24, 2.05],
      [-0.55, 0, 0]
    ),
  ]);

  return [
    { shape: move(cylinder(2, 0.42, 72, 0.03), [0, 0.22, -1.4]), look: LACQUER },
    {
      shape: move(ring(1.99, 0.014, 72), [0, 0.4, -1.4]),
      look: { ...GOLD, glow: [0.5, 0.26, 0.1] },
    },
    ...kit,
    ...arch(),
    ...crowd(),
    ...set(amplifier(1.2, 1.25), [-3.3, 0.01, -1], [0, 0.22, 0]),
    ...set(amplifier(1.1, 1.6), [3.3, 0.01, -1], [0, -0.22, 0]),
    ...set(guitar(), [-2.25, 0.72, -0.35], [-0.17, 0.35, 0.03], 0.62),
    ...stands,
    {
      shape: join(
        ...[4.75, 5.05].flatMap((y) =>
          [-1.05, -0.75].map((z) => move(cylinder(0.026, 11, 12), [0, y, z], [0, 0, QUARTER]))
        ),
        repeat(36, (i) =>
          tube([[-5.4 + i * 0.3, i % 2 ? 4.75 : 5.05, -0.75], [-5.1 + i * 0.3, i % 2 ? 5.05 : 4.75, -0.75]], 0.012, 6)
        )
      ),
      look: { ...CHROME, color: [0.3, 0.28, 0.28], rough: 0.35 },
    },
  ];
}

function turntable(): Part[] {
  return [
    { shape: move(box(4.1, 0.36, 3.1, 0.09), [0, 0.36, 0]), look: { ...LACQUER, rough: 0.25 } },
    { shape: move(box(4.14, 0.03, 3.14, 0.014), [0, 0.3, 0]), look: GOLD },
    {
      shape: repeat(4, (i) =>
        move(cylinder(0.2, 0.18, 32, 0.04), [i % 2 ? 1.65 : -1.65, 0.1, i < 2 ? 1.15 : -1.15])
      ),
      look: GOLD,
    },
    { shape: move(cylinder(1.42, 0.09, 80, 0.02), [-0.35, 0.6, 0]), look: CHROME },
    { shape: move(lathe([[0, 0.02], [1.36, 0.02], [1.385, 0.012], [1.385, 0]], 96), [0, 0, 0]), look: VINYL, group: 1 },
    { shape: cylinder(0.028, 0.16, 20, 0.01), look: CHROME, group: 1 },
    {
      shape: join(
        move(cylinder(0.27, 0.08, 48, 0.02), [1.55, 0.58, -0.95]),
        move(cylinder(0.12, 0.26, 40, 0.02), [1.55, 0.72, -0.95]),
        move(cylinder(0.13, 0.2, 40, 0.03), [1.62, 0.86, -1.3], [QUARTER, 0.18, 0]),
        move(cylinder(0.12, 0.05, 40, 0.015), [1.5, 0.57, 1.05])
      ),
      look: GOLD,
    },
    {
      shape: tube(
        curve<Vec3>([[1.62, 0.86, -1.3], [1.52, 0.86, -0.8], [1.45, 0.85, 0], [1.2, 0.82, 0.6], [0.78, 0.73, 0.98]], 10),
        0.028
      ),
      look: CHROME,
    },
    { shape: move(box(0.13, 0.07, 0.3, 0.02), [0.72, 0.71, 1.02], [0, -0.85, 0]), look: LACQUER },
  ];
}

function mirrorBall(): Part[] {
  const radius = 1.18;
  const rows = 26;
  const tiles = repeat(rows, (row) => {
    const from = (row / rows - 0.5) * Math.PI;
    const middle = from + Math.PI / rows / 2;
    const count = Math.max(5, Math.round(Math.cos(middle) * 54));

    return repeat(count, (i) => {
      const angle = (i / count) * Math.PI * 2;
      // cada espelhinho colado um tiquinho torto, como no de verdade
      const wobble = (seed: number) =>
        (((Math.sin((row * 57 + i) * seed) * 9999) % 1) * 0.05);
      const width = ((Math.cos(middle) * radius * Math.PI * 2) / count) * 0.94;
      return move(
        tile(width, ((radius * Math.PI) / rows) * 0.93),
        [
          Math.sin(angle) * Math.cos(middle) * radius,
          Math.sin(middle) * radius,
          Math.cos(angle) * Math.cos(middle) * radius,
        ],
        [-middle + wobble(12.9), angle + wobble(78.2), 0]
      );
    });
  });

  return [
    { shape: tiles, look: { color: [0.95, 0.9, 0.86], rough: 0.12, metal: 1, kind: 10 }, group: 1 },
    { shape: sphere(radius - 0.02, 40, 24), look: RUBBER, group: 1 },
    { shape: move(cylinder(0.2, 0.14, 32, 0.03), [0, radius + 0.05, 0]), look: GOLD, group: 1 },
    { shape: move(cylinder(0.018, 4, 10), [0, radius + 2, 0]), look: CHROME, group: 1 },
  ];
}

// mesa de camarim: espelho com lâmpadas, fone e microfone largado
function dressingRoom(): Part[] {
  const [w, h] = [2.9, 2.1];
  const middle = 1.98;
  const bulbs: Vec3[] = [
    ...Array.from({ length: 7 }, (_, i): Vec3 => [(i / 6 - 0.5) * w, middle + h / 2, -0.62]),
    ...[-1, 1].flatMap((side) =>
      Array.from({ length: 4 }, (_, i): Vec3 => [(side * w) / 2, middle + h / 2 - (i + 1) * 0.46, -0.62])
    ),
  ];
  const band = curve<Vec3>(
    [[-0.43, 0, 0], [-0.45, 0.3, 0], [-0.3, 0.62, 0], [0, 0.74, 0], [0.3, 0.62, 0], [0.45, 0.3, 0], [0.43, 0, 0]],
    8
  );
  const cup = (radius: number, depth: number, x: number) =>
    [-1, 1].map((side) => move(cylinder(radius, depth, 36, 0.03), [side * x, -0.05, 0], [0, 0, QUARTER]));

  const headphones: Part[] = [
    { shape: join(tube(band, 0.055, 16), ...cup(0.25, 0.12, 0.47)), look: LACQUER },
    { shape: join(...cup(0.23, 0.13, 0.36)), look: FELT },
    { shape: join(...cup(0.15, 0.02, 0.54), ...cup(0.256, 0.02, 0.43)), look: GOLD },
  ];

  return [
    { shape: move(box(4.6, 0.16, 1.9, 0.05), [0, 0.72, 0]), look: LACQUER },
    { shape: move(box(4.62, 0.025, 1.92, 0.01), [0, 0.67, 0]), look: GOLD },
    {
      shape: repeat(4, (i) =>
        move(cylinder(0.05, 0.66, 20, 0.01), [i % 2 ? 2.05 : -2.05, 0.33, i < 2 ? 0.72 : -0.72])
      ),
      look: GOLD,
    },
    { shape: move(box(w + 0.42, h + 0.4, 0.16, 0.07), [0, middle, -0.78]), look: WINE },
    { shape: move(box(w - 0.3, h - 0.3, 0.06, 0.02), [0, middle - 0.02, -0.7]), look: GOLD },
    {
      shape: move(box(w - 0.38, h - 0.38, 0.06, 0.02), [0, middle - 0.02, -0.68]),
      look: { color: [0.62, 0.55, 0.53], rough: 0.05, metal: 1 },
    },
    { shape: join(...bulbs.map((at) => move(sphere(0.085, 20, 12), at))), look: { ...BULB, glow: [2.5, 1.5, 0.75], kind: 0 } },
    {
      shape: join(...bulbs.map(([x, y]) => move(cylinder(0.06, 0.06, 20, 0.01), [x, y, -0.69], [QUARTER, 0, 0]))),
      look: GOLD,
    },
    // em pé, apoiado nas conchas
    ...set(headphones, [-0.62, 1.08, 0.15], [-0.2, 0.55, 0], 0.92),
    ...set(microphone(), [0.55, 0.935, 0.42], [QUARTER, 0, -1.15], 0.48),
    { shape: move(cylinder(0.19, 0.3, 36, 0.02), [1.55, 0.95, -0.1]), look: { ...CHROME, color: [0.5, 0.42, 0.38] } },
    // baquetas no copo
    {
      shape: join(
        ...([[0.12, 0.1], [-0.16, 0.05], [0.02, -0.2]] as const).map(([lean, back]) =>
          tube([[1.55, 0.84, -0.1], [1.55 + lean * 1.3, 1.85, -0.1 + back]], 0.026, 12)
        ),
        ...([[0.12, 0.1], [-0.16, 0.05], [0.02, -0.2]] as const).map(([lean, back]) =>
          stretch(move(sphere(0.045, 14, 10), [1.55 + lean * 1.3, 1.87 / 1.4, -0.1 + back]), [1, 1.4, 1])
        )
      ),
      look: { ...WOOD, color: [0.55, 0.3, 0.14] },
    },
  ];
}

const WHITE_KEYS = 36;
const BLACK_AFTER = [0, 1, 3, 4, 5];

function piano(): Part[] {
  const whites = Array.from({ length: WHITE_KEYS }, (_, i): Part => ({
    shape: move(box(0.285, 0.2, 1.9, 0.022), [0, 0, 0.95]),
    look: IVORY,
    group: i + 1,
  }));
  const blacks = Array.from({ length: WHITE_KEYS }, (_, i) => i)
    .filter((i) => BLACK_AFTER.includes(i % 7) && i < WHITE_KEYS - 1)
    .map((i): Part => ({
      shape: move(box(0.15, 0.2, 1.2, 0.035), [0.147, 0.17, 0.6]),
      look: { ...LACQUER, rough: 0.2 },
      group: WHITE_KEYS + i + 1,
    }));

  return [
    ...whites,
    ...blacks,
    { shape: move(box(12, 0.3, 0.42, 0.08), [0, 0.42, 1.66]), look: LACQUER },
    { shape: move(box(12, 1.7, 0.2, 0.08), [0, 1.62, -0.72], [-0.2, 0, 0]), look: LACQUER },
    { shape: move(box(12, 0.06, 0.12, 0.025), [0, 0.86, -0.54]), look: FELT },
    { shape: move(box(12, 0.018, 0.02, 0.006), [0, 0.98, -0.63]), look: GOLD },
  ];
}

// melodia inventada, em índices de tecla
const MELODY = [7, 9, 11, 14, 13, 11, 9, 11, 7, 6, 4, 6, 9, 8, 7, 4];
const CHORDS = [
  [0, 4],
  [2, 6],
  [1, 5],
  [3, 7],
];

function pressed(key: number, time: number) {
  const beat = time * 1.7;
  let depth = 0;

  for (let back = 0; back < 3; back += 1) {
    const step = Math.floor(beat) - back;
    const since = beat - step;
    if (MELODY[((step % 16) + 16) % 16] + 13 === key) {
      depth = Math.max(depth, Math.min(1, since * 6) * Math.max(0, 1 - Math.max(0, since - 0.8) * 2.6));
    }
  }

  const bar = Math.floor(beat / 4);
  const since = beat - bar * 4;
  if (CHORDS[((bar % 4) + 4) % 4].some((k) => k + 7 === key)) {
    depth = Math.max(depth, Math.min(1, since * 5) * Math.min(1, Math.max(0, 3.7 - since) * 4));
  }

  return depth;
}

export const SCENES: Record<SceneName, SceneModel> = {
  camarim: {
    parts: dressingRoom,
    pose: () => [place()],
    tall: 4,
    eye: [1.3, 2.3, 7],
    target: [0, 1.6, 0],
    key: [3.5, 6, 5],
    keyPower: 1.1,
    studio: 1,
  },
  palco: {
    parts: stage,
    pose: (time) => [
      place(),
      ...[0, 1, 2].map((i) =>
        place([Math.sin(time * 0.9 + i * 2) * 0.05, Math.abs(Math.sin(time * 1.5 + i * 1.1)) * 0.07, 0])
      ),
      place([-1.28, 2.06, -1.45], [0.34 + Math.sin(time * 2.6) * 0.07, 0, -0.2 + Math.sin(time * 2.1) * 0.05]),
      place([1.25, 2.2, -1.55], [0.34 + Math.sin(time * 2.3 + 2) * 0.08, 0, 0.2 + Math.sin(time * 1.9 + 1) * 0.05]),
      // chimbal abre e fecha no tempo
      place([-1.26, 1.34 + Math.max(0, Math.sin(time * 4.2)) * 0.035, -0.95]),
    ],
    tall: 5.4,
    eye: [0, 2.35, 9.2],
    target: [0, 1.95, 0],
    key: [-3.5, 8, 8],
    keyPower: 0.6,
    studio: 0.62,
    spots: true,
    curtain: true,
  },
  vinil: {
    parts: turntable,
    pose: (time) => [place(), place([-0.35, 0.645, 0], [0, -time * 3.49, 0])],
    eye: [1.7, 3.5, 6.2],
    target: [0, 0.55, 0],
    key: [4.5, 6.5, 2.5],
    keyPower: 1.3,
    studio: 1,
  },
  globo: {
    parts: mirrorBall,
    pose: (time) => [place(), place([0, 2.35, 0], [0, time * 0.28, 0])],
    eye: [0, 1.9, 7.6],
    target: [0, 1.75, 0],
    key: [3.5, 6, 6],
    keyPower: 1.2,
    studio: 1.15,
    flecks: 1,
    rays: [0, 2.35, 0],
  },
  piano: {
    parts: piano,
    pose: (time) => {
      const x = (i: number) => (i - (WHITE_KEYS - 1) / 2) * 0.294;
      const key = (i: number, depth: number) =>
        place([x(i), 0.62, -0.5], [depth * 0.055, 0, 0]);
      return [
        place(),
        ...Array.from({ length: WHITE_KEYS }, (_, i) => key(i, pressed(i, time))),
        ...Array.from({ length: WHITE_KEYS }, (_, i) => key(i, 0)),
      ];
    },
    eye: [2.9, 2.7, 4.3],
    target: [0.1, 0.8, 0.3],
    key: [4, 7, 3.5],
    keyPower: 1.15,
    studio: 1,
  },
  guitarra: {
    parts: () => guitar().map((part) => ({ ...part, group: 1 })),
    pose: (time) => [
      place(),
      place([-0.35, 1.62 + Math.sin(time * 0.6) * 0.05, 0], [0.04, Math.sin(time * 0.42) * 0.62 - 0.15, -0.82], 1.08),
    ],
    eye: [0, 2.1, 6.4],
    target: [0.35, 1.85, 0],
    key: [3.5, 6, 5.5],
    keyPower: 1.45,
    studio: 1.15,
  },
  microfones: {
    parts: () =>
      [0, 1, 2].flatMap((i) => [
        ...microphone().map((part) => ({ ...part, group: i + 1 })),
      ]),
    pose: (time) => [
      place(),
      ...([
        [-1.25, 1.95, -0.6, 0.32],
        [0, 2.2, 0.5, 0.02],
        [1.25, 1.95, -0.6, -0.3],
      ] as const).map(([x, y, z, lean], i) =>
        place(
          [x, y + Math.sin(time * 0.7 + i * 1.4) * 0.06, z],
          [0.24, time * 0.22 + i * 2, lean],
          1.3
        )
      ),
    ],
    eye: [0, 1.9, 6.6],
    target: [0, 1.65, 0],
    key: [3.5, 6, 5],
    keyPower: 1.3,
    studio: 1.15,
  },
  cabos: {
    parts: () => [
      ...set(jack(), [0, 0, 0], [0, 0, 0], 1.15).map((part) => ({ ...part, group: 1 })),
      ...set(jack(), [0, 0, 0], [0, 0, 0], 1.15).map((part) => ({ ...part, group: 2 })),
      {
        shape: tube(
          curve<Vec3>([[0, -1.1, 0], [0, -1.7, 0.05], [0.12, -2.3, 0.1], [0.3, -3, 0.1], [0.4, -4.4, 0]], 14),
          0.09,
          20
        ),
        look: { ...FELT, rough: 0.6 },
        group: 1,
      },
      {
        shape: tube(
          curve<Vec3>([[0, -1.1, 0], [0, -1.7, 0.05], [-0.12, -2.3, 0.1], [-0.3, -3, 0.1], [-0.4, -4.4, 0]], 14),
          0.09,
          20
        ),
        look: { ...FELT, rough: 0.6 },
        group: 2,
      },
    ],
    pose: (time) => [
      place(),
      place([0.62, 1.95 + Math.sin(time * 0.6) * 0.06, 0.25], [0.18, Math.sin(time * 0.35) * 0.35, -0.42], 1.12),
      place([-0.62, 1.75 + Math.cos(time * 0.55) * 0.06, -0.25], [0.12, Math.cos(time * 0.3) * 0.35, 0.36], 1.12),
    ],
    eye: [0, 2, 6.2],
    target: [0, 1.75, 0],
    key: [3.5, 6, 5],
    keyPower: 1.3,
    studio: 1.15,
  },
};
