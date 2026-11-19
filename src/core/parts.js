import { HEIGHT, RINGS, ringY, topY, radiusAt } from './pottery.js';

// 부분(레벨 3: 받침 기둥 + 접시)의 단면 계산. 부분은 rings 개 고리까지만 쌓는다.
// 반지름 배열은 모두 RINGS 길이이고, 고리 높이는 ringY 를 따른다.

const tOf = (i) => i / (RINGS - 1);

// 부분 높이를 0~100% 로 보고 고리 RINGS 개로 다시 나눈다. 온 높이 토기와 같은 판정을 쓰기 위해서다.
export function stretch(radii, rings) {
  const h = ringY(rings - 1);
  return Float32Array.from({ length: RINGS }, (_, i) => radiusAt(radii, tOf(i) * h));
}

// stretch 의 반대: 높이 0~100% 기준 반지름(guide)을 부분 높이(rings 고리)에 맞춰 줄인다. 그 위 고리는 맨 위 값.
export function squeeze(full, rings) {
  const h = ringY(rings - 1);
  return Float32Array.from({ length: RINGS }, (_, i) => radiusAt(full, (Math.min(ringY(i), h) / h) * HEIGHT));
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

// list: 부분마다 반지름 배열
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

// 힌트 그림용: 부분들({ radii, rings })을 아래부터 이어 붙인 단면을 온 높이(HEIGHT)에 맞춰 줄인다.
export function joinedProfile(list) {
  const hs = list.map((p) => topY(p.rings));
  const total = hs.reduce((a, b) => a + b);
  return Float32Array.from({ length: RINGS }, (_, i) => {
    let y = tOf(i) * total;
    let k = 0;
    while (k < list.length - 1 && y > hs[k]) y -= hs[k++];
    return radiusAt(list[k].radii, y);
  });
}
