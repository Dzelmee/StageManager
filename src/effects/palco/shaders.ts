export const LIGHTS = 5;

const HEADER = `#version 300 es
precision highp float;
`;

export const SURFACE_VERTEX = `${HEADER}
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
uniform mat4 uCamera;
uniform mat4 uModel;
uniform mat4 uShadow;
uniform float uMirror;
uniform bool uCloth;
uniform float uOpen;
uniform float uEdge;
uniform float uTime;
out vec3 vPosition;
out vec3 vLocal;
out vec3 vNormal;
out vec2 vUv;
out vec4 vShadow;

const float HALF = 9.0;

// cortina: u vai da coxia até a ponta que corre, v do chão até o alto
vec3 cloth(vec2 uv, float side) {
  float lag = (1.0 - uv.y) * sin(uOpen * 3.1416) * 0.9;
  float reach = mix(HALF + 0.12, HALF - uEdge, uOpen) + lag;
  float phase = uv.x * 88.0;
  float depth = mix(0.15, 0.3, uOpen);
  float z = depth * sin(phase + 0.5 * sin(uv.y * 2.4 + side));
  z += 0.35 * depth * sin(phase * 0.43 + uTime * 0.5 + uv.y * 1.6);
  z += 0.06 * (1.0 - uv.y) * sin(uv.x * 9.0 - uTime * 0.8);
  return vec3(side * (HALF - uv.x * reach), uv.y * 7.0, 2.7 + z);
}

void main() {
  vec4 world;
  vec3 normal;

  if (uCloth) {
    float side = aPosition.x;
    vec3 here = cloth(aUv, side);
    vec3 across = cloth(aUv + vec2(0.0015, 0.0), side) - here;
    vec3 along = cloth(aUv + vec2(0.0, 0.01), side) - here;
    normal = normalize(cross(across, along));
    normal *= sign(normal.z + 0.0001);
    world = vec4(here, 1.0);
  } else {
    world = uModel * vec4(aPosition, 1.0);
    normal = mat3(uModel) * aNormal;
  }

  vPosition = world.xyz;
  vLocal = aPosition;
  vNormal = normal;
  vUv = aUv;
  vShadow = uShadow * world;
  // o reflexo do piso é a mesma peça de cabeça para baixo
  gl_Position = uCamera * vec4(world.x, world.y * uMirror, world.z, 1.0);
}`;

export const SURFACE_FRAGMENT = `${HEADER}
precision highp sampler2DShadow;
in vec3 vPosition;
in vec3 vLocal;
in vec3 vNormal;
in vec2 vUv;
in vec4 vShadow;
uniform vec3 uEye;
uniform vec3 uKey;
uniform float uKeyPower;
uniform float uStudio;
uniform vec3 uColor;
uniform float uRough;
uniform float uMetal;
uniform float uCoat;
uniform vec3 uGlow;
uniform int uKind;
uniform float uTime;
uniform float uSpin;
uniform float uFlecks;
uniform float uMirror;
uniform vec3 uLightPosition[${LIGHTS}];
uniform vec3 uLightDirection[${LIGHTS}];
uniform vec3 uLightColor[${LIGHTS}];
uniform sampler2DShadow uShadowMap;
out vec4 color;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5);
}

float softbox(vec3 d, vec3 light, float w, float h, float blur) {
  vec3 t = normalize(cross(vec3(0.0, 1.0, 0.02), light));
  vec3 b = cross(light, t);
  return (1.0 - smoothstep(w - blur * 0.5, w + blur, abs(dot(d, t))))
    * (1.0 - smoothstep(h - blur * 0.5, h + blur, abs(dot(d, b))))
    * smoothstep(-0.1, 0.25, dot(d, light)) / (1.0 + blur * 3.0);
}

// estúdio imaginário em volta: é o que aparece refletido no verniz e no metal
vec3 studio(vec3 d, float rough) {
  float blur = 0.035 + rough * 0.7;
  vec3 c = mix(vec3(0.015, 0.009, 0.011), vec3(0.085, 0.058, 0.055), smoothstep(-0.4, 1.0, d.y));
  c += softbox(d, normalize(vec3(0.75, 0.5, 0.55)), 0.2, 0.55, blur) * vec3(1.0, 0.8, 0.58) * 3.4;
  c += softbox(d, normalize(vec3(-0.95, 0.2, 0.15)), 0.11, 0.7, blur) * vec3(1.0, 0.34, 0.38) * 2.6;
  c += softbox(d, normalize(vec3(-0.15, 1.0, -0.2)), 0.85, 0.15, blur) * vec3(1.0, 0.9, 0.8) * 2.2;
  return c * uStudio;
}

// no globo cada espelhinho pega um refletor diferente do salão
vec3 room(vec3 d) {
  vec2 g = vec2(atan(d.z, d.x) * 5.0, asin(clamp(d.y, -1.0, 1.0)) * 6.0);
  vec2 cell = floor(g);
  float pick = hash(cell);
  float lamp = step(0.66, pick) * smoothstep(0.5, 0.12, length(fract(g) - 0.5));
  vec3 tint = pick > 0.93 ? vec3(1.0, 0.95, 0.88) : pick > 0.8 ? vec3(1.0, 0.6, 0.28) : vec3(0.85, 0.1, 0.2);
  vec3 c = mix(vec3(0.05, 0.012, 0.016), vec3(0.2, 0.07, 0.06), smoothstep(-0.7, 0.9, d.y));
  c += vec3(0.24, 0.17, 0.12) * smoothstep(0.1, 0.9, dot(d, normalize(vec3(0.7, 0.4, 0.6))));
  return c + tint * lamp * 1.7;
}

float shadow() {
  vec3 p = vShadow.xyz / vShadow.w * 0.5 + 0.5;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) return 1.0;
  float sum = 0.0;
  for (int i = 0; i < 9; i++) {
    vec2 offset = vec2(float(i % 3) - 1.0, float(i / 3) - 1.0) * 0.0019;
    sum += texture(uShadowMap, vec3(p.xy + offset, p.z - 0.0016));
  }
  return sum / 9.0;
}

float ggx(vec3 n, vec3 h, float rough) {
  float a = rough * rough;
  float nh = max(dot(n, h), 0.0);
  float d = nh * nh * (a * a - 1.0) + 1.0;
  return a * a / (3.1416 * d * d + 0.0001);
}

// pontos de luz que o globo espelhado joga no salão
float flecks(vec3 p) {
  vec3 d = normalize(p - vec3(0.0, 2.35, 0.0));
  vec2 g = vec2((atan(d.z, d.x) + uSpin) * 7.0, asin(d.y) * 9.0);
  g.x += floor(g.y) * 0.5;
  vec2 cell = floor(g);
  vec2 f = fract(g) - 0.5 - (vec2(hash(cell), hash(cell + 7.0)) - 0.5) * 0.4;
  float on = step(0.35, hash(cell + 3.0));
  return on * smoothstep(0.2, 0.04, length(f * vec2(1.0, 1.35)));
}

void main() {
  if (vPosition.y < -0.01 && uKind != 1) discard;

  vec3 view = normalize(uEye - vPosition);
  vec3 n = normalize(vNormal);
  if (dot(n, view) < 0.0) n = -n;
  // onde a curva cabe em um pixel só, o brilho viraria serrilhado
  vec3 bend = fwidth(n);
  float curl = min(dot(bend, bend), 1.0);

  vec3 base = uColor;
  float rough = uRough;
  float metal = uMetal;
  float alpha = 1.0;
  vec3 extra = uGlow;
  vec3 tangent = vec3(0.0);

  if (uKind == 1) {
    // piso laqueado
    float far = length(vPosition.xz * vec2(0.72, 1.0));
    alpha = 1.0 - 0.5 * smoothstep(9.5, 2.0, far);
    float board = abs(fract(vPosition.x * 1.4) - 0.5);
    base *= 0.8 + 0.4 * hash(vec2(floor(vPosition.x * 1.4), 2.0));
    base *= mix(0.6, 1.0, smoothstep(0.0, 0.012, 0.5 - board));
    extra += flecks(vPosition) * uFlecks * vec3(1.0, 0.82, 0.66) * smoothstep(9.0, 1.0, far) * 0.24;
  } else if (uKind == 3) {
    // vinil: sulcos em volta, selo no meio
    float r = length(vLocal.xz);
    float angle = atan(vLocal.z, vLocal.x);
    if (r < 0.52) {
      rough = 0.5;
      base = mix(vec3(0.42, 0.035, 0.07), vec3(0.85, 0.62, 0.36), step(0.455, r) * step(r, 0.475));
      base = mix(base, vec3(0.88, 0.7, 0.46), step(abs(r - 0.3), 0.022) * step(0.3, abs(sin(angle * 9.0))) * step(cos(angle), -0.1));
      base = mix(base, vec3(0.88, 0.7, 0.46), step(abs(r - 0.36), 0.012) * step(0.35, cos(angle)));
    } else {
      tangent = normalize(cross(vec3(0.0, 1.0, 0.0), vPosition - vec3(-0.35, vPosition.y, 0.0)));
      float track = sin(r * 21.0) * 0.5 + 0.5;
      rough = mix(0.24, 0.34, track);
      n = normalize(n + normalize(vec3(vLocal.x, 0.0, vLocal.z)) * sin(r * 420.0) * 0.045);
    }
  } else if (uKind == 4) {
    // tampo da guitarra: explosão de cor e veio do bordo figurado
    float d = smoothstep(0.0, 0.62, vUv.x);
    float flame = sin(vLocal.y * 34.0 + sin(vLocal.x * 7.0) * 1.8 + sin(vLocal.y * 9.0)) * 0.5 + 0.5;
    base = mix(vec3(0.075, 0.008, 0.012), vec3(0.5, 0.055, 0.03), smoothstep(0.0, 0.4, d));
    base = mix(base, vec3(0.95, 0.42, 0.1), smoothstep(0.3, 1.0, d));
    base *= 0.72 + 0.42 * flame * smoothstep(0.1, 0.6, d);
  } else if (uKind == 5) {
    // tela metálica do microfone
    vec2 g = vUv * vec2(64.0, 30.0);
    g.x += mod(floor(g.y), 2.0) * 0.5;
    float hole = smoothstep(0.42, 0.25, length(fract(g) - 0.5));
    base *= 1.0 - hole * 0.9;
    rough = mix(rough, 0.9, hole);
    metal *= 1.0 - hole * 0.8;
  } else if (uKind == 6) {
    // tecido do amplificador
    vec2 g = vPosition.xy * 52.0;
    base *= 0.62 + 0.38 * sin(g.x) * sin(g.y);
  }

  rough = min(1.0, sqrt(rough * rough + curl * 0.35));

  vec3 toKey = normalize(uKey - vPosition);
  float lit = shadow();
  float nv = max(dot(n, view), 0.02);
  vec3 f0 = mix(vec3(0.045), base, metal);
  vec3 fresnel = f0 + (max(vec3(1.0 - rough), f0) - f0) * pow(1.0 - nv, 5.0);
  vec3 bounce = reflect(-view, n);
  vec3 h = normalize(toKey + view);

  vec3 diffuse = vec3(0.075, 0.055, 0.06) * (0.65 + 0.35 * n.y) * (0.4 + uStudio);
  diffuse += vec3(1.0, 0.85, 0.68) * max(dot(n, toKey), 0.0) * lit * uKeyPower;
  vec3 shine = (uKind == 10 ? room(bounce) : studio(bounce, rough)) * fresnel;

  if (dot(tangent, tangent) > 0.0) {
    float th = dot(tangent, h);
    float streak = pow(sqrt(max(0.0, 1.0 - th * th)), 90.0);
    float th2 = dot(tangent, normalize(vec3(-0.8, 0.7, -0.3) + view));
    float streak2 = pow(sqrt(max(0.0, 1.0 - th2 * th2)), 60.0);
    shine += streak * vec3(1.0, 0.82, 0.62) * 0.5 * lit + streak2 * vec3(0.9, 0.3, 0.36) * 0.32;
  } else {
    shine += ggx(n, h, max(rough, 0.09)) * fresnel * max(dot(n, toKey), 0.0) * lit * uKeyPower * 0.7;
  }

  for (int i = 0; i < ${LIGHTS}; i++) {
    vec3 ray = normalize(vPosition - uLightPosition[i]);
    float spot = smoothstep(0.945, 0.992, dot(ray, uLightDirection[i]));
    diffuse += uLightColor[i] * spot * (0.1 + 0.9 * max(dot(n, -ray), 0.0)) * 1.9;
    shine += uLightColor[i] * spot * ggx(n, normalize(view - ray), max(rough, 0.16)) * fresnel * 0.8;
  }

  vec3 result = base * (1.0 - metal) * diffuse + shine;

  if (uCoat > 0.0) {
    result += studio(bounce, 0.03) * (0.04 + 0.7 * pow(1.0 - nv, 5.0) * (1.0 - smoothstep(0.02, 0.4, curl))) * uCoat;
  }

  if (uKind == 2) {
    // veludo: escuro de frente, claro no contorno das dobras
    float edge = pow(1.0 - abs(dot(n, view)), 1.6);
    result = base * diffuse * 1.3 + vec3(0.85, 0.12, 0.17) * edge * diffuse * 0.75;
    result *= smoothstep(7.4, 3.5, vPosition.y) * 0.75 + 0.25;
    float hem = smoothstep(0.012, 0.0, abs(vUv.y - 0.045));
    result = mix(result, vec3(0.95, 0.66, 0.32) * (diffuse * 0.7 + 0.03), hem);
  }

  if (uKind == 8) {
    // plateia contra a luz: só o contorno acende
    vec3 stage = vec3(0.12, 0.06, 0.045);
    for (int i = 0; i < ${LIGHTS}; i++) stage += uLightColor[i] * 0.13;
    result = vec3(0.003, 0.0015, 0.002) + stage * pow(1.0 - nv, 2.6) * smoothstep(0.0, 0.9, n.y) * 1.25;
  }
  if (uKind == 9) {
    // lâmpadas do arco, com a luz correndo devagar
    float around = atan(vPosition.x, vPosition.y - 1.1);
    extra *= 0.35 + 0.65 * pow(0.5 + 0.5 * sin(around * 5.0 - uTime * 1.4), 2.0);
  }

  result += extra;

  if (uKind == 1) {
    float far = length(vPosition.xz * vec2(0.62, 1.0));
    float fade = smoothstep(uFlecks > 0.0 ? 8.0 : 5.6, 1.2, far);
    fade *= fade;
    // onde o piso acaba, some no fundo da página
    color = vec4(result * fade, mix(1.0, alpha, fade));
    return;
  }

  if (uKind == 7) {
    // fundo do estúdio: um clarão atrás da peça, para ela não boiar no preto
    vec2 q = (vPosition.xy - vec2(0.0, 1.9)) * vec2(0.42, 0.62);
    vec3 glow = vec3(0.115, 0.018, 0.02) * exp(-dot(q, q) * 1.5) + vec3(0.028, 0.005, 0.009) * exp(-dot(q, q) * 0.25);
    glow *= smoothstep(-0.2, 1.6, vPosition.y);
    glow += base * flecks(vPosition) * uFlecks * smoothstep(8.0, 1.5, length(vPosition.xy - vec2(0.0, 2.3))) * smoothstep(0.5, 1.7, vPosition.y);
    color = vec4(glow, 0.0);
    return;
  }

  // normal degenerada vira NaN, e o desfoque espalharia isso pela tela
  if (any(isnan(result)) || any(isinf(result))) result = vec3(0.0);
  result = min(result, vec3(2.8));

  if (uMirror < 0.0) result *= 0.62 * smoothstep(3.4, 0.0, vPosition.y);
  // alfa zero marca o que está perto da câmera e sai desfocado no final
  color = vec4(result, uKind == 8 || uKind == 11 ? 0.0 : 1.0);
}`;

export const DEPTH_VERTEX = `${HEADER}
layout(location = 0) in vec3 aPosition;
uniform mat4 uCamera;
uniform mat4 uModel;
void main() {
  gl_Position = uCamera * uModel * vec4(aPosition, 1.0);
}`;

export const DEPTH_FRAGMENT = `${HEADER}
void main() {}`;

export const BEAM_VERTEX = `${HEADER}
uniform mat4 uCamera;
uniform vec3 uOrigin;
uniform vec3 uDirection;
uniform vec2 uSize;
out float vAlong;
out vec3 vNormal;
out vec3 vPosition;

void main() {
  float angle = float(gl_VertexID / 2) / 40.0 * 6.2831853;
  vAlong = float(gl_VertexID % 2);
  vec3 side = normalize(cross(uDirection, vec3(0.0, 0.0, 1.0)));
  vec3 up = cross(side, uDirection);
  vNormal = side * cos(angle) + up * sin(angle);
  vPosition = uOrigin + uDirection * uSize.x * vAlong + vNormal * mix(0.09, uSize.y, vAlong);
  gl_Position = uCamera * vec4(vPosition, 1.0);
}`;

export const BEAM_FRAGMENT = `${HEADER}
in float vAlong;
in vec3 vNormal;
in vec3 vPosition;
uniform vec3 uEye;
uniform vec3 uColor;
uniform float uTime;
out vec4 color;

float hash(vec3 p) {
  return fract(sin(dot(p, vec3(17.1, 113.5, 61.7))) * 43758.5);
}

float noise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}

void main() {
  float facing = abs(dot(normalize(vNormal), normalize(uEye - vPosition)));
  vec3 p = vPosition * 1.5 + vec3(uTime * 0.12, -uTime * 0.05, 0.0);
  float haze = noise(p) * 0.65 + noise(p * 2.3) * 0.35;
  float strength = pow(facing, 2.6) * pow(clamp(1.0 - vAlong, 0.0, 1.0), 1.25) * (0.1 + 0.42 * haze);
  color = vec4(uColor * strength * smoothstep(0.0, 0.5, vPosition.y), 0.0);
}`;

export const DUST_VERTEX = `${HEADER}
uniform mat4 uCamera;
uniform float uTime;
uniform float uScale;
out float vLight;

float hash(float n) {
  return fract(sin(n * 91.7) * 43758.5);
}

void main() {
  float id = float(gl_VertexID) + 1.0;
  vec3 p = vec3(hash(id) * 11.0 - 5.5, hash(id + 0.3) * 5.0, hash(id + 0.7) * 6.0 - 2.2);
  p.y = mod(p.y + uTime * (0.03 + hash(id + 0.1) * 0.05), 5.0);
  p.x += sin(uTime * 0.2 + id) * 0.3;
  vLight = hash(id + 0.5) * smoothstep(0.0, 0.7, p.y) * smoothstep(5.0, 3.6, p.y);
  gl_Position = uCamera * vec4(p, 1.0);
  gl_PointSize = uScale * (0.6 + hash(id + 0.9)) / gl_Position.w;
}`;

export const DUST_FRAGMENT = `${HEADER}
in float vLight;
uniform float uPower;
out vec4 color;
void main() {
  float d = length(gl_PointCoord - 0.5);
  color = vec4(vec3(1.0, 0.78, 0.55) * smoothstep(0.5, 0.0, d) * vLight * uPower, 0.0);
}`;

export const CONFETTI_VERTEX = `${HEADER}
uniform mat4 uCamera;
uniform float uTime;
uniform float uScale;
out vec3 vColor;
out vec3 vTurn;

float hash(float n) {
  return fract(sin(n * 91.7) * 43758.5);
}

void main() {
  float id = float(gl_VertexID) + 1.0;
  float fall = 0.35 + hash(id + 0.1) * 0.35;
  vec3 p = vec3(hash(id) * 11.0 - 5.5, mod(hash(id + 0.3) * 6.0 - uTime * fall, 6.0), hash(id + 0.7) * 6.0 - 2.0);
  p.x += sin(uTime * 0.9 + id) * 0.28;
  p.z += cos(uTime * 0.7 + id) * 0.2;

  float pick = hash(id + 0.5);
  vColor = pick < 0.5 ? vec3(1.0, 0.66, 0.3) : pick < 0.8 ? vec3(0.95, 0.86, 0.74) : vec3(0.7, 0.06, 0.14);
  float spin = uTime * (1.2 + hash(id + 0.2) * 1.6) + id;
  vTurn = vec3(cos(spin * 0.6), sin(spin * 0.6), cos(spin));
  vColor *= 0.25 + 0.9 * abs(vTurn.z);
  gl_Position = uCamera * vec4(p, 1.0);
  gl_PointSize = uScale * (0.7 + 0.5 * hash(id + 0.9)) / gl_Position.w;
}`;

export const CONFETTI_FRAGMENT = `${HEADER}
in vec3 vColor;
in vec3 vTurn;
uniform float uPower;
out vec4 color;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  p = vec2(p.x * vTurn.x - p.y * vTurn.y, p.x * vTurn.y + p.y * vTurn.x);
  p.y /= max(0.15, abs(vTurn.z));
  if (abs(p.x) > 0.2 || abs(p.y) > 0.36) discard;
  color = vec4(vColor * uPower, uPower);
}`;

export const SCREEN_VERTEX = `${HEADER}
out vec2 vUv;
void main() {
  vUv = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(vUv * 2.0 - 1.0, 0.0, 1.0);
}`;

export const BLUR_FRAGMENT = `${HEADER}
in vec2 vUv;
uniform sampler2D uImage;
uniform vec2 uStep;
uniform float uCut;
out vec4 color;
void main() {
  vec3 sum = vec3(0.0);
  float focus = 0.0;
  float total = 0.0;
  for (int i = -5; i <= 5; i++) {
    float weight = exp(-float(i * i) * 0.11);
    vec4 here = texture(uImage, vUv + uStep * float(i));
    vec3 c = clamp(here.rgb, 0.0, 30.0);
    float light = max(c.r, max(c.g, c.b));
    sum += c * (uCut > 0.0 ? smoothstep(uCut, uCut + 0.7, light) : 1.0) * weight;
    focus += here.a * weight;
    total += weight;
  }
  color = vec4(sum, focus) / total;
}`;

export const FINAL_FRAGMENT = `${HEADER}
in vec2 vUv;
uniform sampler2D uImage;
uniform sampler2D uNear;
uniform sampler2D uWide;
uniform sampler2D uSoft;
uniform float uDepth;
uniform vec3 uPage;
uniform float uExposure;
uniform float uTime;
out vec4 color;
void main() {
  vec3 c = texture(uImage, vUv).rgb;
  if (uDepth > 0.0) {
    // quem está perto da câmera fica fora de foco, como numa foto do show
    vec4 soft = texture(uSoft, vUv);
    c = mix(c, soft.rgb, smoothstep(0.12, 0.6, 1.0 - soft.a));
  }
  c += texture(uNear, vUv).rgb * 0.45 + texture(uWide, vUv).rgb * 0.55;
  c *= uExposure;
  c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  c = pow(c, vec3(1.0 / 2.2));
  float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.98, 78.23))) * 43758.5) - 0.5;
  c += grain * 0.012 * step(0.01, c.r);
  // preto da cena vira exatamente a cor da página, sem emenda
  color = vec4(uPage + c * (1.0 - uPage), 1.0);
}`;
