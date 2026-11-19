import * as THREE from 'three';

// 도자기 모델: 높이별 바깥 반지름(radii)과 구멍 목록(holes)만 상태로 가진다(순수 계산, 화면과 무관).
// 메시·셰이더는 render/ 가 이 상태에서 매번 다시 계산하므로 변형·구멍·실행 취소가 서로를 깨뜨리지 않는다.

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

const BRUSH_SIGMA = 0.24; // 변형이 퍼지는 높이 범위(가우시안 표준편차)
export const SMOOTH_SIGMA = 0.09; // 다듬기가 퍼지는 높이 범위(모양 도구보다 좁다)
const SMOOTH_RATE = 0.5; // 다듬기 한 번에 이웃 평균 쪽으로 옮겨 가는 비율(가장 센 곳 기준)
const HOLE_GAP = 0.03; // 구멍 사이 최소 간격
const HOLE_TAPER = 0.4; // 구멍 간격 제한이 구역 밖에서 서서히 사라지는 높이 범위
const HOLE_Y_MIN = FLOOR + 0.07; // 구멍 아래 끝이 내려갈 수 있는 높이
const HOLE_TOP_GAP = 0.05; // 구멍 위 끝과 지금 입구 사이 최소 간격
export const EDGE_STEPS = 32; // 구멍 경계 분할 수(판정·절단면·편집 표시가 함께 쓴다)
const SLOT_GAP = 0.25; // 구멍 자리 표시 사이 최소 간격(표면 거리)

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
export function holeDistance(hole, R, y, theta) {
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
