import * as THREE from 'three';
import { topY } from '../../core/pottery.js';
import { stage, pottery, standView, ui } from '../world.js';
import { state } from '../state.js';
import { savePart } from '../phases.js';
import { MESSAGES } from '../texts.js';

// 붙이기(레벨 3): 위에 떠 있는 접시를 손가락으로 끌어 내려 받침 기둥에 붙인다.

const JOIN_LIFT = 0.35; // 붙이기 단계 처음에 접시가 받침 기둥 위로 떠 있는 높이
const JOIN_SNAP = 0.06; // 접시가 이만큼 가까워지면 붙는다

// 받침 기둥을 보이고, 접시(위 부분)를 지금 토기로 불러 그 위에 띄운다.
export function startJoin() {
  savePart();
  state.part = state.parts.length - 1;
  state.radii = state.parts[state.part].radii.slice();
  state.built = state.parts[state.part].built;
  standView.update(state.parts[0].radii, state.parts[0].built, []);
  standView.group.visible = true;
  state.lift = JOIN_LIFT;
  state.joined = false;
  placeDish();
}

function placeDish() {
  pottery.group.position.y = topY(state.parts[0].built) + state.lift;
}

// 손가락을 내린 만큼 접시를 내린다(올리면 처음 높이까지 다시 뜬다). 충분히 가까워지면 붙는다.
export function dragJoin(o, y) {
  if (state.joined) return;
  state.lift = THREE.MathUtils.clamp(state.lift - (y - o.lastY) * stage.worldPerPixel(), 0, JOIN_LIFT);
  o.lastY = y;
  if (state.lift < JOIN_SNAP) {
    state.lift = 0;
    state.joined = true;
    ui.toast(MESSAGES.joined);
  }
  placeDish();
}
