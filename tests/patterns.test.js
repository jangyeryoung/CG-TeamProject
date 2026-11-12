import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RINGS, HEIGHT } from '../src/core/pottery.js';
import { appendPoint, splitStroke, texCoord, seamShifts, walkMarks } from '../src/core/patterns.js';

test('가까운 점은 건너뛴다', () => {
  const r = new Float32Array(RINGS).fill(0.7);
  const s = { kind: 'free', points: [] };
  assert.equal(appendPoint(r, s, 1.0, 0), true);
  assert.equal(appendPoint(r, s, 1.005, 0), false);
  assert.equal(appendPoint(r, s, 1.05, 0), true);
});

test('도자기 밖 구간에서 획이 나뉜다', () => {
  assert.equal(splitStroke([{ y: 1, theta: 0 }, null, { y: 1.1, theta: 0.5 }]).length, 2);
});

test('표면 좌표를 텍스처 픽셀로 바꾼다(u = (θ+π)/2π, v = y/HEIGHT, 캔버스 위쪽이 입구)', () => {
  assert.deepEqual(texCoord(0, -Math.PI), { x: 0, y: 512 });
  assert.deepEqual(texCoord(HEIGHT, 0), { x: 512, y: 0 });
});

test('이음매를 넘는 그림은 반대쪽에도 그린다', () => {
  assert.deepEqual(seamShifts(10, 50), [0]);
  assert.deepEqual(seamShifts(-5, 20), [0, 1024]);
  assert.deepEqual(seamShifts(1000, 1030), [0, -1024]);
});

test('구간을 따라 일정 간격으로 표시를 찍고 남은 거리를 넘긴다', () => {
  const r = new Float32Array(RINGS).fill(0.5);
  // 높이 방향 0.125 구간, 간격 0.05 → 0, 0.05, 0.1 에 찍고 다음은 0.025 뒤
  const a = walkMarks(r, { y: 1, theta: 0 }, { y: 1.125, theta: 0 }, 0, 0.05);
  assert.equal(a.marks.length, 3);
  assert.ok(Math.abs(a.next - 0.025) < 1e-9);
  assert.ok(Math.abs(a.marks[2].y - 1.1) < 1e-9);
  assert.ok(Math.abs(a.marks[0].angle - Math.PI / 2) < 1e-9);
  // 이음매를 넘는 구간은 짧은 쪽으로 이어진다(둘레 길이 = 각도 차 × 반지름)
  const b = walkMarks(r, { y: 1, theta: Math.PI - 0.05 }, { y: 1, theta: -Math.PI + 0.05 }, 0, 0.02);
  assert.equal(b.marks.length, 3); // 둘레 길이 0.05: 0, 0.02, 0.04
  assert.ok(Math.abs(Math.abs(b.marks[2].theta) - (Math.PI - 0.03)) < 1e-9);
  assert.ok(b.marks[2].theta < 0);
});
