import * as THREE from 'three';

// 굽기 단계: 모닥불 위에 토기를 올려 굽는다.
// 모닥불을 누르고 있으면 불이 세지고, 떼고 있으면 조금씩 약해진다.
// 불 세기가 알맞은 구간에 있었던 시간을 모두 합쳐 FIRE_GOAL_S 초가 되면 다 구워진다.

export const HEAT_START = 0.2; // 굽기 단계를 시작할 때 불 세기(0~1)
export const HEAT_UP = 0.45; // 누르는 동안 1초에 오르는 불 세기
export const HEAT_DOWN = 0.12; // 떼고 있는 동안 1초에 줄어드는 불 세기
export const HEAT_ZONE = { from: 0.55, to: 0.8 }; // 알맞은 불 세기
export const FIRE_GOAL_S = 10;

// fire = { heat, baked(알맞은 구간에 있었던 초) }, held: 모닥불을 누르고 있는지, dt: 초
export function stepFire(fire, held, dt) {
  const heat = THREE.MathUtils.clamp(fire.heat + (held ? HEAT_UP : -HEAT_DOWN) * dt, 0, 1);
  const ok = heatLevel(heat) === 'ok';
  return { heat, baked: Math.min(FIRE_GOAL_S, fire.baked + (ok ? dt : 0)) };
}

export function heatLevel(heat) {
  if (heat < HEAT_ZONE.from) return 'low';
  if (heat > HEAT_ZONE.to) return 'high';
  return 'ok';
}
