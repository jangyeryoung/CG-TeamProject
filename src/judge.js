import { HEIGHT, RINGS, HOLE_SIZES } from './pottery.js';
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
// basis: 화면에 보일 기준 이름(예: '몸통의 50~70%')
export const FEATURES = {
  mouthRatio: { label: '입구 너비', basis: '몸통의', of: 'mouth', per: 'body' },
  neckRatio: { label: '목 너비', basis: '몸통의', of: 'neck', per: 'body' },
  baseRatio: { label: '바닥 너비', basis: '몸통의', of: 'base', per: 'body' },
  bodyWidth: { label: '몸통 너비', basis: '높이의', of: 'body' },
  bellyHeight: { label: '볼록한 곳 높이', basis: '높이의', of: 'bellyHeight' },
};

const OUTLINE_REGIONS = [
  ['아랫부분을', 0, 0.3],
  ['몸통을', 0.3, 0.6],
  ['어깨를', 0.6, 0.8],
  ['목과 입구를', 0.8, 1.01],
];

const pct = (v) => `${Math.round(v * 100)}%`;
const tOf = (i) => i / (RINGS - 1);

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

// 조건 목록: 화면 표시(label, detail)와 판정(test)을 한곳에서 정의한다.
export function buildChecks(goal) {
  const S = TOLERANCE_SCALE;
  const guide = guideRadii(goal);
  const gm = measure(guide);
  const checks = [];

  for (const rule of goal.shape) {
    if (rule.outline) {
      const tol = rule.tolerance * S;
      checks.push({
        label: '전체 윤곽',
        detail: '점선 모양과 비슷하게',
        test: ({ radii }) => {
          let sq = 0;
          for (let i = 0; i < RINGS; i++) sq += (radii[i] - guide[i]) ** 2;
          if (Math.sqrt(sq / RINGS) / HEIGHT <= tol) return PASS;
          let worst = null;
          for (const [name, from, to] of OUTLINE_REGIONS) {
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
        },
      });
      continue;
    }
    const f = FEATURES[rule.feature];
    if (!f) throw new Error(`알 수 없는 모양 조건: ${rule.feature}`);
    const lo = rule.target - rule.tolerance * S;
    const hi = rule.target + rule.tolerance * S;
    checks.push({
      label: f.label,
      detail: `${f.basis} ${pct(lo)}~${pct(hi)}`,
      test: ({ m }) => {
        const v = featureValue(f, m);
        if (v < lo) return fail(featureHint(f, m, gm, false));
        if (v > hi) return fail(featureHint(f, m, gm, true));
        return PASS;
      },
    });
  }

  if (goal.holes) {
    const spec = goal.holes;
    const [min, max] = Array.isArray(spec.count) ? spec.count : [spec.count, spec.count];
    checks.push({
      label: '구멍 개수',
      detail: min === max ? `${min}개` : `${min}~${max}개`,
      test: ({ holes }) => {
        if (holes.length < min) return fail(`구멍을 ${min - holes.length}개 더 뚫어 주세요.`);
        if (holes.length > max) return fail(`구멍이 ${holes.length - max}개 많아요. 다시 만들 때는 ${min === max ? `${min}개` : `${min}~${max}개`}만 뚫어 주세요.`);
        return PASS;
      },
    });
    if (spec.size) {
      const allowed = [].concat(spec.size);
      const names = allowed.map((s) => `'${HOLE_SIZES[s].label}'`).join(' 또는 ');
      checks.push({
        label: '구멍 크기',
        detail: names,
        test: ({ holes }) => {
          if (!holes.length) return SKIP;
          const wrong = holes.filter((h) => !allowed.includes(h.size)).length;
          return wrong ? fail(`다른 크기 구멍이 ${wrong}개 있어요. 다시 만들 때는 ${names} 크기로 뚫어 주세요.`) : PASS;
        },
      });
    }
    if (spec.band) {
      const { from, to, label } = spec.band;
      const tol = (spec.band.tolerance ?? 0.03) * S;
      checks.push({
        label: '구멍 위치',
        detail: `${label} (높이 ${pct(from)}~${pct(to)})`,
        test: ({ holes }) => {
          if (!holes.length) return SKIP;
          const out = holes.filter((h) => h.y / HEIGHT < from - tol || h.y / HEIGHT > to + tol).length;
          return out ? fail(`구멍을 ${label}에 만들어 주세요. 지금 ${out}개가 벗어나 있어요.`) : PASS;
        },
      });
    }
    if (spec.level) {
      const tol = spec.level * S;
      checks.push({
        label: '구멍 높이 맞추기',
        detail: '같은 높이에 나란히',
        test: ({ holes }) => {
          if (holes.length < 2) return SKIP;
          const ts = holes.map((h) => h.y / HEIGHT);
          return Math.max(...ts) - Math.min(...ts) <= tol ? PASS : fail('구멍들을 같은 높이에 나란히 뚫어 주세요.');
        },
      });
    }
  }
  if (goal.patterns?.none) {
    checks.push({
      label: '무늬',
      detail: '새기지 않기',
      test: ({ patterns }) => (patterns.length ? fail('민무늬토기는 무늬가 없어요. 다시 만들 때는 무늬를 새기지 마세요.') : PASS),
    });
  }
  return checks;
}

export function judge(checks, radii, holes, patterns = []) {
  const ctx = { radii, holes, patterns, m: measure(radii) };
  const results = checks.map((c) => c.test(ctx));
  return { pass: results.every((r) => r.ok !== false), results };
}
