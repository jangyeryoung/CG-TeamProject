import { topY, STACK_RINGS } from '../../core/pottery.js';
import { dropRing } from '../world.js';
import { state, snapshot, pushHistory, maxBuilt } from '../state.js';
import { changed } from '../sync.js';
import { switchPart } from '../phases.js';
import { ui } from '../world.js';
import { MESSAGES } from '../texts.js';
import { LEVELS } from '../../core/goals.js';

// 쌓기: 지금 입구 반지름 그대로의 흙 고리(새 층)를 위에서 떨어뜨리고, 닿으면 토기의 새 층으로 합친다.
// 아래 층들은 그대로 두고 조작할 수 있는 부분만 늘어난다.

const DROP_H = 0.7; // 새 흙 고리가 입구 위 이만큼 높이에서 떨어진다
const DROP_MS = 450; // 떨어지는 시간

let drop = null; // 떨어지는 중이면 { start, built(닿은 뒤 쌓은 고리 수) }

export function isDropping() {
  return drop !== null;
}

export function startStack() {
  pushHistory(snapshot());
  const built = Math.min(state.built + STACK_RINGS, maxBuilt());
  dropRing.show(state.radii[state.built - 1], topY(state.built), topY(built));
  dropRing.setLift(DROP_H);
  drop = { start: performance.now(), built };
}

// 떨어지는 흙 고리가 입구에 닿으면 토기의 새 층이 된다. 떨어지는 중이 아니면 아무것도 하지 않는다.
export function landStack() {
  if (!drop) return;
  state.built = drop.built;
  drop = null;
  dropRing.hide();
  changed();
  // 제기형: 받침 기둥을 끝까지 쌓으면 잠시 뒤 접시로 넘어간다.
  if (state.phase === 'shape' && state.part === 0 && LEVELS[state.level].parts && state.built >= maxBuilt()) {
    setTimeout(() => {
      if (state.phase !== 'shape' || state.part !== 0 || state.built < maxBuilt()) return; // 그 사이 바뀌었으면 하지 않는다
      switchPart(1);
      ui.toast(MESSAGES.partDone);
    }, 700);
  }
}

// 레벨을 새로 시작할 때: 떨어지던 고리를 쌓지 않고 치운다.
export function cancelStack() {
  drop = null;
  dropRing.hide();
}

// 매 프레임: 중력처럼 점점 빨라지며 떨어진다.
export function updateDrop(now) {
  if (!drop) return;
  const t = Math.min((now - drop.start) / DROP_MS, 1);
  dropRing.setLift(DROP_H * (1 - t * t));
  if (t >= 1) landStack();
}
