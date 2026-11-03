import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../src/pottery.js';
import * as J from '../src/judge.js';
import { LEVELS } from '../src/goals.js';

// 예시 무늬 한 획(무늬 조건이 없는 레벨은 무늬가 있어도 통과해야 한다)
const STROKE = { kind: 'free', points: [{ y: 1, theta: 0 }, { y: 1.1, theta: 0.2 }] };

// 레벨의 구멍 조건을 만족하는 예시 구멍들(구멍 조건이 없으면 빈 배열)
function solveHoles(goal, radii) {
  const spec = goal.holes;
  if (!spec) return [];
  const n = Array.isArray(spec.count) ? spec.count[0] : spec.count;
  const size = spec.size ? [].concat(spec.size)[0] : 'small';
  const t = spec.band ? (spec.band.from + spec.band.to) / 2 : 0.5;
  const holes = [];
  for (let i = 0; i < n; i++) {
    const h = { y: t * P.HEIGHT, theta: (i / n) * Math.PI * 2 - Math.PI + 0.1, rho: P.HOLE_SIZES[size].rho, size };
    const why = P.checkNewHole(radii, holes, h);
    assert.equal(why, null, `${goal.id}: 예시 구멍 ${i} 생성 실패 (${why})`);
    holes.push(h);
  }
  return holes;
}

for (const goal of LEVELS) {
  const solution = (r) => [r, solveHoles(goal, r), goal.patterns?.none ? [] : [STROKE]];

  test(`${goal.id}: 예시 조건 표시와 레벨 이름`, () => {
    assert.equal(goal.example, true);
    assert.ok(goal.name && goal.intro.length > 0);
  });

  test(`${goal.id}: guide 가 반지름 범위 안`, () => {
    assert.ok(J.guideRadii(goal).every((v) => v >= P.R_MIN && v <= P.R_MAX));
  });

  test(`${goal.id}: guide + 예시 구멍·무늬면 통과`, () => {
    const res = J.judge(J.buildChecks(goal), ...solution(J.guideRadii(goal)));
    assert.ok(res.pass, JSON.stringify(res.results));
  });

  test(`${goal.id}: 처음 형태·구멍·무늬 없음은 실패`, () => {
    const init = J.judge(J.buildChecks(goal), P.createInitialRadii(), [], []);
    assert.equal(init.pass, false);
  });

  if (goal.patterns?.none) {
    test(`${goal.id}: 무늬를 새기면 실패`, () => {
      const guide = J.guideRadii(goal);
      const res = J.judge(J.buildChecks(goal), guide, solveHoles(goal, guide), [STROKE]);
      assert.equal(res.pass, false);
    });
  }

  if (goal.holes) {
    test(`${goal.id}: 구멍 위치가 틀리면 위치 안내`, () => {
      const checks = J.buildChecks(goal);
      const guide = J.guideRadii(goal);
      const holes = solveHoles(goal, guide);
      const wrong = holes.map((h) => ({ ...h, y: goal.holes.band.from > 0.5 ? 0.35 : 1.6 }));
      const wr = J.judge(checks, guide, wrong);
      assert.ok(!wr.pass && wr.results.some((r) => r.hint?.includes(goal.holes.band.label)));
    });

    test(`${goal.id}: 구멍이 많으면 '많아요' 안내`, () => {
      const checks = J.buildChecks(goal);
      const guide = J.guideRadii(goal);
      const holes = solveHoles(goal, guide);
      const extra = { ...holes[0], theta: holes[0].theta + 0.05 + Math.PI / 7 };
      const er = J.judge(checks, guide, [...holes, extra, { ...extra, theta: extra.theta + 0.5 }, { ...extra, theta: extra.theta + 1 }]);
      const countRes = er.results[checks.findIndex((c) => c.label === '구멍 개수')];
      assert.equal(countRes.ok, false);
      assert.ok(countRes.hint.includes('많아요'));
    });
  }

  test(`${goal.id}: 브러시 조작만으로 목표 모양에 도달 가능(탐욕 시뮬레이션)`, () => {
    const guide = J.guideRadii(goal);
    let r = P.createInitialRadii();
    const out = new Float32Array(P.RINGS);
    for (let ops = 0; ops < 40; ops++) {
      let worst = 0;
      let wi = 0;
      for (let i = 1; i < P.RINGS; i++) {
        if (Math.abs(guide[i] - r[i]) > Math.abs(worst)) {
          worst = guide[i] - r[i];
          wi = i;
        }
      }
      if (Math.abs(worst) < 0.02) break;
      P.deformProfile(r, [], P.ringY(wi), worst * 0.8, out);
      r = out.slice();
    }
    const res = J.judge(J.buildChecks(goal), ...solution(r));
    assert.ok(res.pass, JSON.stringify(res.results.map((x) => x.hint)));
  });
}

test('허용 오차 경계: 레벨 1의 입구 비율 0.69 통과, 0.72 는 좁혀, 0.48 은 넓혀', () => {
  const checks = J.buildChecks(LEVELS[0]);
  const idx = checks.findIndex((c) => c.label.startsWith('입구'));
  const base = J.guideRadii(LEVELS[0]);
  const body = J.measure(base).body;
  const at = (ratio) => {
    const r = base.slice();
    r[P.RINGS - 1] = ratio * body;
    return checks[idx].test({ radii: r, holes: [], m: J.measure(r) });
  };
  assert.equal(at(0.69).ok, true);
  assert.equal(at(0.72).ok, false);
  assert.ok(at(0.72).hint.includes('좁혀'));
  assert.equal(at(0.48).ok, false);
  assert.ok(at(0.48).hint.includes('넓혀'));
});

test('원통이면 가장 볼록한 높이는 몸통 구간 가운데', () => {
  const r = new Float32Array(P.RINGS).fill(0.8);
  assert.ok(Math.abs(J.measure(r).bellyHeight - 0.5) < 0.02);
});

test('무늬 없음 조건', () => {
  const goal = { guide: Array(11).fill(0.7), shape: [], patterns: { none: true } };
  const checks = J.buildChecks(goal);
  const r = J.guideRadii(goal);
  assert.equal(J.judge(checks, r, [], []).pass, true);
  const res = J.judge(checks, r, [], [{ kind: 'free', points: [{ y: 1, theta: 0 }, { y: 1.1, theta: 0 }] }]);
  assert.equal(res.pass, false);
  assert.match(res.results.at(-1).hint, /무늬를 새기지/);
});
