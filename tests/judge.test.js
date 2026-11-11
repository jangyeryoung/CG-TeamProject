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

// 부분(받침 기둥 + 접시)이 있는 레벨은 아래에서 따로 시험한다.
for (const goal of LEVELS.filter((g) => !g.parts)) {
  const solution = (r) => [r, solveHoles(goal, r), goal.patterns?.none ? [] : [STROKE]];

  test(`${goal.id}: 레벨 이름·설명과 조건 줄(모양·구멍·무늬마다 한 줄, 요약 문장)`, () => {
    assert.ok(goal.name && goal.description && goal.intro.length > 0);
    const labels = J.buildChecks(goal).map((c) => c.label);
    const expected = [goal.shapeText, goal.holes?.text, goal.patterns?.none ? '무늬가 없어요' : undefined].filter(Boolean);
    assert.deepEqual(labels, expected);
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

    test(`${goal.id}: 구멍이 모자라면 '더 뚫어' 안내`, () => {
      const checks = J.buildChecks(goal);
      const guide = J.guideRadii(goal);
      const holes = solveHoles(goal, guide).slice(1);
      const res = J.judge(checks, guide, holes);
      const holeRes = res.results[checks.findIndex((c) => c.label === goal.holes.text)];
      assert.equal(holeRes.ok, false);
      assert.match(holeRes.hint, /1개 더 뚫어/);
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

for (const goal of LEVELS.filter((g) => g.parts)) {
  // 부분마다 목표 모양(부분 높이에 맞춘 guide)
  const targets = () => goal.parts.map((p) => ({ radii: J.squeeze(J.guideRadii(p), p.rings), rings: p.rings }));
  const run = (parts) => J.judge(J.buildChecks(goal), parts.at(-1).radii, [], [], parts);

  test(`${goal.id}: 부분마다 이름·설명·쌓을 높이와 조건 한 줄`, () => {
    assert.ok(goal.name && goal.description && goal.intro.length > 0);
    const checks = J.buildChecks(goal);
    assert.deepEqual(checks.map((c) => c.label), goal.parts.map((p) => p.shapeText));
    assert.deepEqual(checks.map((c) => c.part), goal.parts.map((_, i) => i));
    for (const p of goal.parts) {
      assert.ok(p.name && p.description);
      assert.ok(p.rings <= P.RINGS && (p.rings - P.BASE_RINGS) % P.STACK_RINGS === 0, `${p.name}: 쌓기로 닿을 수 있는 높이`);
      assert.ok(J.guideRadii(p).every((v) => v >= P.R_MIN && v <= P.R_MAX));
    }
  });

  test(`${goal.id}: 부분마다 목표 모양이면 통과, 처음 원통이면 실패`, () => {
    assert.ok(run(targets()).pass);
    const init = goal.parts.map((p) => ({ radii: P.createInitialRadii(), rings: p.rings }));
    assert.equal(run(init).pass, false);
  });

  test(`${goal.id}: 한 부분만 틀리면 그 부분 줄만 실패하고 그 부분 이름으로 안내`, () => {
    const parts = targets();
    parts[1] = { ...parts[1], radii: P.createInitialRadii() };
    const { results } = run(parts);
    assert.equal(results[0].ok, true);
    assert.equal(results[1].ok, false);
    assert.match(results[1].hint, /접시/);
  });

  test(`${goal.id}: 부분마다 브러시 조작만으로 목표 모양에 도달 가능(탐욕 시뮬레이션)`, () => {
    const made = targets().map(({ radii: guide, rings }) => {
      let r = P.createInitialRadii();
      const out = new Float32Array(P.RINGS);
      for (let ops = 0; ops < 40; ops++) {
        let worst = 0;
        let wi = 0;
        for (let i = 1; i < rings; i++) {
          if (Math.abs(guide[i] - r[i]) > Math.abs(worst)) {
            worst = guide[i] - r[i];
            wi = i;
          }
        }
        if (Math.abs(worst) < 0.02) break;
        P.deformProfile(r, [], P.ringY(wi), worst * 0.8, out, rings);
        r = out.slice();
      }
      return { radii: r, rings };
    });
    const res = run(made);
    assert.ok(res.pass, JSON.stringify(res.results.map((x) => x.hint)));
  });
}

test('부분을 합친 단면: 고리 수, 이음 고리는 평균, 다시 나누면 이음 고리 밖은 그대로', () => {
  const parts = [{ rings: 40 }, { rings: 24 }];
  const a = new Float32Array(P.RINGS).fill(0.5);
  const b = new Float32Array(P.RINGS).fill(1.0);
  const m = J.mergeParts(parts, [a, b]);
  assert.equal(J.mergedRings(parts), 63);
  assert.equal(m[38], 0.5);
  assert.equal(m[39], 0.75);
  assert.equal(m[40], 1.0);
  const [sa, sb] = J.splitParts(parts, m);
  assert.equal(sa[38], 0.5);
  assert.equal(sa[39], 0.75);
  assert.equal(sb[0], 0.75);
  assert.equal(sb[23], 1.0);
});

test('부분 높이로 줄인 반지름을 다시 늘리면 원래와 거의 같다', () => {
  const g = J.guideRadii({ guide: [0.9, 0.7, 0.5, 0.45, 0.4, 0.4, 0.42, 0.5, 0.7, 1, 1.2] });
  const back = J.stretch(J.squeeze(g, 24), 24);
  assert.ok(g.every((v, i) => Math.abs(v - back[i]) < 0.02));
});

test('허용 오차 경계: 레벨 1 모양 줄 — 입구 비율 0.74 통과, 0.77 은 좁혀, 0.43 은 넓혀', () => {
  const checks = J.buildChecks(LEVELS[0]);
  const shape = checks[0];
  const base = J.guideRadii(LEVELS[0]);
  const body = J.measure(base).body;
  const at = (ratio) => {
    const r = base.slice();
    r[P.RINGS - 1] = ratio * body;
    return shape.test({ radii: r, holes: [], patterns: [], m: J.measure(r) });
  };
  assert.equal(at(0.74).ok, true);
  assert.equal(at(0.77).ok, false);
  assert.ok(at(0.77).hint.includes('좁혀'));
  assert.equal(at(0.43).ok, false);
  assert.ok(at(0.43).hint.includes('넓혀'));
});

test("구멍 'N개 이상'은 많이 뚫어도 통과한다", () => {
  const goal = { guide: Array(11).fill(0.9), shape: [], holes: { text: '구멍이 있어요', count: [2, Infinity] } };
  const r = J.guideRadii(goal);
  const holes = [0, 1.2, 2.4, -1.2].map((theta) => ({ y: 1, theta, rho: 0.05, size: 'small' }));
  assert.equal(J.judge(J.buildChecks(goal), r, holes).pass, true);
});

test('요약 문장이 없으면 바로 알려 준다', () => {
  assert.throws(() => J.buildChecks({ id: 'x', guide: Array(11).fill(0.7), shape: [{ feature: 'bodyWidth', target: 0.7, tolerance: 0.1 }] }), /shapeText/);
  assert.throws(() => J.buildChecks({ id: 'x', guide: Array(11).fill(0.7), shape: [], holes: { count: 1 } }), /holes\.text/);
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
