import {
  lookAt,
  multiply,
  perspective,
  place,
  sub,
  unit,
  type Geometry,
  type Matrix,
  type Vec3,
} from "./geometry";
import {
  FLOOR_LOOK,
  SCENES,
  VELVET_LOOK,
  WALL_LOOK,
  type Material,
  type SceneModel,
  type SceneName,
} from "./models";
import {
  BEAM_FRAGMENT,
  BEAM_VERTEX,
  BLUR_FRAGMENT,
  CONFETTI_FRAGMENT,
  CONFETTI_VERTEX,
  DEPTH_FRAGMENT,
  DEPTH_VERTEX,
  DUST_FRAGMENT,
  DUST_VERTEX,
  FINAL_FRAGMENT,
  LIGHTS,
  SCREEN_VERTEX,
  SURFACE_FRAGMENT,
  SURFACE_VERTEX,
} from "./shaders";

export type View = {
  scene: SceneName;
  /** só no palco: refletores acesos */
  lights?: boolean[];
  /** só no palco: 0 fechada, 1 aberta */
  curtain?: number;
  /** onde o objeto fica na largura, de -1 a 1 */
  shift?: number;
  lift?: number;
  zoom?: number;
  /** tela estreita: peça no alto, texto embaixo */
  top?: boolean;
};

export type Engine = {
  show: (view: View) => void;
  setRunning: (running: boolean) => void;
  refreshColors: () => void;
  destroy: () => void;
};

type Program = {
  use: () => void;
  at: (name: string) => WebGLUniformLocation | null;
};
type Batch = {
  mesh: WebGLVertexArrayObject;
  count: number;
  look: Material;
  group: number;
};
type Target = {
  frame: WebGLFramebuffer;
  image: WebGLTexture;
  width: number;
  height: number;
};

const FRAME_MS = 1000 / 60;
// abaixo de uns 17 quadros por segundo é melhor uma imagem parada
const STILL_MS = 58;
const MIN_SCALE = 0.7;
const SHADOW_SIZE = 1024;
const HALF_ANGLE = 0.36;
const DUST = 90;
const CONFETTI = 130;
// plateia e celulares: desfocados, sem sombra nem reflexo
const NEAR_KINDS = [8, 11];
// raios que saem do globo: [altura, volta]
const BALL_RAYS = Array.from({ length: 9 }, (_, i) => [Math.sin(i * 2.4) * 0.62, i * 0.698]);
// passar disso não melhora o que se vê e pesa no celular
const MAX_PIXELS = window.matchMedia("(pointer: coarse)").matches ? 800_000 : 1_700_000;
// só o espaço vazio em volta do título; texto e botões seguem normais (ver touch-action no CSS)
const GRAB_AREA = ".page-header, .technical-files-header, .auth-screen, .scenery-canvas, .scenery canvas";
const BACK_BEAMS = [-2.9, -1.2, 1.2, 2.9];

const SPOT_COLORS: Vec3[] = [
  [1, 0.5, 0.34],
  [1, 0.76, 0.52],
  [1, 0.84, 0.64],
  [1, 0.76, 0.52],
  [1, 0.5, 0.34],
];
const SPOT_AIMS: Vec3[] = [
  [-3, 0.3, -0.6],
  [-1.7, 0.2, 1],
  [0, 0.7, -1.1],
  [1.7, 0.2, 1],
  [3, 0.3, -0.6],
];

function ease(from: number, to: number, speed: number, step: number) {
  return from + (to - from) * (1 - Math.exp(-speed * step));
}

function curtainShape() {
  const out: Geometry = [];
  const columns = 230;
  const rows = 12;

  for (const side of [-1, 1]) {
    for (let i = 0; i < columns; i += 1) {
      for (let j = 0; j < rows; j += 1) {
        const point = (u: number, v: number) => [
          side, 0, 0, 0, 0, 1, u / columns, v / rows,
        ];
        out.push(
          ...point(i, j), ...point(i + 1, j), ...point(i + 1, j + 1),
          ...point(i, j), ...point(i + 1, j + 1), ...point(i, j + 1)
        );
      }
    }
  }

  return out;
}

function flat(size: number, upright = false): Geometry {
  const corner = (a: number, b: number) =>
    upright
      ? [a * size, (b * size) / 2 + size / 2, -3.2, 0, 0, 1, 0, 0]
      : [a * size, 0, b * size, 0, 1, 0, 0, 0];
  return [
    ...corner(-1, -1), ...corner(1, -1), ...corner(1, 1),
    ...corner(-1, -1), ...corner(1, 1), ...corner(-1, 1),
  ];
}

export function createEngine(host: HTMLElement): Engine | null {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    powerPreference: "high-performance",
  });
  if (!context) return null;
  const gl: WebGL2RenderingContext = context;

  function build(vertex: string, fragment: string): Program {
    const program = gl.createProgram();

    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
      }
    }

    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) ?? "programa");
    }

    const found = new Map<string, WebGLUniformLocation | null>();
    return {
      use: () => gl.useProgram(program),
      at(name) {
        if (!found.has(name)) found.set(name, gl.getUniformLocation(program, name));
        return found.get(name)!;
      },
    };
  }

  let surface: Program;
  let depth: Program;
  let beam: Program;
  let dust: Program;
  let confetti: Program;
  let blur: Program;
  let final: Program;

  try {
    surface = build(SURFACE_VERTEX, SURFACE_FRAGMENT);
    depth = build(DEPTH_VERTEX, DEPTH_FRAGMENT);
    beam = build(BEAM_VERTEX, BEAM_FRAGMENT);
    dust = build(DUST_VERTEX, DUST_FRAGMENT);
    confetti = build(CONFETTI_VERTEX, CONFETTI_FRAGMENT);
    blur = build(SCREEN_VERTEX, BLUR_FRAGMENT);
    final = build(SCREEN_VERTEX, FINAL_FRAGMENT);
  } catch (error) {
    console.warn("Palco 3D indisponível:", error);
    return null;
  }

  // cor em ponto flutuante deixa o brilho passar de 1; sem isso, segue em 8 bits
  const floats = gl.getExtension("EXT_color_buffer_float");
  const FORMAT = floats ? gl.RGBA16F : gl.RGBA8;

  function upload(shape: Geometry, look: Material, group = 0): Batch {
    const mesh = gl.createVertexArray();
    gl.bindVertexArray(mesh);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(shape), gl.STATIC_DRAW);
    [3, 3, 2].forEach((size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, 32, i * 12);
    });
    return { mesh, count: shape.length / 8, look, group };
  }

  const floor = upload(flat(16), FLOOR_LOOK);
  const wall = upload(flat(12, true), WALL_LOOK);
  const nothing = gl.createVertexArray();
  let curtain: Batch | null = null;
  const loaded = new Map<SceneName, Batch[]>();

  // junta tudo que tem o mesmo material: poucas chamadas de desenho por quadro
  function load(name: SceneName) {
    const ready = loaded.get(name);
    if (ready) return ready;

    const buckets = new Map<string, { look: Material; group: number; shape: Geometry }>();
    for (const part of SCENES[name].parts()) {
      const group = part.group ?? 0;
      const id = group + JSON.stringify(part.look);
      const bucket = buckets.get(id) ?? { look: part.look, group, shape: [] };
      for (const value of part.shape) bucket.shape.push(value);
      buckets.set(id, bucket);
    }

    const batches = [...buckets.values()].map((b) => upload(b.shape, b.look, b.group));
    loaded.set(name, batches);
    return batches;
  }

  const shadowImage = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shadowImage);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const shadowFrame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFrame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowImage, 0);

  const smoothFrame = gl.createFramebuffer();
  const smoothColor = gl.createRenderbuffer();
  const smoothDepth = gl.createRenderbuffer();
  let targets: Target[] = [];

  function target(width: number, height: number): Target {
    const image = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, image);
    gl.texStorage2D(gl.TEXTURE_2D, 1, FORMAT, width, height);
    for (const [name, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ]) {
      gl.texParameteri(gl.TEXTURE_2D, name, value);
    }
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0);
    return { frame, image, width, height };
  }

  let quality = Math.min(Math.max(window.devicePixelRatio || 1, 1.35), 2);
  let scale = quality;
  let page: Vec3 = [0, 0, 0];

  function resize() {
    const area = Math.max(1, host.clientWidth * host.clientHeight);
    scale = Math.min(quality, Math.sqrt(MAX_PIXELS / area));
    const width = Math.max(8, Math.round(host.clientWidth * scale));
    const height = Math.max(8, Math.round(host.clientHeight * scale));
    if (targets.length && canvas.width === width && canvas.height === height) return;

    canvas.width = width;
    canvas.height = height;

    for (const old of targets) {
      gl.deleteTexture(old.image);
      gl.deleteFramebuffer(old.frame);
    }
    const small = [Math.ceil(width / 4), Math.ceil(height / 4)] as const;
    const tiny = [Math.ceil(width / 12), Math.ceil(height / 12)] as const;
    targets = [target(width, height), target(...small), target(...small), target(...tiny), target(...tiny), target(...small)];

    const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    gl.bindFramebuffer(gl.FRAMEBUFFER, smoothFrame);
    gl.bindRenderbuffer(gl.RENDERBUFFER, smoothColor);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, FORMAT, width, height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, smoothColor);
    gl.bindRenderbuffer(gl.RENDERBUFFER, smoothDepth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, width, height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, smoothDepth);
  }

  let wanted: View | null = null;
  let current: View | null = null;
  let running = false;
  let visible = true;
  let tooSlow = false;
  let lost = false;
  let frame = 0;
  let previous = 0;
  let time = 4;
  let presence = 0;
  let open = 0;
  let shift = 0;
  let zoom = 1;
  let lift = 0;
  let party = 0;
  let scroll = 0;
  let due = 0;
  let first = { scale: 0, pace: 0 };
  let capped = false;
  let waited = 0;
  let stalls = 0;
  const paces: number[] = [];
  const levels = new Array<number>(LIGHTS).fill(0);
  const pointer = { x: 0, y: 0, toX: 0, toY: 0 };
  // giro dado pela mão da pessoa: segue o mouse e, ao soltar, volta devagar
  const spin = { held: false, from: 0, to: 0, now: 0 };

  const isNear = (batch: Batch) => NEAR_KINDS.includes(batch.look.kind ?? 0);

  function drawBatch(batch: Batch, poses: Matrix[]) {
    const { look } = batch;
    gl.uniformMatrix4fv(surface.at("uModel"), false, poses[batch.group] ?? poses[0]);
    gl.uniform3fv(surface.at("uColor"), look.color);
    gl.uniform1f(surface.at("uRough"), look.rough);
    gl.uniform1f(surface.at("uMetal"), look.metal ?? 0);
    gl.uniform1f(surface.at("uCoat"), look.coat ?? 0);
    gl.uniform3fv(surface.at("uGlow"), look.glow ?? [0, 0, 0]);
    gl.uniform1i(surface.at("uKind"), look.kind ?? 0);
    gl.bindVertexArray(batch.mesh);
    gl.drawArrays(gl.TRIANGLES, 0, batch.count);
  }

  function drawCurtain() {
    curtain ??= upload(curtainShape(), VELVET_LOOK);
    gl.uniform1i(surface.at("uCloth"), 1);
    drawBatch(curtain, [place()]);
    gl.uniform1i(surface.at("uCloth"), 0);
  }

  function pass(program: Program, output: Target | null) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, output?.frame ?? null);
    gl.viewport(0, 0, output?.width ?? canvas.width, output?.height ?? canvas.height);
    program.use();
    gl.bindVertexArray(nothing);
  }

  function soften(from: Target, to: Target, x: number, y: number, cut = 0) {
    pass(blur, to);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, from.image);
    gl.uniform1i(blur.at("uImage"), 0);
    gl.uniform2f(blur.at("uStep"), x / to.width, y / to.height);
    gl.uniform1f(blur.at("uCut"), cut);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function draw() {
    if (lost || !current) return;

    const model: SceneModel = SCENES[current.scene];
    const batches = load(current.scene);
    const poses = model.pose(time);
    const aspect = canvas.width / canvas.height;
    const away = 1 - presence;

    const offset = sub(model.eye, model.target);
    let back = Math.max(1, 1.25 / aspect) / zoom;
    let rise = lift;
    let side = shift;

    if (current.top) {
      // a peça cabe na faixa que o texto deixa livre no alto (ver .page-header no CSS)
      const slot = Math.min(host.clientWidth * 0.62, host.clientHeight * 0.44);
      const share = slot / host.clientHeight;
      back = (model.tall ?? 4.2) / share / (2 * Math.tan(HALF_ANGLE) * Math.hypot(...offset));
      rise = 1 - share * 1.08;
      side = 0;
    }

    back *= 1 + away * 0.18 + scroll * 0.22;
    const swing = pointer.x * 0.17 + Math.sin(time * 0.16) * 0.05 + away * 0.5 + scroll * 0.4 + spin.now;
    const eye: Vec3 = [
      model.target[0] + (offset[0] * Math.cos(swing) + offset[2] * Math.sin(swing)) * back,
      Math.max(0.35, model.target[1] + offset[1] * back + pointer.y * 0.32 + scroll * 2.2),
      model.target[2] + (offset[2] * Math.cos(swing) - offset[0] * Math.sin(swing)) * back,
    ];
    const camera = multiply(perspective(HALF_ANGLE, aspect, [side, rise]), lookAt(eye, model.target));
    const shadowView = multiply(perspective(model.spots ? 0.5 : 0.42, 1), lookAt(model.key, [0, 0.9, 0]));

    // 1. profundidade vista da luz principal
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFrame);
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    depth.use();
    gl.uniformMatrix4fv(depth.at("uCamera"), false, shadowView);
    for (const batch of batches) {
      if (isNear(batch)) continue;
      gl.uniformMatrix4fv(depth.at("uModel"), false, poses[batch.group]);
      gl.bindVertexArray(batch.mesh);
      gl.drawArrays(gl.TRIANGLES, 0, batch.count);
    }

    // 2. cena
    gl.bindFramebuffer(gl.FRAMEBUFFER, smoothFrame);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const origins: Vec3[] = [];
    const directions: Vec3[] = [];
    for (let i = 0; i < LIGHTS; i += 1) {
      const origin: Vec3 = [(i - 2) * 1.85, 4.62, -0.75];
      const [x, y, z] = SPOT_AIMS[i];
      origins.push(origin);
      directions.push(
        unit(sub([x + Math.sin(time * 0.4 + i * 1.7) * 0.4, y, z + Math.cos(time * 0.33 + i) * 0.35], origin))
      );
    }

    surface.use();
    gl.uniformMatrix4fv(surface.at("uCamera"), false, camera);
    gl.uniformMatrix4fv(surface.at("uShadow"), false, shadowView);
    gl.uniform1i(surface.at("uCloth"), 0);
    gl.uniform1f(surface.at("uTime"), time);
    gl.uniform1f(surface.at("uSpin"), time * 0.28);
    gl.uniform1f(surface.at("uFlecks"), model.flecks ?? 0);
    gl.uniform1f(surface.at("uStudio"), model.studio);
    gl.uniform3fv(surface.at("uKey"), model.key);
    gl.uniform1f(surface.at("uKeyPower"), model.keyPower);
    gl.uniform3fv(surface.at("uLightPosition"), origins.flat());
    gl.uniform3fv(surface.at("uLightDirection"), directions.flat());
    gl.uniform3fv(
      surface.at("uLightColor"),
      SPOT_COLORS.flatMap((c, i) => c.map((part) => (model.spots ? part * levels[i] : 0)))
    );
    // a cortina aberta encosta na beirada do que a tela mostra
    const reach = Math.tan(HALF_ANGLE) * (eye[2] - 2.7) * aspect;
    gl.uniform1f(surface.at("uOpen"), open);
    gl.uniform1f(surface.at("uEdge"), Math.min(7, Math.max(2.4, reach * 0.8)));
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, shadowImage);
    gl.uniform1i(surface.at("uShadowMap"), 0);

    const everything = (reflected = false) => {
      for (const batch of batches) {
        if (!reflected || !isNear(batch)) drawBatch(batch, poses);
      }
      if (model.curtain) drawCurtain();
    };

    gl.uniform1f(surface.at("uMirror"), -1);
    gl.uniform3f(surface.at("uEye"), eye[0], -eye[1], eye[2]);
    everything(true);

    gl.uniform1f(surface.at("uMirror"), 1);
    gl.uniform3fv(surface.at("uEye"), eye);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    drawBatch(floor, poses);
    drawBatch(wall, poses);
    gl.disable(gl.BLEND);
    everything();

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);

    if (model.spots) {
      beam.use();
      gl.bindVertexArray(nothing);
      gl.uniformMatrix4fv(beam.at("uCamera"), false, camera);
      gl.uniform3fv(beam.at("uEye"), eye);
      gl.uniform1f(beam.at("uTime"), time);
      gl.uniform2f(beam.at("uSize"), 5.2, 1.05);
      origins.forEach((origin, i) => {
        if (levels[i] < 0.01) return;
        gl.uniform3fv(beam.at("uOrigin"), origin);
        gl.uniform3fv(beam.at("uDirection"), directions[i]);
        gl.uniform3fv(beam.at("uColor"), SPOT_COLORS[i].map((part) => part * levels[i]));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 82);
      });

      // contraluz saindo do chão, varrendo devagar
      const lit = levels.reduce((sum, level) => sum + level, 0) / LIGHTS;
      gl.uniform2f(beam.at("uSize"), 6.5, 0.6);
      BACK_BEAMS.forEach((x, i) => {
        gl.uniform3f(beam.at("uOrigin"), x, 0.15, -2.6);
        gl.uniform3fv(
          beam.at("uDirection"),
          unit([x * 0.16 + Math.sin(time * 0.35 + i * 1.6) * 0.42, 1, 0.12])
        );
        const power = (0.3 + 0.7 * lit) * open;
        gl.uniform3f(beam.at("uColor"), power, power * 0.24, power * 0.26);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 82);
      });
    }

    if (model.rays) {
      beam.use();
      gl.bindVertexArray(nothing);
      gl.uniformMatrix4fv(beam.at("uCamera"), false, camera);
      gl.uniform3fv(beam.at("uEye"), eye);
      gl.uniform1f(beam.at("uTime"), time);

      // canhão de luz mirando o globo
      const from: Vec3 = [3.6, 5.6, 1.6];
      gl.uniform2f(beam.at("uSize"), 5.4, 0.95);
      gl.uniform3fv(beam.at("uOrigin"), from);
      gl.uniform3fv(beam.at("uDirection"), unit(sub(model.rays, from)));
      gl.uniform3f(beam.at("uColor"), 0.62, 0.42, 0.28);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 82);

      // e o que ele devolve, girando junto
      gl.uniform2f(beam.at("uSize"), 5, 0.2);
      gl.uniform3fv(beam.at("uOrigin"), model.rays);
      BALL_RAYS.forEach(([up, turn], i) => {
        const angle = turn + time * 0.28;
        gl.uniform3fv(beam.at("uDirection"), unit([Math.cos(angle), up, Math.sin(angle)]));
        const tint: Vec3 = i % 3 ? [0.5, 0.31, 0.19] : [0.6, 0.1, 0.15];
        gl.uniform3fv(beam.at("uColor"), tint);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 82);
      });
    }

    dust.use();
    gl.bindVertexArray(nothing);
    gl.uniformMatrix4fv(dust.at("uCamera"), false, camera);
    gl.uniform1f(dust.at("uTime"), time);
    gl.uniform1f(dust.at("uScale"), canvas.height * 0.05);
    gl.uniform1f(dust.at("uPower"), model.spots ? 0.32 : 0.16);
    gl.drawArrays(gl.POINTS, 0, DUST);

    if (party > 0.01) {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      confetti.use();
      gl.uniformMatrix4fv(confetti.at("uCamera"), false, camera);
      gl.uniform1f(confetti.at("uTime"), time);
      gl.uniform1f(confetti.at("uScale"), canvas.height * 0.13);
      gl.uniform1f(confetti.at("uPower"), party);
      gl.drawArrays(gl.POINTS, 0, CONFETTI);
    }

    // 3. brilho em volta das luzes e revelação final
    const [sharp, nearA, nearB, wideA, wideB, soft] = targets;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, smoothFrame);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sharp.frame);
    gl.blitFramebuffer(0, 0, sharp.width, sharp.height, 0, 0, sharp.width, sharp.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(true);
    if (model.spots) {
      // cena pequena no alto da tela pede menos desfoque
      const blurry = current.top ? 0.35 : 0.8;
      soften(sharp, nearA, blurry, 0);
      soften(nearA, soft, 0, blurry);
    }
    soften(sharp, nearA, 1, 0, 0.75);
    soften(nearA, nearB, 0, 1);
    soften(nearB, wideA, 1, 0);
    soften(wideA, wideB, 0, 1);

    pass(final, null);
    [sharp, nearB, wideB, soft].forEach((source, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, source.image);
      gl.uniform1i(final.at(["uImage", "uNear", "uWide", "uSoft"][i]), i);
    });
    gl.uniform1f(final.at("uDepth"), model.spots ? 1 : 0);
    gl.uniform3fv(final.at("uPage"), page);
    gl.uniform1f(final.at("uExposure"), 1.25 * presence);
    gl.uniform1f(final.at("uTime"), time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function settle() {
    if (!wanted) return;
    current = wanted;
    presence = 1;
    open = wanted.curtain ?? 1;
    shift = wanted.shift ?? 0;
    lift = wanted.lift ?? 0;
    zoom = wanted.zoom ?? 1;
    for (let i = 0; i < LIGHTS; i += 1) levels[i] = wanted.lights?.[i] === false ? 0 : 1;
    party = 0;
    scroll = 0;
    resize();
    draw();
  }

  function checkSpeed(delta: number) {
    paces.push(delta);
    waited += delta;
    // em aparelho lento decide em um segundo e meio, sem esperar os 45 quadros
    if (paces.length < 45 && (waited < 1500 || paces.length < 6)) return;
    // média sem os piores: engasgo solto, como a troca de cena, não conta
    const kept = paces.sort((a, b) => a - b).slice(0, Math.ceil(paces.length * 0.85));
    const pace = kept.reduce((sum, ms) => sum + ms, 0) / kept.length;
    paces.length = 0;
    waited = 0;
    if (pace < 20 || (capped && pace < STILL_MS)) return;

    // não chegou aos 60: baixa a resolução aos poucos
    if (scale > MIN_SCALE) {
      if (!first.pace) first = { scale, pace };
      quality = Math.max(MIN_SCALE, scale * 0.7);
      resize();
    } else if (pace >= STILL_MS) {
      tooSlow = true;
    } else {
      // nem na menor melhorou: quem limita é a tela ou a economia de bateria
      if (pace > first.pace * 0.85) {
        quality = first.scale;
        resize();
      }
      capped = true;
    }
  }

  // pausa longa pode ser só o navegador poupando a aba; ler um ponto da tela
  // obriga o desenho a terminar e mostra quanto ele custa de verdade
  function checkStall() {
    const start = performance.now();
    draw();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    if (performance.now() - start > 150) tooSlow = true;
  }

  function tick(now: number) {
    if (!running || !visible || document.hidden || tooSlow || lost || !wanted) {
      frame = 0;
      if (tooSlow) settle();
      return;
    }
    frame = requestAnimationFrame(tick);

    const delta = now - previous;
    // segue um relógio próprio: em tela de 90 ou 144 Hz a média continua em 60
    if (now < due - 1) return;
    due = Math.max(due + FRAME_MS, now);
    previous = now;
    if (delta < 400) {
      checkSpeed(delta);
      stalls = 0;
    } else if (current && (stalls += 1) === 2) {
      checkStall();
    }

    const step = Math.min(delta, 60) / 1000;
    time += step;

    if (!current || current.scene !== wanted.scene) {
      presence -= step * 5;
      if (presence <= 0 || !current) {
        presence = 0;
        current = wanted;
        shift = wanted.shift ?? 0;
        lift = wanted.lift ?? 0;
        zoom = wanted.zoom ?? 1;
        open = 0;
        party = 0;
        levels.fill(0);
      }
    } else {
      current = wanted;
      presence = ease(presence, 1, 3.4, step);
      shift = ease(shift, wanted.shift ?? 0, 4, step);
      lift = ease(lift, wanted.lift ?? 0, 4, step);
      zoom = ease(zoom, wanted.zoom ?? 1, 4, step);
      open = ease(open, wanted.curtain ?? 1, 1.15, step);
      // confete só com a cortina aberta e tudo pronto para o show
      const ready = SCENES[wanted.scene].spots && open > 0.9 && !wanted.lights?.includes(false);
      party = ease(party, ready ? 1 : 0, 0.8, step);
      // os refletores acendem em sequência, sem piscar
      for (let i = 0; i < LIGHTS; i += 1) {
        const goal = wanted.lights?.[i] === false ? 0 : 1;
        levels[i] = ease(levels[i], goal, 2.6 / (1 + i * 0.35), step);
      }
    }

    scroll = ease(scroll, Math.min(1, window.scrollY / (window.innerHeight * 0.9)), 5, step);
    if (!spin.held) spin.to = ease(spin.to, 0, 0.7, step);
    spin.now = ease(spin.now, spin.to, 7, step);
    pointer.x = ease(pointer.x, pointer.toX, 3, step);
    pointer.y = ease(pointer.y, pointer.toY, 3, step);
    draw();
  }

  function wake() {
    if (lost || !wanted) return;
    if (!running || tooSlow) {
      cancelAnimationFrame(frame);
      frame = 0;
      settle();
    } else if (!frame && visible && !document.hidden) {
      previous = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  function refreshColors() {
    const value = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
    const hex = value.length === 4 ? value.replace(/[^#]/g, "$&$&") : value;
    page = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255 || 0) as Vec3;
    if (!frame) wake();
  }

  function handlePointer(event: PointerEvent) {
    if (spin.held && current) {
      // o palco tem coxia dos lados; as peças soltas giram quase inteiras
      const limit = SCENES[current.scene].spots ? 0.4 : 1.5;
      const moved = ((spin.from - event.clientX) / window.innerWidth) * 5;
      spin.to = Math.max(-limit, Math.min(limit, moved));
    }
    if (event.pointerType !== "mouse") return;
    pointer.toX = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.toY = 1 - (event.clientY / window.innerHeight) * 2;
  }

  function handleGrab(event: PointerEvent) {
    const target = event.target;
    if (!event.isPrimary || event.button !== 0 || !frame) return;
    if (!(target instanceof Element) || !target.matches(GRAB_AREA)) return;
    // no toque o navegador ainda decide se é giro ou rolagem
    if (event.pointerType === "mouse") event.preventDefault();
    spin.held = true;
    spin.from = event.clientX + (spin.to * window.innerWidth) / 5;
    document.documentElement.classList.add("is-spinning");
  }

  function handleRelease() {
    spin.held = false;
    document.documentElement.classList.remove("is-spinning");
  }

  function handleLost(event: Event) {
    event.preventDefault();
    lost = true;
    canvas.remove();
  }

  const resizer = new ResizeObserver(() => {
    if (lost) return;
    resize();
    draw();
  });
  const watcher = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) wake();
  });

  host.append(canvas);
  resize();
  refreshColors();
  resizer.observe(host);
  watcher.observe(host);
  canvas.addEventListener("webglcontextlost", handleLost);
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("pointermove", handlePointer, { passive: true });
  window.addEventListener("pointerdown", handleGrab);
  window.addEventListener("pointerup", handleRelease);
  window.addEventListener("pointercancel", handleRelease);
  window.addEventListener("blur", handleRelease);

  return {
    show(view) {
      wanted = view;
      wake();
    },
    setRunning(value) {
      running = value;
      wake();
    },
    refreshColors,
    destroy() {
      cancelAnimationFrame(frame);
      resizer.disconnect();
      watcher.disconnect();
      canvas.removeEventListener("webglcontextlost", handleLost);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("pointermove", handlePointer);
      window.removeEventListener("pointerdown", handleGrab);
      window.removeEventListener("pointerup", handleRelease);
      window.removeEventListener("pointercancel", handleRelease);
      window.removeEventListener("blur", handleRelease);
      handleRelease();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      lost = true;
      canvas.remove();
    },
  };
}
