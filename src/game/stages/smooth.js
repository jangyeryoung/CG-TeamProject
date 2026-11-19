import { smoothProfile, deformWeights, SMOOTH_SIGMA } from '../../core/pottery.js';
import { LEVELS } from '../../core/goals.js';
import { mergeParts, mergedRings } from '../../core/parts.js';
import { pottery, standView, marks, ui } from '../world.js';
import { state, chartState, hintLive } from '../state.js';
import { drawPot, commitShape, wallUnder } from '../sync.js';
import { savePart } from '../phases.js';
import { MESSAGES } from '../texts.js';

// 다듬기 도구: 바깥 옆면을 문지르는 동안 손가락 아래 좁은 띠를 다듬고, 그 범위를 그라데이션으로 보여 준다.
// 손가락이 움직인 거리만큼만 다듬는다(가만히 누르고 있으면 바뀌지 않는다).

const SMOOTH_STEP_PX = 6; // 손가락이 이만큼(화면 px) 움직일 때마다 한 번 다듬는다
const SMOOTH_MAX_STEPS = 4; // 한 프레임에 다듬는 최대 횟수

// 붙인 토기 다듬기(부분이 있는 레벨): 두 부분을 한 단면으로 합쳐 이음매까지 한 번에 다듬는다.
export function mergeForSmooth() {
  const parts = LEVELS[state.level].parts;
  savePart();
  state.radii = mergeParts(parts, state.parts.map((p) => p.radii));
  state.built = mergedRings(parts);
  state.merged = true;
  standView.group.visible = false; // 붙인 토기는 pottery 한 메시로 그린다(sync.js drawPot)
  pottery.group.position.y = 0;
}

export function smoothAt(o) {
  const { wall } = wallUnder(o.x, o.y);
  if (!wall || wall.inner) {
    marks.hide();
    o.lastX = null;
    return;
  }
  if (o.lastX != null) o.travel += Math.hypot(o.x - o.lastX, o.y - o.lastY);
  o.lastX = o.x;
  o.lastY = o.y;
  const steps = Math.min(Math.floor(o.travel / SMOOTH_STEP_PX), SMOOTH_MAX_STEPS);
  o.travel = steps === SMOOTH_MAX_STEPS ? 0 : o.travel - steps * SMOOTH_STEP_PX;
  let limited = null;
  for (let k = 0; k < steps; k++) limited = smoothProfile(state.radii, state.holes, wall.y, state.built) ?? limited;
  if (steps) {
    drawPot();
    ui.update({ ...chartState(), live: hintLive() });
  }
  if (limited && !o.limited) ui.toast(MESSAGES[limited]);
  o.limited = limited;
  showSmoothArea(wall.y);
}

export function showSmoothArea(y) {
  marks.showArea(state.radii, deformWeights(y, state.built, null, SMOOTH_SIGMA), state.built);
}

export function finishSmooth(o) {
  marks.hide();
  commitShape(o.base);
}
