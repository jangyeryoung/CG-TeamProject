import * as THREE from 'three';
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

// ── 무늬 텍스처 ────────────────────────────────────────────────
// 펼친 바깥 벽: u = (θ+π)/2π, v = y/HEIGHT. 값(0~1)은 홈 깊이이고 셰이더가 색과 법선에 쓴다.
const TEX_W = 1024;
const TEX_H = 512;
const LINE_W = 0.022; // 홈 폭(자유 선, 빗금)
const HATCH_GAP = 0.06;
const HATCH_LEN = 0.07;
const HATCH_TILT = Math.PI / 4; // 진행 방향에서 기울인 각
const DOT_GAP = 0.05;
const DOT_R = 0.012;
// 홈 단면(폭 비율, 깊이): 가장자리는 얕고 가운데는 깊다. 'lighten'(최댓값)으로 겹치므로 덧그려도 결과가 같다.
const PROFILE = [
  [1, 0.45],
  [0.66, 0.75],
  [0.33, 1],
];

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

export class PatternTexture {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = TEX_W;
    this.canvas.height = TEX_H;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.wrapS = THREE.RepeatWrapping; // 이음매에서도 선형 보간이 이어지게
    this.texture.generateMipmaps = false;
    this.texture.minFilter = THREE.LinearFilter;
    this.live = null; // 그리는 중인 획과 이미 그린 점 수
    // 전체 다시 그리기 전에 덧그려도 같게 보이도록 처음부터 지정해 둔다.
    this.ctx.globalCompositeOperation = 'lighten';
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
  }

  // live 가 없으면 strokes 전체를 다시 그린다. 있으면 그 획에서 아직 안 그린 점만 덧그린다.
  draw(radii, strokes, live) {
    if (live) {
      if (this.live?.stroke !== live) this.live = { stroke: live, done: 0, walk: { next: 0 } };
      this.drawPoints(radii, live.kind, live.points, this.live.done, this.live.walk);
      this.live.done = live.points.length;
    } else {
      this.live = null;
      const { ctx } = this;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, TEX_W, TEX_H);
      ctx.globalCompositeOperation = 'lighten';
      ctx.lineCap = 'round';
      for (const s of strokes) {
        this.drawPoints(radii, s.kind, s.points, 0, { next: 0 });
        // 점 하나뿐인 빗금은 진행 방향이 없으므로 가로 방향으로 하나 새긴다.
        if (s.kind === 'hatch' && s.points.length === 1) this.mark(radii, 'hatch', { ...s.points[0], angle: 0 });
      }
    }
    this.texture.needsUpdate = true;
  }

  // points[from..] 을 그린다(null 은 끊긴 자리). walk.next: 다음 점선·빗금 표시까지 남은 거리.
  drawPoints(radii, kind, points, from, walk) {
    for (let i = from; i < points.length; i++) {
      const p = points[i];
      const prev = points[i - 1];
      if (!p) continue;
      if (!prev) {
        // 새 구간의 시작: 빗금은 진행 방향을 알 때까지 기다린다.
        walk.next = 0;
        if (kind !== 'hatch') this.mark(radii, kind, p);
      } else if (kind === 'free') {
        const R = radiusAt(radii, prev.y);
        this.groove(prev, R, 0, 0, wrapAngle(p.theta - prev.theta) * R, p.y - prev.y, LINE_W / 2);
      } else {
        const r = walkMarks(radii, prev, p, walk.next, kind === 'dots' ? DOT_GAP : HATCH_GAP);
        for (const m of r.marks) this.mark(radii, kind, m);
        walk.next = r.next;
      }
    }
  }

  // 한 자리의 표시: 자유 선은 둥근 점, 점선은 점, 빗금은 진행 방향(m.angle)에서 기울인 짧은 홈.
  mark(radii, kind, m) {
    const R = radiusAt(radii, m.y);
    if (kind === 'hatch') {
      const a = m.angle + HATCH_TILT;
      const hx = (Math.cos(a) * HATCH_LEN) / 2;
      const hy = (Math.sin(a) * HATCH_LEN) / 2;
      this.groove(m, R, -hx, -hy, hx, hy, LINE_W / 2);
    } else this.groove(m, R, 0, 0, 0, 0, kind === 'dots' ? DOT_R : LINE_W / 2);
  }

  // p 를 원점으로 한 펼친 표면 좌표(둘레 길이, 높이)에서 (x0,y0)→(x1,y1) 를 반지름 r 의 둥근 홈으로 새긴다.
  // R(p 높이의 반지름)로 둘레 길이를 텍스처 가로로 바꾸므로 홈 폭이 도자기 위에서 고르게 보인다.
  groove(p, R, x0, y0, x1, y1, r) {
    const { ctx } = this;
    const kx = TEX_W / (2 * Math.PI * R);
    const ky = TEX_H / HEIGHT;
    const c = texCoord(p.y, p.theta);
    const dot = x0 === x1 && y0 === y1;
    for (const shift of seamShifts(c.x + (Math.min(x0, x1) - r) * kx, c.x + (Math.max(x0, x1) + r) * kx)) {
      ctx.setTransform(kx, 0, 0, -ky, c.x + shift, c.y);
      for (const [k, v] of PROFILE) {
        const g = Math.round(v * 255);
        ctx.fillStyle = ctx.strokeStyle = `rgb(${g}, ${g}, ${g})`;
        ctx.beginPath();
        if (dot) {
          ctx.arc(x0, y0, r * k, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.lineWidth = 2 * r * k;
          ctx.stroke();
        }
      }
    }
  }
}
