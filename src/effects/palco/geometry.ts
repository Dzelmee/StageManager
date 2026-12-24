// Cada vértice: posição (3), normal (3), uv (2).
export type Geometry = number[];
export type Vec3 = [number, number, number];
export type Matrix = Float32Array;

const STRIDE = 8;

export function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function dot(a: Vec3, b: Vec3) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function unit(a: Vec3): Vec3 {
  const size = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / size, a[1] / size, a[2] / size];
}

export function multiply(a: Matrix, b: Matrix): Matrix {
  const out = new Float32Array(16);

  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      for (let k = 0; k < 4; k += 1) {
        out[column * 4 + row] += a[k * 4 + row] * b[column * 4 + k];
      }
    }
  }

  return out;
}

/** Posição, giro (y, depois x, depois z) e escala uniforme. */
export function place(
  at: Vec3 = [0, 0, 0],
  turn: Vec3 = [0, 0, 0],
  scale = 1
): Matrix {
  const [sx, sy, sz] = turn.map(Math.sin);
  const [cx, cy, cz] = turn.map(Math.cos);

  return new Float32Array([
    (cy * cz + sy * sx * sz) * scale,
    cx * sz * scale,
    (cy * sx * sz - sy * cz) * scale,
    0,
    (sy * sx * cz - cy * sz) * scale,
    cx * cz * scale,
    (sy * sz + cy * sx * cz) * scale,
    0,
    sy * cx * scale,
    -sx * scale,
    cy * cx * scale,
    0,
    at[0],
    at[1],
    at[2],
    1,
  ]);
}

export function lookAt(eye: Vec3, target: Vec3): Matrix {
  const back = unit(sub(eye, target));
  const right = unit(cross([0, 1, 0], back));
  const up = cross(back, right);

  return new Float32Array([
    right[0], up[0], back[0], 0,
    right[1], up[1], back[1], 0,
    right[2], up[2], back[2], 0,
    -dot(right, eye), -dot(up, eye), -dot(back, eye), 1,
  ]);
}

/** `shift` desloca a imagem sem entortar a perspectiva, como lente descentrada. */
export function perspective(
  halfAngle: number,
  aspect: number,
  shift: [number, number] = [0, 0]
): Matrix {
  const focal = 1 / Math.tan(halfAngle);
  const near = 0.6;
  const far = 40;

  return new Float32Array([
    focal / aspect, 0, 0, 0,
    0, focal, 0, 0,
    -shift[0], -shift[1], (far + near) / (near - far), -1,
    0, 0, (2 * far * near) / (near - far), 0,
  ]);
}

export function move(
  geometry: Geometry,
  at: Vec3 = [0, 0, 0],
  turn: Vec3 = [0, 0, 0],
  scale = 1
): Geometry {
  const m = place(at, turn, scale);
  const out = geometry.slice();

  for (let i = 0; i < out.length; i += STRIDE) {
    const [x, y, z, a, b, c] = geometry.slice(i, i + 6);

    for (let k = 0; k < 3; k += 1) {
      out[i + k] = m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k];
      out[i + 3 + k] = (m[k] * a + m[4 + k] * b + m[8 + k] * c) / scale;
    }
  }

  return out;
}

export function join(...parts: Geometry[]): Geometry {
  const out: Geometry = [];
  for (const part of parts) {
    for (const value of part) out.push(value);
  }
  return out;
}

export function repeat(count: number, build: (index: number) => Geometry) {
  return join(...Array.from({ length: count }, (_, index) => build(index)));
}

type Vertex = [...Vec3, ...Vec3, number, number];

function quad(out: Geometry, a: Vertex, b: Vertex, c: Vertex, d: Vertex) {
  out.push(...a, ...b, ...c, ...a, ...c, ...d);
}

/** Caixa com quina arredondada: é a quina que pega o brilho da luz. */
export function box(w: number, h: number, d: number, bevel = 0.02): Geometry {
  const half = [w / 2, h / 2, d / 2];
  // em peça miúda (corda, traste) a quina não aparece: seis faces bastam
  const tiny = Math.min(w, h, d) < 0.04;
  const b = tiny ? 0.0001 : Math.min(bevel, ...half);
  const out: Geometry = [];

  const steps = (size: number) =>
    tiny
      ? [-size + b, size - b]
      : [-size, -size + b * 0.4, -size + b, size - b, size - b * 0.4, size];

  for (let axis = 0; axis < 3; axis += 1) {
    const ua = (axis + 1) % 3;
    const va = (axis + 2) % 3;
    const us = steps(half[ua]);
    const vs = steps(half[va]);

    for (const side of [-1, 1]) {
      const vertex = (u: number, v: number): Vertex => {
        const point: Vec3 = [0, 0, 0];
        point[axis] = side * half[axis];
        point[ua] = u;
        point[va] = v;
        const inner = point.map((value, i) =>
          Math.max(-half[i] + b, Math.min(half[i] - b, value))
        ) as Vec3;
        const normal = unit(sub(point, inner));

        return [
          inner[0] + normal[0] * b,
          inner[1] + normal[1] * b,
          inner[2] + normal[2] * b,
          ...normal,
          u / half[ua] / 2 + 0.5,
          v / half[va] / 2 + 0.5,
        ];
      };

      for (let i = 0; i < us.length - 1; i += 1) {
        for (let j = 0; j < vs.length - 1; j += 1) {
          quad(
            out,
            vertex(us[i], vs[j]),
            vertex(us[i + 1], vs[j]),
            vertex(us[i + 1], vs[j + 1]),
            vertex(us[i], vs[j + 1])
          );
        }
      }
    }
  }

  return out;
}

/** Só a face da frente: o globo tem quase mil destes. */
export function tile(w: number, h: number): Geometry {
  const corner = (x: number, y: number): Vertex => [
    (x * w) / 2, (y * h) / 2, 0, 0, 0, 1, x / 2 + 0.5, y / 2 + 0.5,
  ];
  const out: Geometry = [];
  quad(out, corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1));
  return out;
}

/** Torno: gira o perfil [raio, altura] em volta do eixo y. */
export function lathe(profile: [number, number][], sides = 40): Geometry {
  const out: Geometry = [];
  const slopes = profile.slice(1).map(([r, y], i) => {
    const [r0, y0] = profile[i];
    const size = Math.hypot(r - r0, y - y0) || 1;
    return [(y - y0) / size, (r0 - r) / size];
  });

  // suaviza curva, mas deixa quina viva onde o perfil dobra de verdade
  const normalAt = (segment: number, neighbor: number) => {
    const a = slopes[segment];
    const b = slopes[neighbor];
    if (!b || a[0] * b[0] + a[1] * b[1] < 0.7) return a;
    const size = Math.hypot(a[0] + b[0], a[1] + b[1]);
    return [(a[0] + b[0]) / size, (a[1] + b[1]) / size];
  };

  for (let i = 0; i < slopes.length; i += 1) {
    const from = normalAt(i, i - 1);
    const to = normalAt(i, i + 1);

    for (let s = 0; s < sides; s += 1) {
      const vertex = (step: number, end: 0 | 1): Vertex => {
        const angle = (step / sides) * Math.PI * 2;
        const [r, y] = profile[i + end];
        const n = end ? to : from;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        return [
          r * cos,
          y,
          r * sin,
          n[0] * cos,
          n[1],
          n[0] * sin,
          step / sides,
          (i + end) / slopes.length,
        ];
      };

      quad(out, vertex(s, 0), vertex(s + 1, 0), vertex(s + 1, 1), vertex(s, 1));
    }
  }

  return out;
}

export function cylinder(radius: number, height: number, sides = 24, bevel = 0) {
  const h = height / 2;
  const b = Math.min(bevel, radius, h);

  return lathe(
    b
      ? [
          [0, -h],
          [radius - b, -h],
          [radius - b * 0.3, -h + b * 0.3],
          [radius, -h + b],
          [radius, h - b],
          [radius - b * 0.3, h - b * 0.3],
          [radius - b, h],
          [0, h],
        ]
      : [
          [0, -h],
          [radius, -h],
          [radius, h],
          [0, h],
        ],
    sides
  );
}

export function ring(radius: number, thickness: number, sides = 40) {
  return lathe(
    Array.from({ length: 11 }, (_, i): [number, number] => {
      const angle = (i / 10) * Math.PI * 2;
      return [
        radius + Math.cos(angle) * thickness,
        Math.sin(angle) * thickness,
      ];
    }),
    sides
  );
}

export function sphere(radius: number, sides = 32, rows = 16) {
  return lathe(
    Array.from({ length: rows + 1 }, (_, i): [number, number] => {
      const angle = (i / rows - 0.5) * Math.PI;
      return [Math.cos(angle) * radius, Math.sin(angle) * radius];
    }),
    sides
  );
}

/** Curva suave passando pelos pontos. */
export function curve<T extends number[]>(
  points: T[],
  detail: number,
  closed = false
): T[] {
  const count = points.length;
  const at = (i: number) =>
    closed
      ? points[(i + count) % count]
      : points[Math.max(0, Math.min(count - 1, i))];
  const out: T[] = [];

  for (let i = 0; i < (closed ? count : count - 1); i += 1) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];

    for (let s = 0; s < detail; s += 1) {
      const t = s / detail;
      out.push(
        b.map(
          (value, k) =>
            0.5 *
            (2 * value +
              (c[k] - a[k]) * t +
              (2 * a[k] - 5 * value + 4 * c[k] - d[k]) * t * t +
              (3 * value - a[k] - 3 * c[k] + d[k]) * t * t * t)
        ) as T
      );
    }
  }

  if (!closed) out.push(at(count - 1));
  return out;
}

export function tube(path: Vec3[], radius: number, sides = 12): Geometry {
  const out: Geometry = [];
  let side: Vec3 = [1, 0, 0];

  const rings = path.map((point, i) => {
    const forward = unit(
      sub(path[Math.min(i + 1, path.length - 1)], path[Math.max(i - 1, 0)])
    );
    const reference: Vec3 = Math.abs(dot(side, forward)) > 0.95 ? [0, 0, 1] : side;
    const up = unit(cross(forward, reference));
    side = cross(up, forward);

    return Array.from({ length: sides + 1 }, (_, s): Vertex => {
      const angle = (s / sides) * Math.PI * 2;
      const normal = [0, 1, 2].map(
        (k) => side[k] * Math.cos(angle) + up[k] * Math.sin(angle)
      ) as Vec3;
      return [
        point[0] + normal[0] * radius,
        point[1] + normal[1] * radius,
        point[2] + normal[2] * radius,
        ...normal,
        s / sides,
        i / path.length,
      ];
    });
  });

  for (let i = 1; i < rings.length; i += 1) {
    for (let s = 0; s < sides; s += 1) {
      quad(out, rings[i - 1][s], rings[i - 1][s + 1], rings[i][s + 1], rings[i][s]);
    }
  }

  return out;
}

/** Chapa recortada com borda boleada. O uv.x diz a distância até a borda. */
export function plate(
  outline: [number, number][],
  depth: number,
  bevel: number
): Geometry {
  const out: Geometry = [];
  const count = outline.length;
  const center = outline.reduce(
    (sum, p) => [sum[0] + p[0] / count, sum[1] + p[1] / count],
    [0, 0]
  );

  const normals = outline.map((_, i) => {
    const a = outline[(i + count - 1) % count];
    const b = outline[(i + 1) % count];
    const size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / size, (a[0] - b[0]) / size];
  });
  const [first] = outline;
  const facing =
    normals[0][0] * (first[0] - center[0]) +
      normals[0][1] * (first[1] - center[1]) >
    0
      ? 1
      : -1;

  // [quanto entra, profundidade, normal para fora, normal em z]
  const rows: [number, number, number, number][] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 5; i += 1) {
      const angle = ((side < 0 ? 5 - i : i) / 5) * (Math.PI / 2);
      rows.push([
        bevel * (1 - Math.cos(angle)),
        side * (depth / 2 - bevel + Math.sin(angle) * bevel),
        Math.cos(angle),
        side * Math.sin(angle),
      ]);
    }
  }

  const vertex = (i: number, row: number): Vertex => {
    const k = i % count;
    const [inset, z, flat, nz] = rows[row];
    const nx = normals[k][0] * facing;
    const ny = normals[k][1] * facing;
    return [
      outline[k][0] - nx * inset,
      outline[k][1] - ny * inset,
      z,
      nx * flat,
      ny * flat,
      nz,
      0,
      0,
    ];
  };

  for (let i = 0; i < count; i += 1) {
    for (let row = 1; row < rows.length; row += 1) {
      quad(out, vertex(i, row - 1), vertex(i + 1, row - 1), vertex(i + 1, row), vertex(i, row));
    }

    for (const [row, side] of [
      [0, -1],
      [rows.length - 1, 1],
    ]) {
      const middle: Vertex = [center[0], center[1], (side * depth) / 2, 0, 0, side, 1, 0];
      out.push(...middle, ...vertex(i, row), ...vertex(i + 1, row));
    }
  }

  return out;
}
