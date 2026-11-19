import { radiusAt, wrapAngle, HEIGHT } from './pottery.js';

// 무늬 획 데이터. 점은 표면 좌표(y, theta)라서 모양을 바꿔도 무늬가 표면을 따라간다.
// 획: { kind, points: Array<{ y, theta }> } — 만든 뒤에는 바꾸지 않는다.

export const PATTERN_KINDS = {
  free: { label: '자유롭게' },
  hatch: { label: '빗금' },
  dots: { label: '점선' },
};

const MIN_GAP = 0.015; // 이보다 가까운 점은 건너뛴다(표면 거리)
const MAX_POINTS = 400; // 획 하나의 최대 점 수

// 마지막 점에서 표면 거리(구멍과 같은 정의)가 충분히 멀 때만 점을 더한다.
export function appendPoint(radii, stroke, y, theta) {
  const pts = stroke.points;
  if (pts.length >= MAX_POINTS) return false;
  const last = pts.at(-1);
  if (last) {
    const d = Math.hypot(wrapAngle(theta - last.theta) * radiusAt(radii, y), y - last.y);
    if (d < MIN_GAP) return false;
  }
  pts.push({ y, theta });
  return true;
}

// 도자기 밖에 있는 동안은 null 이 들어온다. 그 자리에서 획을 나눈다.
export function splitStroke(points) {
  const parts = [];
  let cur = [];
  for (const p of points) {
    if (p) cur.push(p);
    else if (cur.length) {
      parts.push(cur);
      cur = [];
    }
  }
  if (cur.length) parts.push(cur);
  return parts;
}
// ── 무늬 텍스처 좌표 ───────────────────────────────────────────
// 펼친 바깥 벽: u = (θ+π)/2π, v = y/HEIGHT. 그리기는 render/pattern-texture.js 가 한다.
export const TEX_W = 1024;
export const TEX_H = 512;

export function texCoord(y, theta) {
  return { x: ((theta + Math.PI) / (2 * Math.PI)) * TEX_W, y: (1 - y / HEIGHT) * TEX_H };
}

// 가로 x0~x1(px)에 그릴 그림이 이음매를 넘으면 반대쪽에도 그릴 이동량을 더한다.
export function seamShifts(x0, x1) {
  const shifts = [0];
  if (x0 < 0) shifts.push(TEX_W);
  if (x1 > TEX_W) shifts.push(-TEX_W);
  return shifts;
}

// a→b 구간을 따라 gap 간격으로 표시 위치를 찍는다. next: a 에서 첫 표시까지 거리.
// angle 은 펼친 표면(둘레 길이, 높이)에서의 진행 방향. 반환 next 는 다음 구간으로 넘길 거리.
export function walkMarks(radii, a, b, next, gap) {
  const dt = wrapAngle(b.theta - a.theta);
  const dx = dt * radiusAt(radii, (a.y + b.y) / 2);
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  const marks = [];
  let d = next;
  for (; d <= len; d += gap) {
    const t = d / len;
    marks.push({ y: a.y + dy * t, theta: wrapAngle(a.theta + dt * t), angle });
  }
  return { marks, next: d - len };
}
