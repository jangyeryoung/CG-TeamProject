import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../src/pottery.js';

const hole = (y, theta, size = 'medium') => ({ y, theta, rho: P.HOLE_SIZES[size].rho, size });

test('변형: 변형량 0이면 형태 그대로', () => {
  const base = P.createInitialRadii();
  const out = new Float32Array(P.RINGS);
  P.deformProfile(base, [], 1.0, 0, out);
  assert.ok(out.every((v, i) => v === base[i]));
});

test('변형: 잡은 높이가 거의 그대로 0.2 이동, 먼 바닥은 영향 적음', () => {
  const base = P.createInitialRadii();
  const out = new Float32Array(P.RINGS);
  P.deformProfile(base, [], 1.0, 0.2, out);
  const g = Math.round((1.0 / P.HEIGHT) * (P.RINGS - 1));
  assert.ok(Math.abs(out[g] - base[g] - 0.2) < 0.01);
  assert.ok(out[0] - base[0] < 0.01 && out[0] - base[0] >= 0);
});

test('변형: 인접 고리 변화량 차가 작음(부드러움)', () => {
  const base = P.createInitialRadii();
  const out = new Float32Array(P.RINGS);
  P.deformProfile(base, [], 1.0, 0.2, out);
  let maxJump = 0;
  for (let i = 1; i < P.RINGS; i++) {
    maxJump = Math.max(maxJump, Math.abs(out[i] - base[i] - (out[i - 1] - base[i - 1])));
  }
  assert.ok(maxJump < 0.03, `maxJump ${maxJump}`);
});

test('변형: 최소·최대 반지름 유지', () => {
  const base = P.createInitialRadii();
  const out = new Float32Array(P.RINGS);
  const lim = P.deformProfile(base, [], 1.0, -5, out);
  assert.equal(lim, 'range');
  assert.ok(Math.min(...out) >= P.R_MIN - 1e-6);
  P.deformProfile(base, [], 1.0, 5, out);
  assert.ok(Math.max(...out) <= P.R_MAX + 1e-6);
});

test('변형: 기준 형태(base)는 바뀌지 않음', () => {
  const base = P.createInitialRadii();
  const out = new Float32Array(P.RINGS);
  P.deformProfile(base, [], 1.0, -5, out);
  const fresh = P.createInitialRadii();
  assert.ok(base.every((v, i) => v === fresh[i]));
});

test('구멍: 빈 도자기에 가능, 같은 곳은 inside, 겹치면 overlap', () => {
  const r = P.createInitialRadii();
  const a = hole(1.0, 0);
  assert.equal(P.checkNewHole(r, [], a), null);
  assert.equal(P.checkNewHole(r, [a], hole(1.0, 0.01)), 'inside');
  assert.equal(P.checkNewHole(r, [a], hole(1.0, 0.2)), 'overlap');
  assert.equal(P.checkNewHole(r, [a], hole(1.0, 0.5)), null);
});

test('구멍: 반대편(θ+π)은 별개', () => {
  const r = P.createInitialRadii();
  assert.equal(P.checkNewHole(r, [hole(1.0, 0)], hole(1.0, Math.PI)), null);
});

test('구멍: θ=±π 경계를 넘는 겹침 감지', () => {
  const r = P.createInitialRadii();
  const w1 = hole(1.0, Math.PI - 0.02);
  assert.notEqual(P.checkNewHole(r, [w1], hole(1.0, -Math.PI + 0.02)), null);
});

test('구멍: 바닥·입구 근처는 edge', () => {
  const r = P.createInitialRadii();
  assert.equal(P.checkNewHole(r, [], hole(0.15, 0)), 'edge');
  assert.equal(P.checkNewHole(r, [], hole(1.97, 0)), 'edge');
});

test('구멍: 최대 개수 초과 거부', () => {
  const r = P.createInitialRadii();
  const many = Array.from({ length: P.MAX_HOLES }, (_, i) =>
    hole(0.4 + (i % 4) * 0.35, Math.floor(i / 4) * 2));
  assert.ok(
    P.checkNewHole(r, many, hole(1.9 - 0.2, 1)) === 'full' ||
      P.checkNewHole(r, many, hole(1.7, 1)) !== null,
  );
});

test('구멍이 있을 때 좁히면 holes 로 제한되고 구멍은 겹치지 않음', () => {
  const r = P.createInitialRadii();
  const b1 = hole(1.0, 0);
  const b2 = hole(1.0, 0.4);
  assert.equal(P.checkNewHole(r, [b1], b2), null);
  const out = new Float32Array(P.RINGS);
  const lim = P.deformProfile(r, [b1, b2], 1.0, -0.4, out);
  assert.equal(lim, 'holes');
  assert.equal(P.checkNewHole(out, [b1], b2), null);
  assert.ok(P.radiusAt(out, 1.0) < P.radiusAt(r, 1.0) - 0.05);
});

test('목이 최소 굵기여도 바로 아래 어깨는 좁혀진다', () => {
  const base = P.createInitialRadii();
  for (let i = 50; i < P.RINGS; i++) base[i] = P.R_MIN;
  const out = new Float32Array(P.RINGS);
  P.deformProfile(base, [], P.ringY(42), -0.2, out);
  assert.ok(out[42] < base[42] - 0.15);
  assert.ok(Math.min(...out) >= P.R_MIN - 1e-6);
});

test('변형이 새 꺾임을 만들지 않는다', () => {
  const base = P.createInitialRadii();
  for (let i = 50; i < P.RINGS; i++) base[i] = P.R_MIN;
  const out = new Float32Array(P.RINGS);
  P.deformProfile(base, [], P.ringY(42), -0.4, out);
  for (let i = 1; i < P.RINGS - 1; i++) {
    const dd = (a) => Math.abs(a[i + 1] - 2 * a[i] + a[i - 1]);
    assert.ok(dd(out) <= dd(base) + 0.02, `ring ${i}`);
  }
});

test('구멍 근처가 막혀도 먼 고리는 움직이고 구멍은 겹치지 않는다', () => {
  const r = P.createInitialRadii();
  const a = hole(1.0, 0);
  const b = hole(1.0, 0.4);
  const out = new Float32Array(P.RINGS);
  P.deformProfile(r, [a, b], 1.0, -0.4, out);
  assert.equal(P.checkNewHole(out, [a], b), null);
  assert.ok(out[20] < r[20] - 0.05);
  const minR = P.holeMinRadii(r, [a, b]);
  for (let i = 0; i < P.RINGS; i++) assert.ok(out[i] >= Math.min(r[i], minR[i]) - 1e-6, `ring ${i}`);
});

test('구멍 제한 경계에서도 새 꺾임이 없다', () => {
  const r = P.createInitialRadii();
  const a = hole(1.0, 0);
  const b = hole(1.0, 0.4);
  const out = new Float32Array(P.RINGS);
  P.deformProfile(r, [a, b], 1.0, -0.4, out);
  for (let i = 1; i < P.RINGS - 1; i++) {
    const dd = (v) => Math.abs(v[i + 1] - 2 * v[i] + v[i - 1]);
    assert.ok(dd(out) <= dd(r) + 0.02, `ring ${i}`);
  }
  assert.equal(P.checkNewHole(out, [a], b), null);
});

test('바깥으로 크게 당기면 range 이고 R_MAX 를 넘지 않는다', () => {
  const r = P.createInitialRadii();
  const out = new Float32Array(P.RINGS);
  assert.equal(P.deformProfile(r, [], 1.0, 5, out), 'range');
  assert.ok(Math.max(...out) <= P.R_MAX + 1e-6);
});

test('holeMinRadii 는 구멍이 없으면 모두 0', () => {
  assert.ok(P.holeMinRadii(P.createInitialRadii(), []).every((v) => v === 0));
});

test('윤곽 끝 근처만 잡힌다', () => {
  const r = new Float32Array(P.RINGS).fill(0.7);
  assert.equal(P.isNearEdge(r, 1.0, 0.68, 0.1, 0.1), true); // 안쪽 0.02
  assert.equal(P.isNearEdge(r, 1.0, -0.75, 0.1, 0.1), true); // 왼쪽 윤곽 밖 0.05
  assert.equal(P.isNearEdge(r, 1.0, 0.1, 0.1, 0.1), false); // 정면 가운데
  assert.equal(P.isNearEdge(r, -0.1, 0.7, 0.1, 0.1), false); // 도자기 아래
});

test('isNearEdge 경계: 안쪽·바깥쪽 끝, 입구 윗단', () => {
  const r = new Float32Array(P.RINGS).fill(0.5);
  assert.equal(P.isNearEdge(r, 1.0, 0.5 - 0.125, 0.125, 0.25), true); // d == -inside
  assert.equal(P.isNearEdge(r, 1.0, 0.5 + 0.25, 0.125, 0.25), true); // d == outside
  assert.equal(P.isNearEdge(r, P.HEIGHT + 0.125, 0.5, 0.125, 0.25), true); // 입구 윗단 살짝 위
  assert.equal(P.isNearEdge(r, P.HEIGHT + 0.5, 0.5, 0.125, 0.25), false); // 한참 위
});

test('굽다리 단면: 윗단은 y=0, 바닥은 y=-height, 닫힌 고리', () => {
  const foot = { height: 0.45, topRadius: 0.32, bottomRadius: 0.62 };
  const pts = P.footProfile(foot);
  assert.deepEqual(pts[2], [0.32, 0]);
  assert.deepEqual(pts[1], [0.62, -0.45]);
  assert.deepEqual(pts[0], pts[pts.length - 1]);
  assert.ok(pts.every(([r, y]) => r > 0 && y <= 0 && y >= -0.45));
});

test('쌓기: 쌓지 않은 고리는 변형되지 않고 입구 반지름을 따른다', () => {
  const base = P.createInitialRadii();
  const out = new Float32Array(P.RINGS);
  const built = P.BASE_RINGS;
  P.deformProfile(base, [], P.topY(built), 0.2, out, built, P.softness(built));
  assert.ok(out[built - 1] - base[built - 1] > 0.1);
  for (let i = built; i < P.RINGS; i++) assert.equal(out[i], out[built - 1]);
});

test('쌓기: 최근 층은 크게, 아래 층일수록 훨씬 적게 변형된다', () => {
  const base = P.createInitialRadii();
  const built = P.BASE_RINGS + P.STACK_RINGS * 4;
  const soft = P.softness(built);
  const moved = (ring) => {
    const out = new Float32Array(P.RINGS);
    P.deformProfile(base, [], P.ringY(ring), 0.2, out, built, soft);
    return out[ring] - base[ring];
  };
  const from = built - 12; // 굳기 기준 높이 = 고리 12개
  const fresh = moved(built - 4);
  const oneDown = moved(from - 6);
  const twoDown = moved(from - 18);
  assert.ok(fresh > 0.18, `fresh ${fresh}`);
  assert.ok(oneDown < fresh * 0.85, `oneDown ${oneDown}`);
  assert.ok(twoDown < oneDown * 0.7, `twoDown ${twoDown}`);
});

test('굳기: 입구에서 고리 12개 높이 안은 1, 그보다 12개 아래는 0.5 배(층 수와 무관)', () => {
  const built = P.BASE_RINGS + P.STACK_RINGS * 4;
  const soft = P.softness(built);
  const from = built - 12;
  for (let i = from; i < built; i++) assert.ok(Math.abs(soft[i] - 1) < 1e-6);
  assert.ok(Math.abs(soft[from - 12] - 0.5) < 1e-6);
  for (let i = 1; i < built; i++) assert.ok(soft[i] >= soft[i - 1]);
});

test('쌓기: 지금 입구보다 위에는 구멍을 뚫을 수 없다', () => {
  const r = P.createInitialRadii();
  const built = P.BASE_RINGS + P.STACK_RINGS * 2; // 처음 부분만으로는 구멍이 들어갈 높이가 안 된다
  assert.equal(P.checkNewHole(r, [], hole(P.topY(built) + 0.2, 0), built), 'edge');
  assert.equal(P.checkNewHole(r, [], hole(P.topY(built) / 2 + 0.05, 0), built), null);
});

test('잡기: 최근 세 층 안에서만 잡을 수 있다', () => {
  assert.equal(P.grabMinY(P.BASE_RINGS), 0); // 처음 부분만 있을 때
  assert.equal(P.grabMinY(P.BASE_RINGS + P.STACK_RINGS), 0); // 처음 부분 + 한 층
  assert.equal(P.grabMinY(P.BASE_RINGS + P.STACK_RINGS * 2), 0); // 처음 부분 + 두 층
  assert.equal(P.grabMinY(P.BASE_RINGS + P.STACK_RINGS * 3), P.ringY(P.BASE_RINGS));
  assert.equal(P.grabMinY(P.RINGS), P.ringY(P.RINGS - 3 * P.STACK_RINGS));
});

// 높이 1.0 에 뾰족하게 튀어나온 고리 하나가 있는 모양
function spiky() {
  const r = P.createInitialRadii();
  const g = Math.round((1.0 / P.HEIGHT) * (P.RINGS - 1));
  r[g] += 0.2;
  return { r, g };
}

test('다듬기: 튀어나온 고리가 이웃 쪽으로 낮아짐', () => {
  const { r, g } = spiky();
  const before = r[g];
  P.smoothProfile(r, [], P.ringY(g));
  assert.ok(r[g] < before - 0.05, `${before} → ${r[g]}`);
  assert.ok(r[g] > 0.64);
});

test('다듬기: 문지른 곳에서 먼 고리와 바닥·입구는 그대로', () => {
  const { r, g } = spiky();
  const before = r.slice();
  P.smoothProfile(r, [], P.ringY(g));
  assert.equal(r[0], before[0]);
  assert.equal(r[P.RINGS - 1], before[P.RINGS - 1]);
  const far = Math.round((0.3 / P.HEIGHT) * (P.RINGS - 1));
  assert.ok(Math.abs(r[far] - before[far]) < 1e-6);
});

test('다듬기: 모양 도구보다 좁은 범위', () => {
  const near = P.deformWeights(1.0, P.RINGS, null, P.SMOOTH_SIGMA);
  const wide = P.deformWeights(1.0);
  const count = (w) => w.filter((v) => v > 0.1).length;
  assert.ok(count(near) < count(wide));
});

test('구멍 자리: 같은 간격으로 놓이고, 모두 뚫어도 겹치지 않는다', () => {
  const r = P.createInitialRadii().fill(1.2);
  const rho = P.HOLE_SIZES.medium.rho;
  const slots = P.holeSlots(r, 1.7, rho);
  assert.ok(slots.length >= 5 && slots.length <= P.MAX_HOLES, `${slots.length}`);
  const step = (2 * Math.PI) / slots.length;
  slots.forEach((s, k) => assert.ok(Math.abs(P.wrapAngle(s.theta - k * step)) < 1e-9));
  const holes = [];
  for (const s of slots) {
    assert.equal(P.checkNewHole(r, holes, { ...s, size: 'medium' }), null);
    holes.push(s);
  }
});
