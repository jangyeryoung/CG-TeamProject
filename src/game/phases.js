import { LEVELS } from '../core/goals.js';
import { BASE_RINGS } from '../core/pottery.js';
import { buildChecks, guideRadii } from '../core/judge.js';
import { stage, pottery, standView, campfire, ui } from './world.js';
import { state, resetPot, clearHistory, markPhaseStart, maxBuilt, shownCheck } from './state.js';
import { changed, setTool } from './sync.js';
import { MESSAGES, PART_HINTS } from './texts.js';
import { resize } from './layout.js';
import { cancelStack } from './stages/stack.js';
import { startJoin } from './stages/join.js';
import { mergeForSmooth } from './stages/smooth.js';
import { startFire } from './stages/fire.js';
import { finish } from './stages/result.js';
import { setLightPreset } from '../render/lighting.js';
import { stopLoop } from './sound.js';

// 제작 진행: 레벨 시작, 단계(모양 → 다듬기 → 꾸미기 → 굽기 → 결과) 순서와 전환, 부분 바꾸기.

// 레벨 시작 상태: 처음 모양, 구멍·무늬·되돌리기 기록 없음, 모양 도구. 재시작도 이 함수를 쓴다.
export function startLevel(index) {
  const level = LEVELS[index];
  state.level = index;
  state.checks = buildChecks(level);
  resetPot();
  state.part = 0;
  state.parts = [];
  state.joined = false;
  state.merged = false;
  clearHistory();
  cancelStack();
  ui.hideResult();
  standView.group.visible = false;
  pottery.group.position.y = 0;
  campfire.reset(pottery.mesh.material);
  stopLoop('fire');
  stage.showShelf(false);
  state.fire = null;
  stage.setAutoRotate(false);
  ui.update({
    hintOpen: false,
    part: 0,
    partNames: level.parts?.map((p) => p.name) ?? null,
    ...(level.parts ? {} : { guide: guideRadii(level) }),
  });
    setPhase(0, true);
  resize(); // 안내 글 높이까지 반영한 빈 영역으로 3D 화면을 맞춘다.
}

// 제목 카드와 힌트 조건: 부분을 빚는 중이면 그 부분의 설명과 조건만 보인다.
function showGoal() {
  const level = LEVELS[state.level];
  const part = state.phase === 'shape' ? level.parts?.[state.part] : null;
  ui.update({ goal: part ? { ...level, description: part.description } : level, checks: state.checks.filter(shownCheck) });
}

// 지금 빚는 부분을 따로 둔다(부분을 바꾸거나 붙이기 전에).
export function savePart() {
  state.parts[state.part] = { radii: state.radii.slice(), built: state.built };
}

// 모양 단계에서 빚을 부분을 바꾼다. 빚던 부분은 그대로 두었다가 다시 고르면 이어서 빚는다(처음 고르면 원통).
// 되돌리기는 지금 부분에서 한 작업까지만 된다.
export function switchPart(part) {
  if (part === state.part) return;
  savePart();
  const next = state.parts[part];
  state.part = part;
  if (next) {
    state.radii = next.radii.slice();
    state.built = next.built;
  } else resetPot();
  markPhaseStart();
  ui.update({ part, hint: PART_HINTS[part] });
  showGoal();
  changed();
}

// ── 제작 단계 ─────────────────────────────────────────────────
// 단계마다 하는 일은 stages/ 의 같은 이름 파일에 있다. 여기서는 순서와 넘어가는 조건만 정한다.
// 모양+쌓기 → 다듬기 → 구멍·무늬 → 굽기 → 완성. 꾸미기 단계에는 레벨 조건에 있는 도구만 두고, 하나도 없으면 건너뛴다.
function decorTools(level) {
  const tools = [];
  if (level.holes) tools.push('hole');
  if (level.patterns && !level.patterns.none) tools.push('pattern');
  return tools;
}

function phaseTools(phase) {
  if (phase === 'decorate') return decorTools(LEVELS[state.level]);
  return [phase]; // 'shape' | 'smooth' | 'join' | 'fire' 는 같은 이름의 도구 하나
}

// 단계 목록. 부분이 있는 레벨은 모양(두 부분을 오가며) → 붙이기 → 다듬기. 모든 레벨의 마지막은 굽기.
function phases() {
  const level = LEVELS[state.level];
  if (level.parts) return ['shape', 'join', 'smooth', 'fire'];
  return ['shape', 'smooth', ...(decorTools(level).length ? ['decorate'] : []), 'fire'];
}

// instant 가 true 면 조명을 넘어가는 효과 없이 바로 바꾼다(레벨 시작·재시작).
function setPhase(i, instant = false) {
  const list = phases();
  const phase = list[i];
  state.step = i;
  state.phase = phase;
  if (phase === 'join') startJoin();
  if (phase === 'smooth' && LEVELS[state.level].parts) mergeForSmooth();
  if (phase === 'fire') startFire();
  setLightPreset(stage.lights, phase, performance.now(), instant);
  markPhaseStart();
  const tools = phaseTools(phase);
  showGoal();
  changed();
  // 도구 목록과 고른 도구를 함께 넘겨 배치가 사라진 도구를 기준으로 계산되지 않게 한다.
  // 굽기 단계는 모닥불만 누르면 되므로 확대·축소 도구를 두지 않는다.
  ui.update({ phase, tools: phase === 'fire' ? tools : [...tools, 'zoom'], tool: tools[0], lastPhase: i === list.length - 1, stepIndex: i, stepCount: list.length });
  setTool(tools[0]);
}

// 오른쪽 아래 버튼: 다음 단계로, 마지막 단계면 완성. 모양 단계는 (모든 부분을) 끝까지 쌓아야, 붙이기 단계는 붙여야 넘어간다.
export function nextPhase() {
  if (state.phase === 'shape' && state.built < maxBuilt()) {
    ui.toast(MESSAGES.notBuilt);
    return;
  }
  const parts = LEVELS[state.level].parts;
  const left = state.phase === 'shape' && parts ? parts.findIndex((p, i) => i !== state.part && (state.parts[i]?.built ?? BASE_RINGS) < p.rings) : -1;
  if (left >= 0) {
    switchPart(left); // 덜 쌓은 부분으로 옮겨 준다
    ui.toast(MESSAGES.partNotBuilt(parts[left].name));
    return;
  }
  if (state.phase === 'join' && !state.joined) {
    ui.toast(MESSAGES.notJoined);
    return;
  }
  if (state.step === phases().length - 1) finish();
  else setPhase(state.step + 1);
}
