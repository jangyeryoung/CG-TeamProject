import { pinchZoom } from '../render/scene.js';
import { stage, pottery, marks, campfire, canvas, ui } from './world.js';
import { state } from './state.js';
import { wallUnder } from './sync.js';
import { pokeIdle, countdownShown, setCountdown } from './screens.js';
import { tryStartDeform, applyDeform, finishDeform, edgeGrab, showGrabArea } from './stages/shape.js';
import { previewHole, finishHole } from './stages/hole.js';
import { carve, finishPattern, cancelPattern } from './stages/pattern.js';
import { smoothAt, showSmoothArea, finishSmooth } from './stages/smooth.js';
import { dragJoin } from './stages/join.js';
import { landStack } from './stages/stack.js';
import { prepActive, prepDown, prepMove, prepUp } from './stages/prep.js';

// 포인터 입력: 누른 곳과 지금 도구에 따라 작업(op)을 정하고, 움직임·뗌을 그 단계의 함수로 보낸다.
// 한 번에 하나의 포인터만 작업(op)을 가진다. 작업 중 다른 손가락은 무시한다.
let op = null;
let hover = null; // 마우스 hover 위치(개발용 미리보기)

export function currentOp() {
  return op;
}

// 모든 포인터 입력은 무조작 타이머를 다시 잰다.
for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
  canvas.addEventListener(type, () => pokeIdle(performance.now()));
}

// 확대·축소 도구: 한 손가락은 회전, 두 번째 손가락이 닿으면 핀치.
const gapOf = (o) => {
  const [a, b] = [...o.pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
};

function startPinch(o, e) {
  canvas.setPointerCapture(e.pointerId);
  o.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  o.mode = 'pinch';
  o.startGap = Math.max(gapOf(o), 1);
  o.startZoom = stage.userZoom;
}

canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (op?.kind === 'pinch' && op.mode === 'orbit' && !op.pointers.has(e.pointerId)) {
    startPinch(op, e);
    return;
  }
  if (op) return;
  const x = e.clientX;
  const y = e.clientY;
  canvas.setPointerCapture(e.pointerId);
  if (countdownShown()) {
    // 경고 중 누르면 하던 곳에서 계속한다. 이 누름은 아래 화면을 건드리지 않는다.
    setCountdown(null);
    op = { kind: 'poke' };
  } else if (ui.pointerDown(x, y)) {
    op = { kind: 'ui' };
  } else if (prepActive()) {
    // 재료 준비 장면: 토기 도구 대신 그 장면의 조작으로 보낸다(화면을 돌려 볼 수 없다).
    op = { kind: 'prep' };
    prepDown(x, y);
  } else {
    stage.finishTween();
    landStack(); // 떨어지는 중에 토기를 만지면 먼저 쌓기를 마친다
    const hit = state.tool === 'hole' || state.tool === 'pattern' || state.tool === 'smooth' ? stage.pick(x, y, pottery.mesh) : null;
    op = state.tool === 'shape' ? tryStartDeform(x, y) : null;
    // 굽기: 모닥불을 누르고 있는 동안 불이 세진다(프레임마다 updateFire 가 op 를 본다).
    if (!op && state.tool === 'fire' && stage.pick(x, y, campfire.hitArea)) op = { kind: 'fire' };
    if (!op && hit && state.tool === 'hole') {
      op = { kind: 'hole', x, y, pending: false };
      previewHole(op, x, y);
    }
    if (!op && hit && state.tool === 'pattern') {
      op = { kind: 'pattern', stroke: { kind: state.patternKind, points: [] }, x, y, pending: false };
      carve(op);
    }
    if (!op && hit && state.tool === 'smooth') {
      op = { kind: 'smooth', base: state.radii.slice(), x, y, lastX: null, lastY: null, travel: 0, limited: null, pending: false };
      smoothAt(op);
    }
    if (!op && state.tool === 'join' && !state.joined) op = { kind: 'join', lastY: y };
    if (!op && state.tool === 'zoom') op = { kind: 'pinch', mode: 'orbit', pointers: new Map([[e.pointerId, { x, y }]]) };
    // 굽기 단계는 화면을 돌려 볼 수 없다(카메라 고정): 모닥불 밖을 눌러도 아무 일도 없다.
    op ??= state.tool === 'fire' ? { kind: 'poke' } : { kind: 'orbit', lastX: x, lastY: y };
  }
  op.id = e.pointerId;
  hover = null;
});

canvas.addEventListener('pointermove', (e) => {
  if (!op) {
    if (e.pointerType === 'mouse') hover = { x: e.clientX, y: e.clientY };
    return;
  }
  const x = e.clientX;
  const y = e.clientY;
  if (op.kind === 'pinch') {
    const p = op.pointers.get(e.pointerId);
    if (!p) return;
    if (op.mode === 'orbit') stage.rotateBy(x - p.x, y - p.y);
    Object.assign(p, { x, y });
    if (op.mode === 'pinch') {
      stage.setZoom(pinchZoom(op.startZoom, op.startGap, gapOf(op)));
      ui.update({ zoom: stage.userZoom });
    }
    return;
  }
  if (e.pointerId !== op.id) return;
  if (op.kind === 'ui') ui.pointerMove(x, y);
  else if (op.kind === 'prep') prepMove(x, y);
  else if (op.kind === 'join') dragJoin(op, y);
  else if (op.kind === 'orbit') {
    stage.rotateBy(x - op.lastX, y - op.lastY);
    op.lastX = x;
    op.lastY = y;
  } else {
    // 변형·구멍 미리보기·무늬·다듬기는 프레임마다 한 번만 계산한다(runFrame).
    op.x = x;
    op.y = y;
    op.pending = true;
  }
});

function endPointer(e, cancelled) {
  if (op?.kind === 'pinch') {
    // 두 손가락 중 하나를 떼면 핀치를 끝내고, 남은 손가락은 모두 뗄 때까지 무시한다.
    if (!op.pointers.delete(e.pointerId)) return;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    op.mode = 'ignore';
    if (!op.pointers.size) op = null;
    return;
  }
  if (!op || e.pointerId !== op.id) return;
  const o = op;
  op = null;
  if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  if (o.kind === 'orbit') marks.hide(); // 잡을 수 없는 곳을 눌러 띄운 붉은 표시를 지운다.
  else if (o.kind === 'prep') prepUp(cancelled);
  else if (o.kind === 'ui') {
    if (cancelled) ui.pointerCancel();
    else ui.pointerUp(e.clientX, e.clientY);
  } else if (o.kind === 'deform') {
    // 취소되어도 지금까지 보이는 모양을 그대로 확정한다(예고 없이 사라지지 않게).
    if (!cancelled) o.x = e.clientX;
    finishDeform(o);
  } else if (o.kind === 'smooth') {
    finishSmooth(o); // 취소되어도 지금까지 다듬은 모양을 그대로 확정한다.
  } else if (o.kind === 'hole') {
    if (cancelled) {
      marks.hide(); // 손을 떼지 않은 구멍은 만들지 않는다.
      return;
    }
    previewHole(o, e.clientX, e.clientY);
    finishHole(o);
  } else if (o.kind === 'pattern') {
    if (cancelled) {
      cancelPattern();
      return;
    }
    o.x = e.clientX;
    o.y = e.clientY;
    carve(o);
    finishPattern(o);
  }
}
canvas.addEventListener('pointerup', (e) => endPointer(e, false));
canvas.addEventListener('pointercancel', (e) => endPointer(e, true));
canvas.addEventListener('lostpointercapture', (e) => endPointer(e, true));
canvas.addEventListener('pointerleave', () => {
  hover = null;
  if (!op) marks.hide();
});

// 화면이 바뀔 때: 진행 중인 작업을 끝낸다(변형은 확정, 구멍·무늬는 취소).
export function cancelOp() {
  if (op?.kind === 'pinch') for (const id of [...op.pointers.keys()]) endPointer({ pointerId: id }, true);
  else if (op) endPointer({ pointerId: op.id }, true);
}

// 브라우저 기본 확대·스크롤·길게 누르기 메뉴가 편집에 끼어들지 않게 막는다.
for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'contextmenu', 'selectstart']) {
  document.addEventListener(type, (e) => e.preventDefault());
}
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
window.addEventListener('wheel', (e) => e.ctrlKey && e.preventDefault(), { passive: false });

// 매 프레임: 모아 둔 움직임을 한 번 계산하고, 누르지 않았으면 마우스 hover 미리보기를 갱신한다.
export function runFrame() {
  if (op?.pending) {
    op.pending = false;
    if (op.kind === 'deform') applyDeform(op);
    else if (op.kind === 'hole') previewHole(op, op.x, op.y);
    else if (op.kind === 'pattern') carve(op);
    else if (op.kind === 'smooth') smoothAt(op);
  }
  if (!op && hover) updateHover();
}

// 마우스 hover 미리보기(터치에는 hover 가 없으므로 누를 때 미리보기를 띄운다)
function updateHover() {
  const { x, y } = hover;
  hover = null;
  if (prepActive()) return; // 재료 준비 장면에는 토기 미리보기가 없다
  if (ui.covers(x, y)) {
    marks.hide();
    return;
  }
  if (state.tool === 'hole') {
    previewHole({}, x, y);
    return;
  }
  if (state.tool === 'smooth') {
    const { wall } = wallUnder(x, y);
    if (wall && !wall.inner) showSmoothArea(wall.y);
    else marks.hide();
    return;
  }
  if (state.tool !== 'shape') {
    marks.hide();
    return;
  }
  const grab = edgeGrab(x, y);
  if (grab) showGrabArea(grab);
  else marks.hide();
}
