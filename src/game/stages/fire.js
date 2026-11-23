import { stepFire, HEAT_START, FIRE_GOAL_S } from '../../core/fire.js';
import { stage, pottery, campfire, ui } from '../world.js';
import { state } from '../state.js';
import { finish } from './result.js';
import { startLoop, stopLoop } from '../sound.js';

// 굽기: 물레 받침을 치우고 토기 아래에 모닥불을 피운다. 모닥불을 누르고 있으면 불이 세진다.

export function startFire() {
  state.fire = { heat: HEAT_START, baked: 0 };
  campfire.group.visible = true;
  stage.showWheel(false);
  ui.update({ fire: state.fire });
  startLoop('fire');
}

// 매 프레임: 불 세기와 구운 시간을 바꾼다. held: 모닥불을 누르고 있는지.
// 다 구워지면 완성한다(finish 가 모닥불을 치운다).
export function updateFire(now, dt, held) {
  if (!campfire.group.visible) return;
  state.fire = stepFire(state.fire, held, dt);
  campfire.update(now, state.fire, pottery.mesh.material);
  ui.update({ fire: state.fire });
  if (state.fire.baked >= FIRE_GOAL_S) {
    stopLoop('fire');
    finish();
  }
}
