import { checkNewHole, HOLE_SIZES, HEIGHT, holeSlots, holeDistance, radiusAt } from '../../core/pottery.js';
import { LEVELS } from '../../core/goals.js';
import { marks, ui } from '../world.js';
import { state, snapshot, pushHistory } from '../state.js';
import { changed, wallUnder, fillTarget } from '../sync.js';
import { MESSAGES } from '../texts.js';

// 구멍 도구: 누른 채 위치를 맞추고, 손을 떼면 뚫는다.

// 누른 곳의 구멍 후보를 만들고 미리보기를 보여 준다.
export function previewHole(o, x, y) {
  const { hit, wall } = wallUnder(x, y);
  o.onPot = Boolean(hit);
  if (!wall) {
    o.candidate = null;
    marks.hide();
    return;
  }
  const size = state.holeSize;
  o.candidate = { y: wall.y, theta: wall.theta, rho: HOLE_SIZES[size].rho, size };
  const band = LEVELS[state.level].holes?.band;
  if (band) {
    const sy = ((band.from + band.to) / 2) * HEIGHT;
    const R = radiusAt(state.radii, sy);
    let best = null;
    let bd = Infinity;
    for (const s of holeSlots(state.radii, sy, o.candidate.rho)) {
      const d = holeDistance(s, R, wall.y, wall.theta);
      if (d < bd) { bd = d; best = s; }
    }
    if (best && bd < o.candidate.rho * 3) o.candidate = { ...best, size };
  }
  o.reason = checkNewHole(state.radii, state.holes, o.candidate, state.built);
  marks.showHole(state.radii, o.candidate, !o.reason, wall.inner);
}

export function finishHole(o) {
  marks.hide();
  if (!o.candidate) {
    ui.toast(o.onPot ? MESSAGES.notWall : MESSAGES.offPot);
    return;
  }
  if (o.reason) {
    ui.toast(MESSAGES[o.reason]);
    return;
  }
  pushHistory(snapshot());
  state.holes = [...state.holes, o.candidate];
  changed();
}

export function fillHoles() {
  if (state.holes.length < 3) { ui.toast(MESSAGES.fillNeed); return; }
  const holes = fillTarget();
  if (!holes || holes.length === state.holes.length) return;
  pushHistory(snapshot());
  state.holes = holes;
  changed();
}