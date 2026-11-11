import { HEIGHT, RINGS, HOLE_SIZES, ringY, radiusAt } from './pottery.js';
import { TOLERANCE_SCALE } from './goals.js';

// 목표(goals.js)를 조건 목록으로 바꾸고, 도자기 상태(radii, holes, patterns)를 판정한다.
// 화면에 보이는 구멍 목록과 같은 데이터를 쓰므로 표현과 판정이 어긋나지 않는다.

// 특징을 재는 높이 구간(높이 비율)
const BODY_BAND = [0.15, 0.85]; // 몸통: 가장 넓은 곳
const NECK_BAND = [0.55, 1.0]; // 목: 가장 좁은 곳(목이 없으면 입구가 된다)
const BELLY_TIE = 0.01; // 최대 반지름과 이만큼 이내인 고리는 모두 '가장 볼록한 곳'으로 보고 평균 높이를 쓴다

const PARTS = {
  mouth: { wider: '입구를 조금 더 넓혀 주세요.', narrower: '입구를 조금 더 좁혀 주세요.' },
  neck: { wider: '목을 조금 더 넓혀 주세요.', narrower: '목을 조금 더 잘록하게 좁혀 주세요.' },
  body: { wider: '몸통을 조금 더 부풀려 주세요.', narrower: '몸통을 조금 더 홀쭉하게 해 주세요.' },
  base: { wider: '바닥 쪽을 조금 더 넓혀 주세요.', narrower: '바닥 쪽을 조금 더 좁혀 주세요.' },
};

// of / per: 비율 특징(of 지름 ÷ per 지름). per 가 없으면 of 지름 ÷ 높이.
export const FEATURES = {
  mouthRatio: { of: 'mouth', per: 'body' },
  neckRatio: { of: 'neck', per: 'body' },
  baseRatio: { of: 'base', per: 'body' },
  bodyWidth: { of: 'body' },
  bellyHeight: { of: 'bellyHeight' },
};

const OUTLINE_REGIONS = [
  ['아랫부분을', 0, 0.3],
  ['몸통을', 0.3, 0.6],
  ['어깨를', 0.6, 0.8],
  ['목과 입구를', 0.8, 1.01],
];

const tOf = (i) => i / (RINGS - 1);

// ── 부분(레벨 3: 받침 기둥 + 접시) ─────────────────────────────
// 부분은 rings 개 고리까지만 쌓는다. 그 높이를 0~100% 로 보고 고리 RINGS 개로 다시 나눠
// 온 높이 토기와 같은 판정을 쓴다.
export function stretch(radii, rings) {
  const h = ringY(rings - 1);
  return Float32Array.from({ length: RINGS }, (_, i) => radiusAt(radii, tOf(i) * h));
}

// 붙인 뒤에는 부분들을 아래부터 이어 붙인 한 단면(고리 배열)으로 다듬는다.
// 부분 k 의 고리 j 는 합친 단면의 고리 (앞 부분들의 rings - 1 합) + j 이고, 이음 고리는 두 부분이 함께 쓴다(평균).
// 고리 간격이 같아 합친 단면의 고리 높이(ringY)가 붙인 토기의 실제 높이와 같다.
function partStarts(parts) {
  let at = 0;
  return parts.map((p) => {
    const start = at;
    at += p.rings - 1;
    return start;
  });
}

// 합친 단면의 쌓은 고리 수
export function mergedRings(parts) {
  return partStarts(parts).at(-1) + parts.at(-1).rings;
}

// list: 부분마다 반지름 배열(RINGS 길이)
export function mergeParts(parts, list) {
  const out = new Float32Array(RINGS);
  partStarts(parts).forEach((start, k) => {
    for (let j = 0; j < parts[k].rings; j++) out[start + j] = j === 0 && k > 0 ? (out[start] + list[k][0]) / 2 : list[k][j];
  });
  const n = mergedRings(parts);
  out.fill(out[n - 1], n);
  return out;
}

// mergeParts 의 반대: 부분마다 반지름 배열(그 부분 위로는 맨 위 값)
export function splitParts(parts, merged) {
  return partStarts(parts).map((start, k) => {
    const r = new Float32Array(RINGS);
    r.set(merged.subarray(start, start + parts[k].rings));
    r.fill(r[parts[k].rings - 1], parts[k].rings);
    return r;
  });
}

// stretch 의 반대: 높이 0~100% 기준 반지름(guide)을 부분 높이(rings 고리)에 맞춰 줄인다. 그 위 고리는 맨 위 값.
export function squeeze(full, rings) {
  const h = ringY(rings - 1);
  return Float32Array.from({ length: RINGS }, (_, i) => radiusAt(full, (Math.min(ringY(i), h) / h) * HEIGHT));
}

export function measure(radii) {
  let body = 0;
  let neck = Infinity;
  for (let i = 0; i < RINGS; i++) {
    const t = tOf(i);
    if (t >= BODY_BAND[0] && t <= BODY_BAND[1]) body = Math.max(body, radii[i]);
    if (t >= NECK_BAND[0] && t <= NECK_BAND[1]) neck = Math.min(neck, radii[i]);
  }
  let sum = 0;
  let n = 0;
  for (let i = 0; i < RINGS; i++) {
    const t = tOf(i);
    if (t >= BODY_BAND[0] && t <= BODY_BAND[1] && radii[i] >= body - BELLY_TIE) {
      sum += t;
      n++;
    }
  }
  return { mouth: radii[RINGS - 1], neck, body, base: radii[0], bellyHeight: sum / n };
}

function featureValue(f, m) {
  if (f.of === 'bellyHeight') return m.bellyHeight;
  return f.per ? m[f.of] / m[f.per] : (2 * m[f.of]) / HEIGHT;
}

// 값이 너무 크거나(tooBig) 작을 때 고칠 부위 안내. 비율이면 목표 모양(guide)과 비교해
// 더 많이 벗어난 쪽(분자 부위 또는 몸통)을 고르게 한다.
function featureHint(f, m, gm, tooBig) {
  if (f.of === 'bellyHeight') {
    return tooBig ? '가장 볼록한 곳이 더 아래쪽에 오게 아래쪽을 부풀려 주세요.' : '가장 볼록한 곳이 더 위쪽에 오게 위쪽을 부풀려 주세요.';
  }
  if (!f.per) return PARTS[f.of][tooBig ? 'narrower' : 'wider'];
  const ofOff = tooBig ? m[f.of] / gm[f.of] - 1 : gm[f.of] / m[f.of] - 1;
  const perOff = tooBig ? gm[f.per] / m[f.per] - 1 : m[f.per] / gm[f.per] - 1;
  if (perOff > ofOff) return PARTS[f.per][tooBig ? 'wider' : 'narrower'];
  return PARTS[f.of][tooBig ? 'narrower' : 'wider'];
}

// guide(높이 10% 간격 11점)를 Catmull-Rom 으로 이어 고리 높이마다 반지름을 만든다.
export function guideRadii(goal) {
  const g = goal.guide;
  const K = g.length - 1;
  const out = new Float32Array(RINGS);
  for (let i = 0; i < RINGS; i++) {
    const f = tOf(i) * K;
    const k = Math.min(Math.floor(f), K - 1);
    const u = f - k;
    const p0 = g[Math.max(k - 1, 0)];
    const p1 = g[k];
    const p2 = g[k + 1];
    const p3 = g[Math.min(k + 2, K)];
    out[i] =
      0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
  }
  return out;
}

const PASS = { ok: true, hint: null };
const fail = (hint) => ({ ok: false, hint });
const SKIP = { ok: null, hint: null }; // 구멍이 없어 판단할 수 없음(개수 조건에서 실패 처리)

// 세부 조건 여러 개를 화면의 한 줄로 묶는다. 모두 통과해야 ✓ 이고,
// 틀리면 처음 틀린 세부 조건의 고칠 방향을 돌려준다.
function line(label, tests) {
  return {
    label,
    test: (ctx) => {
      for (const t of tests) {
        const r = t(ctx);
        if (r.ok === false) return r;
      }
      return PASS;
    },
  };
}

function shapeTest(rule, guide, gm) {
  const S = TOLERANCE_SCALE;
  if (rule.outline) {
    const tol = rule.tolerance * S;
    return ({ radii }) => {
      let sq = 0;
      for (let i = 0; i < RINGS; i++) sq += (radii[i] - guide[i]) ** 2;
      if (Math.sqrt(sq / RINGS) / HEIGHT <= tol) return PASS;
      let worst = null;
      for (const [k, [region, from, to]] of OUTLINE_REGIONS.entries()) {
        const name = rule.regions?.[k] ?? region;
        let sum = 0;
        let n = 0;
        for (let i = 0; i < RINGS; i++) {
          if (tOf(i) >= from && tOf(i) < to) {
            sum += radii[i] - guide[i];
            n++;
          }
        }
        const dev = sum / n;
        if (!worst || Math.abs(dev) > Math.abs(worst.dev)) worst = { name, dev };
      }
      return fail(`${worst.name} 조금 더 ${worst.dev > 0 ? '좁혀' : '넓혀'} 주세요. (점선 모양 참고)`);
    };
  }
  const f = FEATURES[rule.feature];
  if (!f) throw new Error(`알 수 없는 모양 조건: ${rule.feature}`);
  const lo = rule.target - rule.tolerance * S;
  const hi = rule.target + rule.tolerance * S;
  return ({ m }) => {
    const v = featureValue(f, m);
    if (v < lo) return fail(featureHint(f, m, gm, false));
    if (v > hi) return fail(featureHint(f, m, gm, true));
    return PASS;
  };
}

function holeTests(spec) {
  const S = TOLERANCE_SCALE;
  const [min, max] = Array.isArray(spec.count) ? spec.count : [spec.count, spec.count];
  const tests = [
    ({ holes }) => {
      if (holes.length < min) return fail(`구멍을 ${min - holes.length}개 더 뚫어 주세요.`);
      if (holes.length > max) return fail(`구멍이 ${holes.length - max}개 많아요. 다시 만들 때는 ${min === max ? `${min}개` : `${min}~${max}개`}만 뚫어 주세요.`);
      return PASS;
    },
  ];
  if (spec.size) {
    const allowed = [].concat(spec.size);
    const names = allowed.map((s) => `'${HOLE_SIZES[s].label}'`).join(' 또는 ');
    tests.push(({ holes }) => {
      if (!holes.length) return SKIP;
      const wrong = holes.filter((h) => !allowed.includes(h.size)).length;
      return wrong ? fail(`다른 크기 구멍이 ${wrong}개 있어요. 다시 만들 때는 ${names} 크기로 뚫어 주세요.`) : PASS;
    });
  }
  if (spec.band) {
    const { from, to, label } = spec.band;
    const tol = (spec.band.tolerance ?? 0.03) * S;
    tests.push(({ holes }) => {
      if (!holes.length) return SKIP;
      const out = holes.filter((h) => h.y / HEIGHT < from - tol || h.y / HEIGHT > to + tol).length;
      return out ? fail(`구멍을 ${label}에 만들어 주세요. 지금 ${out}개가 벗어나 있어요.`) : PASS;
    });
  }
  if (spec.level) {
    const tol = spec.level * S;
    tests.push(({ holes }) => {
      if (holes.length < 2) return SKIP;
      const ts = holes.map((h) => h.y / HEIGHT);
      return Math.max(...ts) - Math.min(...ts) <= tol ? PASS : fail('구멍들을 같은 높이에 나란히 뚫어 주세요.');
    });
  }
  return tests;
}

// 조건 목록: 모양·구멍·무늬마다 한 줄. 줄 이름(label)은 레벨 데이터의 요약 문장이고,
// 판정(test)은 그 줄에 속한 세부 조건을 모두 본다.
// 부분이 있는 레벨은 부분마다 조건을 만들고, 줄마다 어느 부분인지(part) 적어 둔다.
export function buildChecks(goal) {
  if (goal.parts) return goal.parts.flatMap((part, i) => buildChecks(part).map((c) => ({ ...c, part: i })));
  const guide = guideRadii(goal);
  const gm = measure(guide);
  const checks = [];
  if (goal.shape.length) {
    if (!goal.shapeText) throw new Error(`${goal.id ?? '목표'}: 모양 요약 문장(shapeText)이 없어요.`);
    checks.push(line(goal.shapeText, goal.shape.map((rule) => shapeTest(rule, guide, gm))));
  }
  if (goal.holes) {
    if (!goal.holes.text) throw new Error(`${goal.id ?? '목표'}: 구멍 요약 문장(holes.text)이 없어요.`);
    checks.push(line(goal.holes.text, holeTests(goal.holes)));
  }
  if (goal.patterns?.none) {
    checks.push(
      line('무늬가 없어요', [
        ({ patterns }) => (patterns.length ? fail('민무늬토기는 무늬가 없어요. 다시 만들 때는 무늬를 새기지 마세요.') : PASS),
      ]),
    );
  }
  return checks;
}

// parts: 부분이 있는 레벨이면 부분마다 { radii, rings }. 부분의 조건은 그 부분의 모양으로 판정한다.
export function judge(checks, radii, holes, patterns = [], parts = []) {
  const ctx = { radii, holes, patterns, m: measure(radii) };
  const partCtx = parts.map((p) => {
    const r = stretch(p.radii, p.rings);
    return { radii: r, holes: [], patterns: [], m: measure(r) };
  });
  const results = checks.map((c) => c.test(c.part == null ? ctx : partCtx[c.part]));
  return { pass: results.every((r) => r.ok !== false), results };
}
