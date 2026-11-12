import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../src/core/pottery.js';
import * as PT from '../src/core/parts.js';
import { guideRadii } from '../src/core/judge.js';

test('부분을 합친 단면: 고리 수, 이음 고리는 평균, 다시 나누면 이음 고리 밖은 그대로', () => {
  const parts = [{ rings: 40 }, { rings: 24 }];
  const a = new Float32Array(P.RINGS).fill(0.5);
  const b = new Float32Array(P.RINGS).fill(1.0);
  const m = PT.mergeParts(parts, [a, b]);
  assert.equal(PT.mergedRings(parts), 63);
  assert.equal(m[38], 0.5);
  assert.equal(m[39], 0.75);
  assert.equal(m[40], 1.0);
  const [sa, sb] = PT.splitParts(parts, m);
  assert.equal(sa[38], 0.5);
  assert.equal(sa[39], 0.75);
  assert.equal(sb[0], 0.75);
  assert.equal(sb[23], 1.0);
});

test('부분 높이로 줄인 반지름을 다시 늘리면 원래와 거의 같다', () => {
  const g = guideRadii({ guide: [0.9, 0.7, 0.5, 0.45, 0.4, 0.4, 0.42, 0.5, 0.7, 1, 1.2] });
  const back = PT.stretch(PT.squeeze(g, 24), 24);
  assert.ok(g.every((v, i) => Math.abs(v - back[i]) < 0.02));
});

test('이어 붙인 단면: 아래 부분 높이까지는 아래 부분, 그 위는 위 부분', () => {
  const a = new Float32Array(P.RINGS).fill(0.5);
  const b = new Float32Array(P.RINGS).fill(1.0);
  const j = PT.joinedProfile([{ radii: a, rings: 40 }, { radii: b, rings: 24 }]);
  assert.equal(j[0], 0.5);
  assert.equal(j[P.RINGS - 1], 1.0);
  const cut = j.findIndex((v) => v > 0.5);
  assert.ok(Math.abs(cut / (P.RINGS - 1) - 39 / 62) < 0.03);
});
