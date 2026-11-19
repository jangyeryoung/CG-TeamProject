import * as THREE from 'three';
import { deformProfile, isNearEdge, ringY, topY, softness, grabMinY, deformWeights } from '../../core/pottery.js';
import { stage, marks, ui } from '../world.js';
import { state, chartState, hintLive } from '../state.js';
import { drawPot, commitShape } from '../sync.js';
import { MESSAGES } from '../texts.js';

// 모양 도구: 옆면 윤곽을 잡고 좌우로 끌어 넓히거나 좁힌다. 최근에 쌓은 세 층만 잡을 수 있다.

const EDGE_INSIDE_PX = 44; // 윤곽 안쪽으로 이만큼(화면 px)까지 눌러도 옆면을 잡은 것으로 본다
const EDGE_OUTSIDE_PX = 28; // 윤곽 바깥쪽 허용 폭(손가락 하나 폭)

// 드래그 평면 위에서 윤곽 끝 근처를 눌렀을 때만 (y, 평면 점) 을 돌려준다.
// 가운데를 누르면 변형 방향이 모호하므로 null 을 돌려주어 회전으로 넘긴다.
// 윤곽 끝이어도 최근 세 층보다 아래면 { locked: true } 를 돌려준다(잡지 않고 회전으로 넘긴다).
export function edgeGrab(x, y) {
  const { plane, right } = stage.dragFrame();
  const p = stage.ray(x, y).intersectPlane(plane, hitPoint);
  if (!p) return null;
  const wpp = stage.worldPerPixel();
  if (!isNearEdge(state.radii, p.y, p.dot(right), EDGE_INSIDE_PX * wpp, EDGE_OUTSIDE_PX * wpp, state.built)) return null;
  if (p.y < grabMinY(state.built)) return { locked: true, y: p.y };
  return { plane, right, y: p.y };
}

export function tryStartDeform(x, y) {
  const grab = edgeGrab(x, y);
  if (grab?.locked) {
    ui.toast(MESSAGES.hardened);
    showGrabArea(grab); // 누르고 있는 동안 붉게 보여 준다(손을 떼면 사라진다).
  }
  if (!grab || grab.locked) return null;
  const { plane, right } = grab;
  const o = {
    kind: 'deform',
    base: state.radii.slice(),
    yGrab: THREE.MathUtils.clamp(grab.y, ringY(1), topY(state.built)),
    plane,
    right,
    startY: y,
    x,
    pending: false,
    limited: null,
  };
  o.s0 = dragCoord(o, x);
  o.side = Math.sign(o.s0) || 1;
  o.soft = softness(state.built);
  o.weights = deformWeights(o.yGrab, state.built, o.soft);
  marks.showArea(state.radii, o.weights, state.built);
  return o;
}

// 시작할 때의 세로 위치로 광선을 만들어 세로 움직임이 변형에 섞이지 않게 한다.
// 평면 교점이라 손가락이 도자기 윤곽을 벗어나도 계속 계산된다.
const hitPoint = new THREE.Vector3();
function dragCoord(o, x) {
  const p = stage.ray(x, o.startY).intersectPlane(o.plane, hitPoint);
  return p ? p.dot(o.right) : null;
}

export function applyDeform(o) {
  const s = dragCoord(o, o.x);
  if (s === null) return;
  const limited = deformProfile(o.base, state.holes, o.yGrab, o.side * (s - o.s0), state.radii, state.built, o.soft);
  drawPot();
  marks.showArea(state.radii, o.weights, state.built);
  ui.update({ ...chartState(), live: hintLive() });
  if (limited && limited !== o.limited) ui.toast(MESSAGES[limited]);
  o.limited = limited;
}

export function finishDeform(o) {
  applyDeform(o);
  marks.hide();
  commitShape(o.base);
}

// 잡을 수 있는 곳은 실제 변형 세기로, 잡을 수 없는 곳은 누른 높이 둘레를 붉게(굳기와 상관없이 잘 보이게) 칠한다.
export function showGrabArea(grab) {
  const y = THREE.MathUtils.clamp(grab.y, ringY(1), topY(state.built));
  if (grab.locked) marks.showArea(state.radii, deformWeights(y, state.built), state.built, true);
  else marks.showArea(state.radii, deformWeights(y, state.built, softness(state.built)), state.built);
}
