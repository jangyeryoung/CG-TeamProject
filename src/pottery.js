import * as THREE from 'three';

// 도자기 모델: 높이별 바깥 반지름(radii)과 구멍 목록(holes)만 상태로 가진다.
// 메시는 이 상태에서 매번 다시 계산하므로 변형·구멍·실행 취소가 서로를 깨뜨리지 않는다.

// ── 치수(월드 단위) ─────────────────────────────────────────────
// 판정도 이 수치를 그대로 쓰므로 카메라를 확대해도 도자기의 실제 크기는 변하지 않는다.
export const HEIGHT = 2.0; // 바닥~입구 높이
export const RINGS = 64; // 높이 방향 단면 고리 수
export const WALL = 0.08; // 벽 두께
export const FLOOR = 0.12; // 바닥 두께
export const R_MIN = 0.22; // 바깥 반지름 최소(안쪽 공간이 막히지 않게)
export const R_MAX = 1.4;
export const MAX_HOLES = 16;
// 쌓아 올리기: 처음에는 아래 BASE_RINGS 개만 주고, 쌓기 한 번에 STACK_RINGS 개씩 위로 올린다(8 + 8×7 = 64, 모두 8조각).
export const BASE_RINGS = 8;
export const STACK_RINGS = 8;
// 굳기(높이 기준): 지금 입구에서 FRESH_H 안쪽은 모두 부드럽고, 그 아래로 STIFF_H 내려갈 때마다 변형량이 STIFF_DECAY 배.
// 예전 한 층(고리 12개) 높이에 맞춘 값이라 층을 몇 조각으로 나누든 굳는 정도는 같다.
const STIFF_DECAY = 0.5;
const FRESH_H = (11 / (RINGS - 1)) * HEIGHT; // 고리 12개가 차지하는 높이(첫 고리~끝 고리)
const STIFF_H = (12 / (RINGS - 1)) * HEIGHT;
export const HOLE_SIZES = {
  small: { rho: 0.05, label: '작게' },
  medium: { rho: 0.075, label: '보통' },
  large: { rho: 0.1, label: '크게' },
};

const FOOT_WALL = 0.08; // 굽다리 벽 두께(가로)
const SEGMENTS = 96; // 둘레 분할 수
const LIP_STEPS = 6; // 둥근 입술 분할 수
const BRUSH_SIGMA = 0.24; // 변형이 퍼지는 높이 범위(가우시안 표준편차)
export const SMOOTH_SIGMA = 0.09; // 다듬기가 퍼지는 높이 범위(모양 도구보다 좁다)
const SMOOTH_RATE = 0.5; // 다듬기 한 번에 이웃 평균 쪽으로 옮겨 가는 비율(가장 센 곳 기준)
const HOLE_GAP = 0.03; // 구멍 사이 최소 간격
const HOLE_TAPER = 0.4; // 구멍 간격 제한이 구역 밖에서 서서히 사라지는 높이 범위
const HOLE_Y_MIN = FLOOR + 0.07; // 구멍 아래 끝이 내려갈 수 있는 높이
const HOLE_TOP_GAP = 0.05; // 구멍 위 끝과 지금 입구 사이 최소 간격
const EDGE_STEPS = 32; // 구멍 경계 분할 수
const SLOT_GAP = 0.25; // 구멍 자리 표시 사이 최소 간격(표면 거리)
const GROOVE_DEPTH = 0.004; // 무늬 홈의 겉보기 깊이(법선을 기울이는 정도)
const INNER_FROM = Math.ceil(((FLOOR + 0.05) / HEIGHT) * (RINGS - 1)); // 안쪽 벽이 시작되는 고리
const PROFILE_LEN = 2 + (RINGS - 1) + (LIP_STEPS - 1) + (RINGS - INNER_FROM) + 2;

// 굽다리 단면(반지름, 높이): 안쪽 바닥 → 바깥 바닥 → 바깥 비탈 → 윗단 → 안쪽 비탈.
// 본체 단면과 같은 방향이라 법선이 표면 바깥(안쪽 비탈은 빈 공간 쪽)을 향한다.
export function footProfile({ height, topRadius, bottomRadius }) {
  const inner = FOOT_WALL;
  return [
    [bottomRadius - inner, -height],
    [bottomRadius, -height],
    [topRadius, 0],
    [topRadius - inner, 0],
    [bottomRadius - inner, -height],
  ];
}

export function ringY(i) {
  return (i / (RINGS - 1)) * HEIGHT;
}

// 지금까지 쌓은 높이(맨 위 고리의 높이). built = 쌓은 고리 수.
export function topY(built) {
  return ringY(built - 1);
}

// 가장 최근에 쌓은 층의 첫 고리. 처음 준 아랫부분만 있으면 0.
export function freshLayerStart(built) {
  return built > BASE_RINGS ? built - STACK_RINGS : 0;
}

// 손으로 잡을 수 있는 가장 낮은 높이: 최근에 쌓은 세 층 안에서만 잡을 수 있다.
// 잡은 뒤 변형은 브러시·굳기에 따라 그 아래로도 퍼진다.
export function grabMinY(built) {
  return ringY(freshLayerStart(freshLayerStart(freshLayerStart(built))));
}

// 고리마다 변형 세기(0~1). 입구에서 FRESH_H 안쪽은 1, 그 아래로는 STIFF_H 내려갈 때마다 STIFF_DECAY 배.
export function softness(built) {
  const fresh = topY(built) - FRESH_H;
  const soft = new Float32Array(RINGS);
  for (let i = 0; i < built; i++) soft[i] = STIFF_DECAY ** (Math.max(0, fresh - ringY(i)) / STIFF_H);
  return soft;
}

// 원통형 재료. 아직 쌓지 않은 고리도 맨 위 고리와 같은 반지름을 유지하므로,
// 쌓으면 지금 입구 그대로 일자로 올라간다.
export function createInitialRadii() {
  return new Float32Array(RINGS).fill(0.64);
}

// 고리 사이는 선형 보간 — 메시도 고리 사이를 직선으로 잇기 때문에 화면과 계산이 일치한다.
export function radiusAt(radii, y) {
  const f = THREE.MathUtils.clamp(y / HEIGHT, 0, 1) * (RINGS - 1);
  const i = Math.min(Math.floor(f), RINGS - 2);
  const k = f - i;
  return radii[i] * (1 - k) + radii[i + 1] * k;
}

// 윤곽(좌우 끝) 근처인가: 높이 y 에서 |s| 가 반지름보다 안쪽 inside ~ 바깥쪽 outside 이내.
// 입구 윗단은 입술이 위로 솟아 있어 y 도 outside 만큼 위까지 허용한다.
export function isNearEdge(radii, y, s, inside, outside, built = RINGS) {
  if (y < 0 || y > topY(built) + outside) return false;
  const d = Math.abs(s) - radiusAt(radii, y);
  return d >= -inside && d <= outside;
}

export function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

// ── 변형 ────────────────────────────────────────────────────────
// 높이 yGrab 을 잡았을 때 고리마다 손가락 이동을 따라가는 비율(0~1): 브러시(가우시안) × 굳기.
// 변형 계산과 화면의 변형 영역 표시가 같은 값을 쓴다.
// sigma 를 주면 그 범위로 퍼진다(다듬기는 SMOOTH_SIGMA).
export function deformWeights(yGrab, built = RINGS, soft = null, sigma = BRUSH_SIGMA) {
  const w = new Float32Array(RINGS);
  for (let i = 0; i < built; i++) {
    w[i] = (soft ? soft[i] : 1) * Math.exp(-((ringY(i) - yGrab) ** 2) / (2 * sigma ** 2));
  }
  return w;
}

function softMove(m, room) {
  if (room <= 1e-6) return 0;
  const k = room / 2;
  return m <= k ? m : k + (room - k) * (1 - Math.exp(-(m - k) / (room - k)));
}

// 잡은 높이를 중심으로 가우시안 가중치만큼 둘레 전체(축대칭)의 반지름을 바꾼다.
// 항상 드래그 시작 형태(base)를 기준으로 계산하므로 누적 오차나 튐이 없다.
// 한계(범위·구멍 간격)에 닿은 고리만 따로 멈추고, 나머지 고리는 계속 움직인다.
// 쌓은 고리(built 개)만 바뀐다. soft(softness 결과)를 주면 고리마다 그만큼 변형량을 줄인다(없으면 모두 1).
// 반환값: 잡은 높이 근처가 막혔을 때의 이유('range' | 'holes') 또는 null
export function deformProfile(base, holes, yGrab, delta, out, built = RINGS, soft = null) {
  const w = deformWeights(yGrab, built, soft);
  const minR = holeMinRadii(base, holes);
  const apply = (k) => {
    for (let i = 0; i < built; i++) {
      const m = delta * k * w[i];
      // 이미 한계를 넘은 고리를 억지로 밀지 않는다.
      const lower = Math.min(base[i], Math.max(R_MIN, minR[i]));
      const room = m < 0 ? base[i] - lower : R_MAX - base[i];
      // 여유의 절반까지는 손가락을 그대로 따르고, 그 뒤로는 한계에 점근한다(기울기가 이어져 각지지 않는다).
      out[i] = base[i] + Math.sign(m) * softMove(Math.abs(m), room);
    }
    out.fill(out[built - 1], built); // 아직 쌓지 않은 고리는 입구 반지름을 따른다.
  };
  apply(1);
  if (holes.length > 1 && !holesFit(out, holes)) {
    // 마지막 안전장치: 구멍끼리 겹치기 직전까지 변형량 전체를 줄인다.
    let a = 0;
    let b = 1;
    for (let n = 0; n < 12; n++) {
      const m = (a + b) / 2;
      apply(m);
      if (holesFit(out, holes)) a = m;
      else b = m;
    }
    apply(a);
    return 'holes';
  }
  // 잡은 높이에 가장 가까운 고리의 여유보다 원하는 이동이 크면 그 한계를 알린다.
  const gi = THREE.MathUtils.clamp(Math.round((yGrab / HEIGHT) * (RINGS - 1)), 0, RINGS - 1);
  const m = delta * w[gi];
  if (m < 0) {
    const lower = Math.min(base[gi], Math.max(R_MIN, minR[gi]));
    if (-m > base[gi] - lower) return minR[gi] > R_MIN ? 'holes' : 'range';
  } else if (m > R_MAX - base[gi]) return 'range';
  return null;
}

// 다듬기: 높이 y 근처(좁은 가우시안)의 고리를 위아래 이웃의 평균 쪽으로 옮겨 각진 곳을 펴 준다(제자리에서 바꾼다).
// 맨 아래와 입구 고리는 그대로 둔다. 구멍 간격 때문에 더 줄일 수 없는 고리는 거기서 멈춘다.
// 반환값: 구멍끼리 붙을 것 같아 이번 다듬기를 취소했으면 'holes', 아니면 null
export function smoothProfile(radii, holes, y, built = RINGS) {
  const w = deformWeights(y, built, null, SMOOTH_SIGMA);
  const minR = holeMinRadii(radii, holes);
  const prev = radii.slice();
  for (let i = 1; i < built - 1; i++) {
    const target = prev[i] + SMOOTH_RATE * w[i] * ((prev[i - 1] + prev[i + 1]) / 2 - prev[i]);
    radii[i] = Math.max(target, Math.min(prev[i], Math.max(R_MIN, minR[i])));
  }
  radii.fill(radii[built - 1], built);
  if (holes.length > 1 && !holesFit(radii, holes)) {
    radii.set(prev);
    return 'holes';
  }
  return null;
}

// 고리마다 구멍 간격을 지키는 데 필요한 최소 반지름(제약 없으면 0).
// 두 구멍이 같은 높이대에 있으면 둘레 방향 거리가 충분해야 하므로 반지름이 너무 작아지면 안 된다.
export function holeMinRadii(radii, holes) {
  const minR = new Float32Array(RINGS);
  for (let i = 0; i < holes.length; i++) {
    for (let j = i + 1; j < holes.length; j++) {
      const a = holes[i];
      const b = holes[j];
      const reach = a.rho + b.rho + HOLE_GAP;
      const dy = Math.abs(a.y - b.y);
      if (dy >= reach) continue;
      const dt = Math.abs(wrapAngle(a.theta - b.theta));
      const need = dt > 1e-6 ? Math.sqrt(reach * reach - dy * dy) / dt : Infinity;
      const pad = Math.max(a.rho, b.rho);
      const y0 = Math.min(a.y, b.y) - pad;
      const y1 = Math.max(a.y, b.y) + pad;
      for (let k = 0; k < RINGS; k++) {
        const d = Math.max(y0 - ringY(k), ringY(k) - y1, 0); // 구역 밖이면 멀어질수록 제한을 줄인다
        const t = Math.max(0, 1 - d / HOLE_TAPER);
        minR[k] = Math.max(minR[k], need * t * t * (3 - 2 * t)); // 매끈한 곡선: 구역 가장자리에 꺾임이 생기지 않는다
      }
    }
  }
  return minR;
}

// ── 구멍 ────────────────────────────────────────────────────────
// 구멍 = { y, theta, rho, size }. 표면 좌표(높이, 각도)에 붙어 있어 변형을 따라 움직인다.
// 거리 = (각도 차 × 구멍 높이의 반지름, 높이 차). 셰이더·절단면·판정이 모두 이 정의를 쓴다.
function holeDistance(hole, R, y, theta) {
  return Math.hypot(wrapAngle(theta - hole.theta) * R, y - hole.y);
}

// a 의 경계를 간격만큼 넓혀 점을 찍고 b 안에 들어가는지 본다.
function edgeTouches(a, Ra, b, Rb) {
  const r = a.rho + HOLE_GAP;
  for (let k = 0; k < EDGE_STEPS; k++) {
    const p = (k / EDGE_STEPS) * Math.PI * 2;
    if (holeDistance(b, Rb, a.y + r * Math.sin(p), a.theta + (r * Math.cos(p)) / Ra) < b.rho) return true;
  }
  return holeDistance(b, Rb, a.y, a.theta) < b.rho;
}

function holesOverlap(radii, a, b) {
  if (Math.abs(a.y - b.y) > a.rho + b.rho + HOLE_GAP) return false;
  const Ra = radiusAt(radii, a.y);
  const Rb = radiusAt(radii, b.y);
  return edgeTouches(a, Ra, b, Rb) || edgeTouches(b, Rb, a, Ra);
}

function holesFit(radii, holes) {
  for (let i = 0; i < holes.length; i++) {
    for (let j = i + 1; j < holes.length; j++) {
      if (holesOverlap(radii, holes[i], holes[j])) return false;
    }
  }
  return true;
}

// 새 구멍을 뚫을 수 없으면 이유를, 가능하면 null 을 돌려준다.
export function checkNewHole(radii, holes, hole, built = RINGS) {
  if (holes.some((h) => holeDistance(h, radiusAt(radii, h.y), hole.y, hole.theta) < h.rho)) return 'inside';
  if (holes.length >= MAX_HOLES) return 'full';
  if (hole.y - hole.rho < HOLE_Y_MIN || hole.y + hole.rho > topY(built) - HOLE_TOP_GAP) return 'edge';
  if (holes.some((h) => holesOverlap(radii, h, hole))) return 'overlap';
  return null;
}

// 뚫어야 할 구멍 자리: 높이 y 의 둘레를 같은 간격으로 나눈 자리(간격 SLOT_GAP 이상, 최대 MAX_HOLES 개).
// 자리끼리 충분히 떨어져 있어 모두 뚫어도 겹치지 않는다.
export function holeSlots(radii, y, rho) {
  const n = Math.min(MAX_HOLES, Math.floor((2 * Math.PI * radiusAt(radii, y)) / (2 * rho + SLOT_GAP)));
  return Array.from({ length: n }, (_, k) => ({ y, theta: wrapAngle((k / n) * Math.PI * 2), rho }));
}

// 레이캐스트로 맞힌 점이 옆벽(바깥 또는 안쪽)이면 표면 좌표와 면을 돌려준다.
export function wallAt(radii, p, built = RINGS) {
  if (p.y < FLOOR + 0.04 || p.y > topY(built)) return null;
  const R = radiusAt(radii, p.y);
  const d = Math.hypot(p.x, p.z);
  const inner = Math.abs(d - (R - WALL)) < Math.abs(d - R);
  if (Math.abs(d - (inner ? R - WALL : R)) > WALL * 0.6) return null;
  return { y: p.y, theta: Math.atan2(p.z, p.x), inner };
}

// ── 메시 ────────────────────────────────────────────────────────
const COS = new Float32Array(SEGMENTS + 1);
const SIN = new Float32Array(SEGMENTS + 1);
for (let j = 0; j <= SEGMENTS; j++) {
  COS[j] = Math.cos((j / SEGMENTS) * Math.PI * 2);
  SIN[j] = Math.sin((j / SEGMENTS) * Math.PI * 2);
}

// 닫힌 단면: 바닥 중심 → 바깥 바닥 → 바깥 벽 → 둥근 입술 → 안쪽 벽 → 안쪽 바닥 중심.
// 이 순서로 돌면 (dy, -dx) 가 항상 표면 바깥(안쪽 벽은 빈 공간 쪽)을 향한다.
// 아직 쌓지 않은 고리는 지금 입구 높이(top)에 겹쳐 두어 보이지 않게 한다(정점 수는 늘 같다).
const PX = new Float32Array(PROFILE_LEN);
const PY = new Float32Array(PROFILE_LEN);
function fillProfile(radii, built) {
  const topH = topY(built);
  let n = 0;
  const put = (x, y) => {
    PX[n] = x;
    PY[n] = y;
    n++;
  };
  put(0, 0);
  put(Math.max(radii[0] - 0.04, 0.05), 0);
  for (let i = 1; i < RINGS; i++) put(radii[i], Math.min(ringY(i), topH));
  const top = radii[built - 1];
  for (let k = 1; k < LIP_STEPS; k++) {
    const a = (k / LIP_STEPS) * Math.PI;
    put(top - WALL / 2 + (WALL / 2) * Math.cos(a), topH + (WALL / 2) * Math.sin(a));
  }
  for (let i = RINGS - 1; i >= INNER_FROM; i--) put(radii[i] - WALL, Math.min(ringY(i), topH));
  put(Math.max(Math.min(radiusAt(radii, FLOOR), radii[INNER_FROM]) - WALL - 0.04, 0.02), FLOOR);
  put(0, FLOOR);
}

// 안쪽은 깊을수록 어둡게(빛이 덜 드는 효과를 미리 구워 둔다). 깊이는 지금 입구 높이 기준.
const INNER_START = 2 + (RINGS - 1) + (LIP_STEPS - 1);
function shadeAt(k, built) {
  if (k < INNER_START) return 1;
  if (k >= PROFILE_LEN - 2) return 0.28;
  const topH = topY(built);
  const y = Math.min(ringY(RINGS - 1 - (k - INNER_START)), topH);
  return 0.3 + 0.42 * ((y - FLOOR) / (topH - FLOOR));
}

// 겹쳐 둔 점을 건너뛰고 앞뒤로 다른 점을 찾는다(법선이 0 이 되지 않게).
function distinct(k, dir) {
  let j = k + dir;
  while (j > 0 && j < PROFILE_LEN - 1 && PX[j] === PX[k] && PY[j] === PY[k]) j += dir;
  return THREE.MathUtils.clamp(j, 0, PROFILE_LEN - 1);
}

function createClayMaterial(holeUniforms, holeCount, patternMap) {
  const material = new THREE.MeshStandardMaterial({ color: 0xb8714a, roughness: 0.88, metalness: 0 });
  // 구멍 가장자리의 반투명 alpha 를 MSAA 샘플 커버리지로 바꿔 계단 현상을 줄인다.
  material.alphaToCoverage = true;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHoles = { value: holeUniforms };
    shader.uniforms.uHoleCount = holeCount;
    shader.uniforms.uPattern = { value: patternMap };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float shade;\nvarying float vShade;\nvarying vec3 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = shade;\nvLocal = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec4 uHoles[${MAX_HOLES}]; // (높이, 각도, 반지름, 구멍 높이의 바깥 반지름)
uniform int uHoleCount;
uniform sampler2D uPattern; // 무늬 홈 깊이(펼친 바깥 벽)
varying float vShade;
varying vec3 vLocal;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float carve = 0.0;
{
  float theta = atan(vLocal.z, vLocal.x);
  float open = 1.0;
  for (int i = 0; i < ${MAX_HOLES}; i++) {
    if (i >= uHoleCount) break;
    vec4 h = uHoles[i];
    float dt = theta - h.y;
    dt = atan(sin(dt), cos(dt));
    float d = length(vec2(dt * h.w, vLocal.y - h.x));
    float aa = fwidth(d) + 1e-4;
    open = min(open, smoothstep(h.z - aa, h.z + aa, d));
  }
  if (open < 0.02) discard;
  diffuseColor.a *= open;
  // 무늬는 바깥 벽에만. 화면 미분을 쓰므로 분기 없이 읽고 곱해서 거른다.
  float outer = step(0.99, vShade) * step(${(FLOOR + 0.04).toFixed(3)}, vLocal.y) * step(vLocal.y, ${HEIGHT.toFixed(3)});
  carve = texture2D(uPattern, vec2((theta + PI) / PI2, vLocal.y / ${HEIGHT.toFixed(3)})).r * outer;
  // 물레 자국처럼 보이는 가는 가로 결
  float lines = 0.965 + 0.035 * sin(vLocal.y * 150.0 + sin(theta * 3.0) * 1.5);
  diffuseColor.rgb *= vShade * lines * (1.0 - 0.35 * carve);
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  // 무늬 홈: 깊이 마스크의 기울기만큼 법선을 기울인다(범프 매핑). 화면 1px 의 표면 길이로 나눠 확대해도 같은 경사.
  vec3 px = dFdx(-vViewPosition);
  vec3 py = dFdy(-vViewPosition);
  vec3 sx = normalize(px);
  vec3 sy = normalize(py);
  vec2 dh = -${GROOVE_DEPTH.toFixed(4)} * vec2(dFdx(carve) / length(px), dFdy(carve) / length(py));
  vec3 r1 = cross(sy, normal);
  vec3 r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
}`,
      );
  };
  return material;
}

export class PotteryView {
  // patternTexture: 무늬 텍스처(patterns.js 의 PatternTexture)
  constructor(patternTexture) {
    this.patternTexture = patternTexture;
    this.foot = null;
    this.group = new THREE.Group();

    const count = PROFILE_LEN * (SEGMENTS + 1);
    const body = new THREE.BufferGeometry();
    body.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    body.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    body.setAttribute('shade', new THREE.BufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage));
    this.shadeBuilt = 0; // 그늘을 마지막으로 계산한 쌓은 고리 수
    const index = [];
    for (let k = 0; k < PROFILE_LEN - 1; k++) {
      for (let j = 0; j < SEGMENTS; j++) {
        const a = k * (SEGMENTS + 1) + j;
        const b = a + SEGMENTS + 1;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    body.setIndex(index);

    this.holeUniforms = Array.from({ length: MAX_HOLES }, () => new THREE.Vector4());
    this.holeCount = { value: 0 };
    this.mesh = new THREE.Mesh(body, createClayMaterial(this.holeUniforms, this.holeCount, patternTexture.texture));
    this.mesh.castShadow = true;
    this.group.add(this.mesh);

    // 구멍 절단면: 경계를 따라 바깥 벽과 안쪽 벽을 잇는 짧은 관. 벽 두께가 보이게 한다.
    const cutCount = MAX_HOLES * (EDGE_STEPS + 1) * 2;
    const cut = new THREE.BufferGeometry();
    cut.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cutCount * 3), 3).setUsage(THREE.DynamicDrawUsage));
    cut.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(cutCount * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const cutIndex = [];
    for (let h = 0; h < MAX_HOLES; h++) {
      for (let k = 0; k < EDGE_STEPS; k++) {
        const a = (h * (EDGE_STEPS + 1) + k) * 2;
        cutIndex.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    cut.setIndex(cutIndex);
    cut.setDrawRange(0, 0);
    this.cut = new THREE.Mesh(
      cut,
      new THREE.MeshStandardMaterial({ color: 0x8a4c2e, roughness: 0.95, side: THREE.DoubleSide }),
    );
    this.cut.frustumCulled = false;
    this.group.add(this.cut);
  }

  // 고정 굽다리(레벨 3): 본체 아래 y ∈ [-height, 0] 에 속이 빈 원뿔대를 둔다. null 이면 없앤다.
  // 편집 레이캐스트 대상(this.mesh)이 아니므로 눌러도 아무 일도 일어나지 않는다.
  setFoot(foot) {
    if (this.foot) {
      this.group.remove(this.foot);
      this.foot.geometry.dispose();
      this.foot.material.dispose();
      this.foot = null;
    }
    if (!foot) return;
    const points = footProfile(foot).map(([r, y]) => new THREE.Vector2(r, y));
    this.foot = new THREE.Mesh(
      new THREE.LatheGeometry(points, SEGMENTS),
      new THREE.MeshStandardMaterial({ color: 0xb8714a, roughness: 0.88, metalness: 0 }),
    );
    this.foot.castShadow = true;
    this.foot.receiveShadow = true;
    this.group.add(this.foot);
  }

  // patterns 를 주면 무늬 텍스처도 다시 그린다(변형 중 매 프레임에는 주지 않는다).
  // built: 쌓은 고리 수(그 위는 아직 없는 부분)
  update(radii, built, holes, patterns) {
    fillProfile(radii, built);
    const pos = this.mesh.geometry.attributes.position;
    const nor = this.mesh.geometry.attributes.normal;
    if (built !== this.shadeBuilt) {
      const shade = this.mesh.geometry.attributes.shade;
      for (let k = 0; k < PROFILE_LEN; k++) shade.array.fill(shadeAt(k, built), k * (SEGMENTS + 1), (k + 1) * (SEGMENTS + 1));
      shade.needsUpdate = true;
      this.shadeBuilt = built;
    }
    for (let k = 0; k < PROFILE_LEN; k++) {
      const prev = distinct(k, -1);
      const next = distinct(k, 1);
      const tx = PX[next] - PX[prev];
      const ty = PY[next] - PY[prev];
      const len = Math.hypot(tx, ty) || 1;
      const nx = ty / len;
      const ny = -tx / len;
      for (let j = 0; j <= SEGMENTS; j++) {
        const v = k * (SEGMENTS + 1) + j;
        pos.setXYZ(v, PX[k] * COS[j], PY[k], PX[k] * SIN[j]);
        nor.setXYZ(v, nx * COS[j], ny, nx * SIN[j]);
      }
    }
    pos.needsUpdate = true;
    nor.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();

    for (let i = 0; i < MAX_HOLES; i++) {
      const h = holes[i];
      if (h) this.holeUniforms[i].set(h.y, h.theta, h.rho, radiusAt(radii, h.y));
    }
    this.holeCount.value = holes.length;
    this.updateCut(radii, holes);
    if (patterns) this.patternTexture.draw(radii, patterns);
  }

  updateCut(radii, holes) {
    const pos = this.cut.geometry.attributes.position;
    const nor = this.cut.geometry.attributes.normal;
    const EPS = 0.0015; // 둘레 분할로 생기는 미세한 틈을 덮도록 벽 밖으로 살짝 연장
    holes.forEach((h, hi) => {
      const R = radiusAt(radii, h.y);
      const rr = h.rho / Math.cos(Math.PI / EDGE_STEPS); // 외접 다각형: 셰이더 경계를 빈틈없이 덮는다
      for (let k = 0; k <= EDGE_STEPS; k++) {
        const p = (k / EDGE_STEPS) * Math.PI * 2;
        const y = h.y + rr * Math.sin(p);
        const th = h.theta + (rr * Math.cos(p)) / R;
        const r = radiusAt(radii, y);
        const c = Math.cos(th);
        const s = Math.sin(th);
        const v = (hi * (EDGE_STEPS + 1) + k) * 2;
        pos.setXYZ(v, (r + EPS) * c, y, (r + EPS) * s);
        pos.setXYZ(v + 1, (r - WALL - EPS) * c, y, (r - WALL - EPS) * s);
        // 구멍 중심을 향하는 법선
        const nx = Math.cos(p) * s;
        const ny = -Math.sin(p);
        const nz = -Math.cos(p) * c;
        nor.setXYZ(v, nx, ny, nz);
        nor.setXYZ(v + 1, nx, ny, nz);
      }
    });
    pos.needsUpdate = true;
    nor.needsUpdate = true;
    this.cut.geometry.setDrawRange(0, holes.length * EDGE_STEPS * 6);
  }
}

// ── 편집 표시(잡은 높이 띠, 구멍 미리보기) ──────────────────────
function ribbon(count, color, opacity) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const index = [];
  for (let k = 0; k < count - 1; k++) index.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2);
  g.setIndex(index);
  const mesh = new THREE.Mesh(
    g,
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
  );
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 1;
  return mesh;
}

const AREA_ALPHA = 0.85; // 가장 세게 바뀌는 곳의 불투명도
const AREA_GAMMA = 0.6; // 1보다 작으면 약하게 바뀌는 곳도 희미하게 보인다(굳은 곳을 잡아도 표시가 남게)
const AREA_COLOR = new THREE.Color(0xfff0c8); // 잡을 수 있는 곳
const AREA_LOCKED_COLOR = new THREE.Color(0xec9a86); // 잡을 수 없는 곳(굳은 아래쪽): 옅은 붉은색

function areaShell() {
  const count = RINGS * (SEGMENTS + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage));
  const index = [];
  for (let i = 0; i < RINGS - 1; i++) {
    for (let j = 0; j < SEGMENTS; j++) {
      const a = i * (SEGMENTS + 1) + j;
      const b = a + SEGMENTS + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  g.setIndex(index);
  const mesh = new THREE.Mesh(
    g,
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
  );
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 1;
  return mesh;
}

// 표면 위 원판(fill: 중심~경계)과 테두리(ring)를 구멍 자리에 맞춰 놓는다. inner 면 안쪽 벽 위.
function placeDisc(radii, hole, fillMesh, ringMesh, inner) {
  const R = radiusAt(radii, hole.y);
  const fill = fillMesh.geometry.attributes.position;
  const ring = ringMesh.geometry.attributes.position;
  const at = (attr, v, rho, p) => {
    const y = hole.y + rho * Math.sin(p);
    const th = hole.theta + (rho * Math.cos(p)) / R;
    const r = radiusAt(radii, y) + (inner ? -WALL - 0.006 : 0.006);
    attr.setXYZ(v, r * Math.cos(th), y, r * Math.sin(th));
  };
  for (let k = 0; k <= EDGE_STEPS; k++) {
    const p = (k / EDGE_STEPS) * Math.PI * 2;
    at(fill, 2 * k, 0, p);
    at(fill, 2 * k + 1, hole.rho, p);
    at(ring, 2 * k, hole.rho, p);
    at(ring, 2 * k + 1, hole.rho + 0.014, p);
  }
  fill.needsUpdate = true;
  ring.needsUpdate = true;
}

export class SurfaceMarks {
  constructor() {
    this.group = new THREE.Group();
    this.area = areaShell();
    this.holeFill = ribbon(EDGE_STEPS + 1, 0x2a1a10, 0.55);
    this.holeRing = ribbon(EDGE_STEPS + 1, 0xfff3d6, 0.95);
    // 구멍 자리 표시(희미한 원). 미리보기·변형 표시와 따로 켜고 끈다.
    this.slots = Array.from({ length: MAX_HOLES }, () => [ribbon(EDGE_STEPS + 1, 0x3a2214, 0.2), ribbon(EDGE_STEPS + 1, 0xfff3d6, 0.35)]);
    this.group.add(...this.slots.flat(), this.area, this.holeFill, this.holeRing);
  }

  // 구멍 자리마다 희미한 원을 그린다. 이미 구멍이 있는 자리는 표시하지 않는다.
  showSlots(radii, slots, holes) {
    this.slots.forEach(([fill, ring], i) => {
      const slot = slots[i];
      const taken = slot && holes.some((h) => holeDistance(h, radiusAt(radii, h.y), slot.y, slot.theta) < h.rho + slot.rho);
      fill.visible = ring.visible = Boolean(slot) && !taken;
      if (fill.visible) placeDisc(radii, slot, fill, ring, false);
    });
  }

  hideSlots() {
    for (const [fill, ring] of this.slots) fill.visible = ring.visible = false;
  }

  // 변형 영역: 바깥 벽을 덮는 얇은 껍질. 고리마다 변형 세기(deformWeights)만큼 진하게 칠한다.
  // locked: 잡을 수 없는 곳이면 붉게 칠한다.
  showArea(radii, weights, built, locked = false) {
    const top = topY(built);
    const pos = this.area.geometry.attributes.position;
    const col = this.area.geometry.attributes.color;
    const c = locked ? AREA_LOCKED_COLOR : AREA_COLOR;
    for (let i = 0; i < RINGS; i++) {
      const r = radii[i] + 0.008;
      const y = Math.min(ringY(i), top);
      const a = AREA_ALPHA * weights[i] ** AREA_GAMMA;
      for (let j = 0; j <= SEGMENTS; j++) {
        const v = i * (SEGMENTS + 1) + j;
        pos.setXYZ(v, r * COS[j], y, r * SIN[j]);
        col.setXYZW(v, c.r, c.g, c.b, a);
      }
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.area.visible = true;
  }

  // inner: 안쪽 벽을 눌렀으면 미리보기를 안쪽 면 위에 그린다.
  showHole(radii, hole, ok, inner) {
    placeDisc(radii, hole, this.holeFill, this.holeRing, inner);
    this.holeRing.material.color.set(ok ? 0xfff3d6 : 0xe0483a);
    this.holeFill.material.color.set(ok ? 0x2a1a10 : 0xc0392b);
    this.holeFill.material.opacity = ok ? 0.55 : 0.3;
    this.holeFill.visible = true;
    this.holeRing.visible = true;
  }

  hide() {
    this.area.visible = false;
    this.holeFill.visible = false;
    this.holeRing.visible = false;
  }
}
