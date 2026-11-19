// 재료 준비(모양 잡기 전의 다섯 장면): 점토 캐기 → 불순물 골라내기 → 물 넣기 → 반죽하기 → 흙띠 만들기.
// 장면 순서와 목표 수치, 진행 계산(순수 계산, 화면과 무관).

export const PREP_STEPS = ['dig', 'sift', 'water', 'knead', 'coil'];

export const DIG_GOAL = 5; // 캐서 바구니에 담을 점토 덩이 수
export const SIFT_GOAL = 6; // 골라낼 불순물 수(돌 3, 나뭇가지 2, 뿌리 1)

// ── 물 넣기 ────────────────────────────────────────────────────
// 누르고 있으면 물기가 오른다. 알맞은 칸에서 손을 떼고 잠깐 있으면 끝난다.
// 너무 많이 부으면 조금씩 말라 알맞은 칸으로 돌아온다(실패는 없다).
export const WATER_START = 0.1; // 처음 물기(0~1)
export const WATER_POUR = 0.2; // 붓는 동안 1초에 오르는 물기
export const WATER_DRY = 0.1; // 너무 질 때 1초에 마르는 물기
export const WATER_ZONE = { from: 0.5, to: 0.72 }; // 알맞은 물기
export const WATER_SETTLE_S = 0.8; // 알맞은 칸에서 붓지 않고 이만큼 있으면 끝

export function waterLevel(level) {
  if (level < WATER_ZONE.from) return 'dry';
  if (level > WATER_ZONE.to) return 'wet';
  return 'ok';
}

// water = { level(물기), settled(알맞은 칸에서 붓지 않고 있었던 초) }, pouring: 붓는 중인지, dt: 초
export function stepWater(water, pouring, dt) {
  let level = water.level;
  if (pouring) level = Math.min(1, level + WATER_POUR * dt);
  else if (level > WATER_ZONE.to) level = Math.max(WATER_ZONE.to, level - WATER_DRY * dt);
  const settled = !pouring && waterLevel(level) === 'ok' ? water.settled + dt : 0;
  return { level, settled };
}

// ── 반죽 ───────────────────────────────────────────────────────
export const KNEAD_GOAL = 12; // 고르게 섞일 때까지 흙 위를 문지르는 거리(월드 단위)
export const KNEAD_FOLD = 1.5; // 이만큼 문지를 때마다 한 번 접어 돌린다

// ── 흙띠 ───────────────────────────────────────────────────────
// 굴린 만큼 길어지고, 흙의 양은 그대로라 길어질수록 가늘어진다.
export const COIL_START = 0.9; // 처음 떼어 낸 반죽의 길이
export const COIL_GOAL = 3.2; // 다 만든 흙띠의 길이
export const COIL_GAIN = 0.24; // 굴린 거리 1 에 늘어나는 길이
const COIL_START_RADIUS = 0.33;

export function coilRadius(length) {
  return COIL_START_RADIUS * Math.sqrt(COIL_START / length);
}

// dz: 판 위에서 굴린 거리(앞뒤 어느 쪽이든)
export function rollCoil(length, dz) {
  return Math.min(COIL_GOAL, length + COIL_GAIN * Math.abs(dz));
}
