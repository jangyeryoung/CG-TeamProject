// 레벨 설명 화면의 '만들 토기' 그림. 레벨 데이터(core/goals.js)의 목표 모양(guide)으로 앞에서 본 토기를 그린다.
// 사진 대신 목표 모양을 그대로 그리므로, 아이가 만들어야 할 모양과 똑같다(레벨 조건을 고치면 그림도 따라 바뀐다).

const POT_H = 2.0; // 도자기 높이(월드 단위, goals.js 의 guide 와 같은 기준)
const RIM = 0.06; // 입술 두께(그림용)
const CLAY = { dark: '#6e3a22', mid: '#a9623c', light: '#cf9265', inner: '#4a2616' };

// 단면: 아래에서 위로 [높이, 바깥 반지름]. 두 부분 레벨(제기형 토기)은 받침 기둥 위에 접시를 쌓는다.
function profileOf(level) {
  const pts = [];
  const add = (guide, y0, h) => guide.forEach((r, i) => pts.push([y0 + (h * i) / (guide.length - 1), r]));
  if (level.parts) {
    let y = 0;
    level.parts.forEach((p, i) => {
      const h = (POT_H * (p.rings - 1)) / 63;
      const guide = i === 0 ? p.guide : p.guide.slice(1); // 이음매의 같은 점은 한 번만
      add(guide, i === 0 ? y : y + h / (p.guide.length - 1), i === 0 ? h : h - h / (p.guide.length - 1));
      y += h;
    });
  } else add(level.guide, 0, POT_H);
  return pts;
}

// 매끄러운 곡선으로 점들을 잇는다(가운데 점을 제어점으로 쓰는 2차 곡선).
function smoothThrough(ctx, pts) {
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[i + 1];
    ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0], last[1]);
}

// box 안 가운데에 토기를 그린다. 아래에 label 글을 쓸 자리를 남긴다(label 은 부른 쪽이 그린다).
export function drawPotFigure(ctx, level, box) {
  const prof = profileOf(level);
  const maxR = Math.max(...prof.map(([, r]) => r));
  const k = Math.min((box.w * 0.82) / (2 * maxR), (box.h * 0.86) / (POT_H + 0.5));
  const cx = box.x + box.w / 2;
  const base = box.y + box.h * 0.5 + (POT_H * k) / 2;
  const X = (r, side) => cx + side * r * k;
  const Y = (y) => base - y * k;
  const topR = prof[prof.length - 1][1];
  const rimY = Y(POT_H);
  const rimRy = topR * k * 0.2;

  ctx.save();
  // 바닥 그림자
  ctx.fillStyle = 'rgba(60, 30, 15, 0.22)';
  ctx.beginPath();
  ctx.ellipse(cx, base + 2, prof[0][1] * k * 1.35, prof[0][1] * k * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  // 몸통: 왼쪽 윤곽을 내려가며 → 바닥 → 오른쪽 윤곽을 올라가며. 입구는 타원의 앞쪽 반으로 닫는다.
  const left = prof.map(([y, r]) => [X(r, -1), Y(y)]).reverse();
  const right = prof.map(([y, r]) => [X(r, 1), Y(y)]);
  ctx.beginPath();
  ctx.moveTo(left[0][0], left[0][1]);
  smoothThrough(ctx, left);
  ctx.ellipse(cx, base, prof[0][1] * k, prof[0][1] * k * 0.2, 0, Math.PI, 0, true); // 둥근 바닥(앞쪽)
  ctx.lineTo(right[0][0], right[0][1]);
  smoothThrough(ctx, right);
  ctx.ellipse(cx, rimY, topR * k, rimRy, 0, 0, Math.PI, false); // 입구 앞쪽 테두리
  ctx.closePath();
  const g = ctx.createLinearGradient(cx - maxR * k, 0, cx + maxR * k, 0);
  g.addColorStop(0, CLAY.dark);
  g.addColorStop(0.32, CLAY.light);
  g.addColorStop(0.62, CLAY.mid);
  g.addColorStop(1, CLAY.dark);
  ctx.fillStyle = g;
  ctx.fill();

  // 구멍(공렬토기): 입구 아래 높이에 앞쪽 반 바퀴만 보인다. 가장자리로 갈수록 납작하게.
  if (level.holes?.band) {
    const { from, to } = level.holes.band;
    const hy = POT_H * ((from + to) / 2);
    const r = prof.reduce((best, p) => (Math.abs(p[0] - hy) < Math.abs(best[0] - hy) ? p : best))[1];
    const hr = Math.max(3, k * 0.07);
    ctx.fillStyle = CLAY.inner;
    for (let j = -4; j <= 4; j++) {
      const a = j * 0.34;
      ctx.beginPath();
      ctx.ellipse(X(r * Math.sin(a), 1), Y(hy) + rimRy * 0.55 * Math.cos(a), hr * Math.cos(a), hr, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 입구: 바깥 테두리와 안쪽(어두운 속)
  ctx.beginPath();
  ctx.ellipse(cx, rimY, topR * k, rimRy, 0, 0, Math.PI * 2);
  ctx.fillStyle = CLAY.light;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(cx, rimY + RIM * k * 0.15, (topR - RIM) * k, rimRy * ((topR - RIM) / topR), 0, 0, Math.PI * 2);
  const ig = ctx.createLinearGradient(0, rimY - rimRy, 0, rimY + rimRy);
  ig.addColorStop(0, CLAY.inner);
  ig.addColorStop(1, CLAY.mid);
  ctx.fillStyle = ig;
  ctx.fill();
  ctx.restore();
  return { bottom: base + prof[0][1] * k * 0.3 };
}
