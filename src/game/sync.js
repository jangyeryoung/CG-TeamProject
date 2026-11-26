import { LEVELS } from '../core/goals.js';
import { topY, FLOOR, HEIGHT, HOLE_SIZES, holeSlots, wallAt, checkNewHole } from '../core/pottery.js';
import { stage, pottery, marks, ui } from './world.js';
import { state, snapshot, pushHistory, canUndo, chartState, hintLive, partReady } from './state.js';
import { HINTS, PART_HINTS } from './texts.js';

// 상태를 화면(토기 메시·편집 표시·UI)에 반영한다.

// 토기 메시를 다시 그린다. 붙인 뒤에는 합친 단면을 메시 하나로 그려 이음매에 선이 생기지 않게 하고,
// 안쪽 바닥은 접시 바닥 높이에 둔다(그 아래 기둥은 속이 찬 것으로 그린다).
export function drawPot(patterns) {
  const floorY = state.merged ? topY(LEVELS[state.level].parts[0].rings) + FLOOR : FLOOR;
  pottery.update(state.radii, state.built, state.holes, patterns, floorY);
}

export function changed() {
  drawPot(state.patterns);
  ui.update({ ...chartState(), holes: state.holes, canUndo: canUndo(), live: hintLive(), partReady: partReady() });
  updateSlots();
}

// 드래그로 바꾼 모양(변형·다듬기)을 확정한다. 시작 모양(base)과 달라졌을 때만 되돌리기 기록을 남긴다.
export function commitShape(base) {
  if (!state.radii.some((v, i) => Math.abs(v - base[i]) > 1e-5)) return;
  pushHistory({ ...snapshot(), radii: base });
  changed();
}

// '채우기'를 누르면 구멍이 뚫릴 자리까지 모두 뚫은 구멍 목록(구멍 뚫기 도구가 아니거나 구멍 높이 정보가 없으면 null)
export function fillTarget() {
  const band = LEVELS[state.level].holes?.band;
  if (state.tool !== 'hole' || !band) return null;
  const slots = holeSlots(state.radii, ((band.from + band.to) / 2) * HEIGHT, HOLE_SIZES[state.holeSize].rho);
  let holes = state.holes;
  for (const s of slots) {
    const hole = { ...s, size: state.holeSize };
    if (!checkNewHole(state.radii, holes, hole, state.built)) holes = [...holes, hole];
  }
  return holes;
}

// 구멍이 3개 이상이고 더 채울 자리가 남아 있으면 true (채우기 버튼이 깜빡이는 조건)
export function canFill() {
  const target = fillTarget();
  return state.holes.length >= 3 && Boolean(target) && target.length > state.holes.length;
}

// 구멍 도구를 쓰는 동안 레벨의 구멍 높이(band 가운데)에 뚫어야 할 자리를 희미하게 보여 준다.
// 자리 크기는 고른 구멍 크기를 따른다.
export function updateSlots() {
  ui.update({ fillReady: canFill() });
  const band = LEVELS[state.level].holes?.band;
  if (state.tool !== 'hole' || !band) {
    marks.hideSlots();
    return;
  }
  const y = ((band.from + band.to) / 2) * HEIGHT;
  marks.showSlots(state.radii, holeSlots(state.radii, y, HOLE_SIZES[state.holeSize].rho), state.holes);
}

export function setTool(tool) {
  state.tool = tool;
  updateSlots();
  marks.hide();
  stage.setMode(tool);
  const hint = tool === 'shape' && LEVELS[state.level].parts ? PART_HINTS[state.part] : HINTS[tool];
  ui.update({ tool, hint });
}

// 화면 (x, y) 아래의 토기(hit)와 옆벽(wall: 표면 좌표·면, 옆벽이 아니면 null)
export function wallUnder(x, y) {
  const hit = stage.pick(x, y, pottery.mesh);
  return { hit, wall: hit && wallAt(state.radii, hit.point, state.built) };
}
