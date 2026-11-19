import { appendPoint, splitStroke } from '../../core/patterns.js';
import { patternTex, ui } from '../world.js';
import { state, snapshot, pushHistory } from '../state.js';
import { changed, wallUnder } from '../sync.js';
import { MESSAGES } from '../texts.js';

// 무늬 도구: 바깥 옆면을 맞히면 점을 더해 바로 덧그리고, 벗어나면 null 로 획을 끊는다.
export function carve(o) {
  const { wall } = wallUnder(o.x, o.y);
  const pts = o.stroke.points;
  if (wall && !wall.inner) {
    if (appendPoint(state.radii, o.stroke, wall.y, wall.theta)) patternTex.draw(state.radii, state.patterns, o.stroke);
  } else if (pts.at(-1)) pts.push(null);
}

// 한 번 그은 것(누름~뗌)은 여러 조각으로 나뉘어도 되돌리기 한 번에 지워진다.
export function finishPattern(o) {
  const parts = splitStroke(o.stroke.points);
  if (!parts.length) {
    ui.toast(MESSAGES.notWall);
    return;
  }
  pushHistory(snapshot());
  state.patterns = [...state.patterns, ...parts.map((points) => ({ kind: o.stroke.kind, points }))];
  changed();
}

// 손을 떼지 않은 획은 남기지 않는다.
export function cancelPattern() {
  patternTex.draw(state.radii, state.patterns);
}
