import * as THREE from 'three';
import {
  PREP_STEPS, DIG_GOAL, SIFT_GOAL, stepWater, WATER_START, WATER_SETTLE_S,
  KNEAD_GOAL, KNEAD_FOLD, COIL_START, COIL_GOAL, coilRadius, rollCoil,
} from '../../core/prep.js';
import { stage, pottery, marks, riverbank, workbench, ui } from '../world.js';
import { PREP, MESSAGES } from '../texts.js';
import { resize } from '../layout.js';
import { setLightPreset } from '../../render/lighting.js';
import { play, startLoop, keepLoop, stopLoop } from '../sound.js';

// 재료 준비: 모양 잡기 전에 차례로 하는 다섯 장면(점토 캐기 → 불순물 골라내기 → 물 넣기 → 반죽하기 → 흙띠 만들기).
// 장면마다 할 일을 마치면 '다음' 버튼이 나오고, 누르면 다음 장면으로 넘어간다(앞으로만 간다).
// 장면의 물체는 render/prep-outdoor.js(강가)·prep-workshop.js(작업판), 화면 UI 는 ui/prep-screen.js.

const GRAB_PX = 64; // 불순물: 손가락에서 이 거리(기준 배율 px) 안의 것을 잡는다
const LIFT_Y = 0.85; // 불순물을 들어 올려 끄는 높이
const KNEAD_Y = 0.45; // 반죽: 누른 곳을 찾는 높이(흙덩이 윗면쯤)
const COIL_Z = { min: -0.45, max: 1.0, start: 0.3 }; // 흙띠가 판 위에서 굴러다니는 앞뒤 범위

let step = -1; // 지금 장면 번호(재료 준비 중이 아니면 -1)
let s = null; // 지금 장면의 진행 상태
let done = false; // 지금 장면의 할 일을 마쳤는지

export function prepActive() {
  return step >= 0;
}

// 화면 (x, y) 가 높이 h 의 수평면과 만나는 점(없으면 null). 돌려주는 벡터는 다음 호출 때 다시 쓰인다.
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hit = new THREE.Vector3();
function onPlane(x, y, h) {
  plane.constant = -h;
  return stage.ray(x, y).intersectPlane(plane, hit);
}

function finish(value) {
  done = true;
  stopLoop('knead');
  stopLoop('coil');
  ui.updatePrep({ done: true, value });
}

// 장면마다: start(처음 상태를 돌려준다), down·move·up(포인터), update(매 프레임)
const SCENES = {
  // 점토 캐기: 강가의 붉은 점토를 누르면 돌괭이를 그곳에 휘둘러 덩이 하나를 캐고, 덩이는 바구니로 날아간다.
  dig: {
    start() {
      riverbank.reset();
      return { dug: 0, landed: 0 };
    },
    down(x, y) {
      const p = stage.pick(x, y, riverbank.mound.mesh);
      if (!p) {
        ui.toast(MESSAGES.digMiss);
        return;
      }
      if (riverbank.busy || s.dug >= DIG_GOAL) return;
      play('dig');
      s.dug++;
      riverbank.dig(p.point, () => {
        s.landed++;
        if (s.landed === DIG_GOAL) finish(s.landed);
        else ui.updatePrep({ value: s.landed });
      });
    },
  },

  // 불순물 골라내기: 돌·나뭇가지·뿌리를 잡아 끌고, 흙 밖에서 놓으면 골라낸 것이 된다(흙 위에서 놓으면 제자리로).
  sift: {
    start() {
      return { removed: 0, held: null, x: 0, y: 0 };
    },
    down(x, y) {
      // 작은 것도 잡기 쉽게, 맞힌 물체가 아니라 화면에서 손가락과 가장 가까운 것을 고른다.
      let near = GRAB_PX * ui.s;
      for (const item of workbench.items) {
        if (item.removed) continue;
        const p = stage.toScreen(item.group.position);
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < near) [near, s.held] = [d, item];
        if (s.held) play('stone');
      }
      this.move(x, y);
    },
    move(x, y) {
      Object.assign(s, { x, y });
      const p = s.held && onPlane(x, y, LIFT_Y);
      if (p) s.held.target.set(THREE.MathUtils.clamp(p.x, -2.2, 2.2), LIFT_Y, THREE.MathUtils.clamp(p.z, -1.35, 1.35));
    },
    up(cancelled) {
      const item = s.held;
      if (!item) return;
      s.held = null;
      // 들고 있는 것은 손가락 아래에 보이므로, 손가락이 흙을 가리키고 있으면 아직 흙 위로 본다.
      if (cancelled || stage.pick(s.x, s.y, workbench.clay.mesh)) {
        item.target.copy(item.home);
        return;
      }
      item.removed = true;
      item.target.copy(item.slot);
      s.removed++;
      if (s.removed === SIFT_GOAL) finish(s.removed);
      else ui.updatePrep({ value: s.removed });
    },
  },

  // 물 넣기: 누르고 있는 동안 물바가지가 기울어 물이 나온다. 규칙은 core/prep.js stepWater.
  water: {
    start() {
      return { level: WATER_START, settled: 0, pouring: false };
    },
    down() {
      s.pouring = true;
      startLoop('water', 0.5);
    },
    up() {
      s.pouring = false;
      stopLoop('water');
    },
    update(dt) {
      if (!done) {
        Object.assign(s, stepWater(s, s.pouring, dt));
        if (s.settled >= WATER_SETTLE_S) finish(s.level);
        else ui.updatePrep({ value: s.level });
      }
      workbench.setWater(s.level, s.pouring && !done);
    },
  },

  // 반죽: 흙 위를 누른 채 문지른 거리만큼 섞인다. 일정 거리마다 한 번 접어 돌린다.
  knead: {
    start() {
      return { travel: 0, last: null };
    },
    down(x, y) {
      s.last = null;
      this.move(x, y);
    },
    move(x, y) {
      const p = onPlane(x, y, KNEAD_Y);
      if (!p || workbench.clay.topAt(p.x, p.z) <= 0) {
        s.last = null; // 흙 밖으로 나가면 누르지 않은 것으로 본다
        workbench.pressClay(null);
        stopLoop('knead');
        return;
      }
      keepLoop('knead');
      if (s.last) s.travel = Math.min(KNEAD_GOAL, s.travel + Math.hypot(p.x - s.last.x, p.z - s.last.z));
      s.last = { x: p.x, z: p.z };
      workbench.pressClay(p.x, p.z);
    },
    up() {
      s.last = null;
      workbench.pressClay(null);
      stopLoop('knead');
    },
    update() {
      const progress = s.travel / KNEAD_GOAL;
      workbench.setKnead(progress, Math.floor(s.travel / KNEAD_FOLD));
      if (done) return;
      if (progress >= 1) finish(1);
      else ui.updatePrep({ value: progress });
    },
  },

  // 흙띠: 반죽을 누른 채 앞뒤로 굴리면 굴린 만큼 길고 가늘어진다. 판 끝에 닿으면 반대로 굴려야 한다.
  coil: {
    start() {
      return { length: COIL_START, z: COIL_Z.start, roll: 0, lastZ: null };
    },
    down(x, y) {
      const p = onPlane(x, y, coilRadius(s.length));
      if (p && Math.abs(p.x - 0.25) < s.length / 2 + 0.4 && Math.abs(p.z - s.z) < 0.6) {
        s.lastZ = p.z;
        keepLoop('coil');
      } else ui.toast(MESSAGES.coilMiss);
    },
    move(x, y) {
      const p = s.lastZ !== null && onPlane(x, y, coilRadius(s.length));
      if (!p) return;
      const z = THREE.MathUtils.clamp(s.z + p.z - s.lastZ, COIL_Z.min, COIL_Z.max);
      s.lastZ = p.z;
      s.roll += (z - s.z) / coilRadius(s.length); // 미끄러지지 않고 구른다
      s.length = rollCoil(s.length, z - s.z);
      s.z = z;
    },
    up() {
      s.lastZ = null;
      stopLoop('coil');
    },
    update() {
      const progress = (s.length - COIL_START) / (COIL_GOAL - COIL_START);
      workbench.setCoil(s.length, coilRadius(s.length), s.roll, s.z, 1 - progress);
      if (done) return;
      if (progress >= 1) finish(1);
      else ui.updatePrep({ value: progress });
    },
  },
};

const scene = () => SCENES[PREP_STEPS[step]];

function setStep(i) {
  step = i;
  done = false;
  const key = PREP_STEPS[i];
  riverbank.group.visible = key === 'dig';
  workbench.show(key === 'dig' ? null : key);
  s = SCENES[key].start();
  // 개발 서버에서만 왼쪽 위에 재료 준비를 건너뛰는 버튼을 둔다(배포 빌드에는 없음).
  ui.showPrep({ step: i, key, ...PREP[key], done: false, value: 0, dev: import.meta.env.DEV && new URLSearchParams(location.search).has('dev') });
  resize();
  stage.setMode(key === 'dig' ? 'riverbank' : 'workbench');
  stage.finishTween(); // 장면이 바뀌는 것이므로 카메라를 옮겨 가지 않고 바로 둔다
  setLightPreset(stage.lights, key, performance.now(), true); // 조명도 화면이 어두운 사이에 바로 바꾼다
}

// 레벨 설명을 마치면: 토기와 물레를 치우고 첫 장면(점토 캐기)부터 시작한다.
export function startPrep() {
  pottery.group.visible = false;
  marks.hide();
  marks.hideSlots();
  stage.showWheel(false);
  stage.setAutoRotate(false);
  setStep(0);
}

// 재료 준비를 마치거나 그만둘 때: 장면을 치우고 토기를 다시 보인다(물레는 레벨을 시작할 때 다시 놓인다).
export function endPrep() {
  step = -1;
  s = null;
  done = false;
  riverbank.group.visible = false;
  workbench.show(null);
  pottery.group.visible = true;
  ui.hidePrep();
  stopLoop('water');
  stopLoop('knead');
  stopLoop('coil');
  setLightPreset(stage.lights, 'base', performance.now(), true); // 재료 준비 조명을 끄고 기본 조명으로
}

// '다음' 버튼: 다음 장면으로 넘어간다. 마지막 장면이었으면 true 를 돌려준다(부른 쪽이 제작으로 넘긴다).
export function nextPrep() {
  if (!done) return false;
  if (step === PREP_STEPS.length - 1) return true;
  const next = step + 1;
  ui.fadeThrough(() => {
    if (step === next - 1) setStep(next); // 그사이 처음 화면으로 돌아갔으면 넘기지 않는다
  });
  return false;
}

// ── 포인터(input.js 가 부른다) ─────────────────────────────────
export function prepDown(x, y) {
  if (!done) scene().down?.(x, y);
}

export function prepMove(x, y) {
  if (prepActive() && !done) scene().move?.(x, y);
}

export function prepUp(cancelled) {
  if (prepActive()) scene().up?.(cancelled);
}

// 매 프레임: 지금 장면의 진행과 움직임
export function updatePrep(now, dt) {
  if (!prepActive()) return;
  scene().update?.(dt);
  if (PREP_STEPS[step] === 'dig') riverbank.update(now, dt);
  else workbench.update(now, dt);
}
