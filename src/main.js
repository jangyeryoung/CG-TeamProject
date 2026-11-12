import * as THREE from 'three';
import './style.css';
import { Stage, pinchZoom } from './scene.js';
import { CanvasUI } from './ui.js';
import { loadDisplayFont } from './text.js';
import {
  PotteryView,
  SurfaceMarks,
  createInitialRadii,
  deformProfile,
  checkNewHole,
  wallAt,
  ringY,
  isNearEdge,
  topY,
  RINGS,
  BASE_RINGS,
  STACK_RINGS,
  softness,
  grabMinY,
  deformWeights,
  smoothProfile,
  SMOOTH_SIGMA,
  HOLE_SIZES,
  MAX_HOLES,
  HEIGHT,
  FLOOR,
  WALL,
  holeSlots,
} from './pottery.js';
import { PatternTexture, appendPoint, splitStroke } from './patterns.js';
import { LEVELS, STORY, ENDING } from './goals.js';
import { buildChecks, judge, guideRadii } from './judge.js';
import { squeeze, mergeParts, splitParts, mergedRings, joinedProfile } from './parts.js';
import { step, linesOf, IdleTimer } from './flow.js';
import { Campfire, stepFire, HEAT_START, FIRE_GOAL_S } from './fire.js';

const GAME_TITLE = '선사시대 토기 공방';

const HINTS = {
  shape: { title: '모양 도구', text: '도자기 옆면을 잡고 바깥으로 당기면 넓어지고, 안쪽으로 밀면 좁아져요. 쌓기를 누르면 위로 흙을 더 쌓아요.' },
  hole: { title: '구멍 도구', text: '구멍 낼 곳을 누른 채 위치를 맞추고, 손을 떼면 구멍이 뚫려요.' },
  pattern: { title: '무늬 도구', text: '도자기 겉면을 손가락으로 그어 무늬를 새겨요. 도구 옆에서 무늬 모양을 고를 수 있어요.' },
  smooth: { title: '다듬기 도구', text: '각지게 튀어나온 곳을 손가락으로 문지르면 매끈해져요. ' },
  join: { title: '붙이기', text: '접시를 아래로 끌어 내려 받침 기둥 위에 붙여요.' },
  fire: { title: '굽기', text: `모닥불을 누르고 있으면 불이 세지고, 손을 떼면 조금씩 약해져요. 불 세기 막대를 '알맞아요' 칸에 ${FIRE_GOAL_S}초 동안 맞추면 다 구워져요.` },
  zoom: { title: '확대·축소 도구', text: '두 손가락을 벌리거나 오므려서 크게 또는 작게 볼 수 있어요. 도구 옆 막대로도 조절해요.' },
};
const ORBIT_HINT = '빈 곳을 끌거나 아래 화살표 버튼을 누르면 도자기를 돌려 볼 수 있어요.';
const MESSAGES = {
  inside: '이미 구멍이 있는 곳이에요. 지우려면 되돌리기를 누르세요.',
  overlap: '다른 구멍과 너무 가까워요. 조금 떨어진 곳을 눌러 주세요.',
  edge: '바닥이나 입구에 너무 가까워요. 옆면 가운데 쪽을 눌러 주세요.',
  full: `구멍은 ${MAX_HOLES}개까지 뚫을 수 있어요.`,
  notWall: '도자기 옆면을 눌러 주세요.',
  offPot: '도자기 밖에서 손을 떼서 구멍을 뚫지 않았어요.',
  range: '더 이상 넓히거나 좁힐 수 없어요.',
  holes: '구멍끼리 붙지 않도록 여기까지만 바꿀 수 있어요.',
  reset: '처음 모양으로 돌아왔어요. 되돌리기로 취소할 수 있어요.',
  notBuilt: '토기를 끝까지 쌓아야 다음 단계로 갈 수 있어요. 쌓기를 눌러 주세요.',
  partNotBuilt: (name) => `${name}도 끝까지 쌓아야 다음 단계로 갈 수 있어요.`,
  notJoined: '접시를 받침 기둥 위에 붙여야 완성할 수 있어요. 아래로 끌어 내려 주세요.',
  joined: '접시와 받침 기둥이 하나로 붙었어요!',
  hardened: '아래쪽은 이미 굳어서 잡을 수 없어요. 최근에 쌓은 위쪽을 잡아 주세요.',
};
const HISTORY_LIMIT = 50;
const EDGE_INSIDE_PX = 44; // 윤곽 안쪽으로 이만큼(화면 px)까지 눌러도 옆면을 잡은 것으로 본다
const EDGE_OUTSIDE_PX = 28; // 윤곽 바깥쪽 허용 폭(손가락 하나 폭)
const SMOOTH_STEP_PX = 6; // 다듬기: 손가락이 이만큼(화면 px) 움직일 때마다 한 번 다듬는다
const SMOOTH_MAX_STEPS = 4; // 한 프레임에 다듬는 최대 횟수
const JOIN_LIFT = 0.35; // 붙이기 단계 처음에 접시가 받침 기둥 위로 떠 있는 높이
const JOIN_SNAP = 0.06; // 접시가 이만큼 가까워지면 붙는다
const DROP_H = 0.7; // 쌓기: 새 흙 고리가 입구 위 이만큼 높이에서 떨어진다
const DROP_MS = 450; // 떨어지는 시간

const stage = new Stage(document.querySelector('#app'));
const patternTex = new PatternTexture();
const pottery = new PotteryView(patternTex);
const marks = new SurfaceMarks();
// 부분이 있는 레벨(제기형 토기)에서 먼저 빚은 아래 부분(받침 기둥). 붙이기 단계부터 보인다.
const standView = new PotteryView(new PatternTexture());
standView.group.visible = false;
const campfire = new Campfire(); // 굽기 단계에만 보인다
stage.scene.add(pottery.group, standView.group, marks.group, campfire.group);
// 쌓기: 위에서 떨어지는 새 흙 고리. 떨어지는 동안만 보이고, 닿으면 토기에 합쳐진다(landStack).
const dropRing = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0xb8714a, roughness: 0.88, metalness: 0 }));
dropRing.castShadow = true;
dropRing.visible = false;
pottery.group.add(dropRing);
let drop = null; // 떨어지는 중이면 { start, built(닿은 뒤 쌓은 고리 수) }
const canvas = stage.renderer.domElement;

const state = {
  radii: createInitialRadii(),
  built: BASE_RINGS, // 쌓은 고리 수
  holes: [],
  patterns: [],
  tool: 'shape',
  phase: 'shape', // 제작 단계: 'shape'(모양·쌓기) → 'smooth'(다듬기) → 'decorate'(구멍·무늬, 레벨에 필요할 때만)
  // 부분이 있는 레벨: 'shape'(두 부분을 오가며 빚기) → 'join'(붙이기) → 'smooth'(붙인 토기 다듬기)
  step: 0, // phases() 안에서 지금 단계 번호
  part: 0, // 지금 빚는 부분 번호(부분이 없는 레벨은 0)
  parts: [], // 빚던 부분 { radii, built } — 지금 빚는 부분은 radii·built 에 있다
  lift: 0, // 붙이기: 접시가 받침 기둥 위로 떠 있는 높이
  joined: false,
  merged: false, // 다듬기 단계: radii 가 두 부분을 이어 붙인 한 단면(judge.js mergeParts)
  fire: null, // 굽기 단계: { heat(불 세기 0~1), baked(알맞은 불에 있었던 초) }
  holeSize: 'medium',
  patternKind: 'free',
  level: 0,
  checks: [],
};
const history = []; // 작업 단위 스냅샷(snapshot)
let phaseStart = 0; // 지금 단계를 시작할 때의 history 길이 — 앞 단계의 작업으로는 되돌리지 않는다(단계는 앞으로만 간다)

const ui = new CanvasUI(handleAction);

// ── 상태 변경 ──────────────────────────────────────────────────
function snapshot() {
  return { radii: state.radii.slice(), built: state.built, holes: state.holes.slice(), patterns: state.patterns.slice() };
}

// 빚던 토기를 버리고 처음 원통(아래 BASE_RINGS 고리만)으로 되돌린다.
function resetPot() {
  state.radii = createInitialRadii();
  state.built = BASE_RINGS;
  state.holes = [];
  state.patterns = [];
}

// 드래그로 바꾼 모양(변형·다듬기)을 확정한다. 시작 모양(base)과 달라졌을 때만 되돌리기 기록을 남긴다.
function commitShape(base) {
  if (!state.radii.some((v, i) => Math.abs(v - base[i]) > 1e-5)) return;
  pushHistory({ ...snapshot(), radii: base });
  changed();
}

// 화면 (x, y) 아래의 토기(hit)와 옆벽(wall: 표면 좌표·면, 옆벽이 아니면 null)
function wallUnder(x, y) {
  const hit = stage.pick(x, y, pottery.mesh);
  return { hit, wall: hit && wallAt(state.radii, hit.point, state.built) };
}

function pushHistory(prev) {
  history.push(prev);
  if (history.length > HISTORY_LIMIT) history.shift();
}

// 지금 모양으로 계산한 판정. 힌트의 체크 표시가 토기를 바꿀 때마다 따라 바뀐다.
function liveResult() {
  const parts = LEVELS[state.level].parts?.map((p, i) => ({ radii: partRadii()[i], rings: p.rings }));
  return judge(state.checks, state.radii, state.holes, state.patterns, parts);
}

// 부분마다 지금 반지름(부분이 있는 레벨만)
function partRadii() {
  const parts = LEVELS[state.level].parts;
  if (state.merged) return splitParts(parts, state.radii);
  return parts.map((_, i) => (i === state.part ? state.radii : (state.parts[i]?.radii ?? createInitialRadii())));
}

// 힌트에는 모양 단계에서 지금 빚는 부분의 조건만 보인다(붙인 뒤와 부분이 없는 레벨은 모두).
const shownCheck = (c) => c.part == null || state.phase !== 'shape' || c.part === state.part;

function hintLive() {
  const live = liveResult();
  return { ...live, results: live.results.filter((_, i) => shownCheck(state.checks[i])) };
}

// 지금 부분을 쌓을 수 있는 고리 수
function maxBuilt() {
  return LEVELS[state.level].parts?.[state.part].rings ?? RINGS;
}

// 힌트의 단면 그림: 모양 단계면 지금 부분의 점선 모양(부분 높이에 맞춤), 붙이기·다듬기 단계면 이어 붙인 모양.
function chartState() {
  const level = LEVELS[state.level];
  if (!level.parts) return { radii: state.radii, built: state.built, maxBuilt: RINGS };
  const guides = level.parts.map((p) => ({ radii: squeeze(guideRadii(p), p.rings), rings: p.rings }));
  if (state.phase === 'shape') return { radii: state.radii, built: state.built, maxBuilt: maxBuilt(), guide: guides[state.part].radii };
  const made = partRadii().map((radii, i) => ({ radii, rings: level.parts[i].rings }));
  return { radii: joinedProfile(made), built: RINGS, maxBuilt: RINGS, guide: joinedProfile(guides) };
}

// 토기 메시를 다시 그린다. 붙인 뒤에는 합친 단면을 메시 하나로 그려 이음매에 선이 생기지 않게 하고,
// 안쪽 바닥은 접시 바닥 높이에 둔다(그 아래 기둥은 속이 찬 것으로 그린다).
function drawPot(patterns) {
  const floorY = state.merged ? topY(LEVELS[state.level].parts[0].rings) + FLOOR : FLOOR;
  pottery.update(state.radii, state.built, state.holes, patterns, floorY);
}

function canUndo() {
  return history.length > phaseStart;
}

function changed() {
  drawPot(state.patterns);
  ui.update({ ...chartState(), holes: state.holes, canUndo: canUndo(), live: hintLive() });
  updateSlots();
}

// 구멍 도구를 쓰는 동안 레벨의 구멍 높이(band 가운데)에 뚫어야 할 자리를 희미하게 보여 준다.
// 자리 크기는 고른 구멍 크기를 따른다.
function updateSlots() {
  const band = LEVELS[state.level].holes?.band;
  if (state.tool !== 'hole' || !band) {
    marks.hideSlots();
    return;
  }
  const y = ((band.from + band.to) / 2) * HEIGHT;
  marks.showSlots(state.radii, holeSlots(state.radii, y, HOLE_SIZES[state.holeSize].rho), state.holes);
}

function setTool(tool) {
  state.tool = tool;
  updateSlots();
  marks.hide();
  stage.setMode(tool);
  ui.update({ tool, hint: { ...HINTS[tool], sub: ORBIT_HINT } });
}

// 레벨 시작 상태: 처음 모양, 구멍·무늬·되돌리기 기록 없음, 모양 도구. 재시작도 이 함수를 쓴다.
function startLevel(index) {
  const level = LEVELS[index];
  state.level = index;
  state.checks = buildChecks(level);
  resetPot();
  state.part = 0;
  state.parts = [];
  state.joined = false;
  state.merged = false;
  history.length = 0;
  drop = null;
  dropRing.visible = false;
  ui.hideResult();
  standView.group.visible = false;
  pottery.group.position.y = 0;
  campfire.reset(pottery.mesh.material);
  stage.showShelf(false);
  state.fire = null;
  stage.setAutoRotate(false);
  ui.update({
    goalIndex: index,
    goalCount: LEVELS.length,
    hintOpen: false,
    part: 0,
    partNames: level.parts?.map((p) => p.name) ?? null,
    ...(level.parts ? {} : { guide: guideRadii(level) }),
  });
  setPhase(0);
  resize(); // 안내 글 높이까지 반영한 빈 영역으로 3D 화면을 맞춘다.
}

// 제목 카드와 힌트 조건: 부분을 빚는 중이면 그 부분의 설명과 조건만 보인다.
function showGoal() {
  const level = LEVELS[state.level];
  const part = state.phase === 'shape' ? level.parts?.[state.part] : null;
  ui.update({ goal: part ? { ...level, description: part.description } : level, checks: state.checks.filter(shownCheck) });
}

// 지금 빚는 부분을 따로 둔다(부분을 바꾸거나 붙이기 전에).
function savePart() {
  state.parts[state.part] = { radii: state.radii.slice(), built: state.built };
}

// 모양 단계에서 빚을 부분을 바꾼다. 빚던 부분은 그대로 두었다가 다시 고르면 이어서 빚는다(처음 고르면 원통).
// 되돌리기는 지금 부분에서 한 작업까지만 된다.
function switchPart(part) {
  if (part === state.part) return;
  savePart();
  const next = state.parts[part];
  state.part = part;
  if (next) {
    state.radii = next.radii.slice();
    state.built = next.built;
  } else resetPot();
  phaseStart = history.length;
  ui.update({ part });
  showGoal();
  changed();
}

// 붙이기: 받침 기둥을 보이고, 접시(위 부분)를 지금 토기로 불러 그 위에 띄운다.
function startJoin() {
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

// 붙인 토기 다듬기: 두 부분을 한 단면으로 합쳐 이음매까지 한 번에 다듬는다.
function startMerge() {
  const parts = LEVELS[state.level].parts;
  savePart();
  state.radii = mergeParts(parts, state.parts.map((p) => p.radii));
  state.built = mergedRings(parts);
  state.merged = true;
  standView.group.visible = false; // 붙인 토기는 pottery 한 메시로 그린다(drawPot)
  pottery.group.position.y = 0;
}

// 굽기: 물레 받침을 치우고 토기 아래에 모닥불을 피운다.
function startFire() {
  state.fire = { heat: HEAT_START, baked: 0 };
  campfire.group.visible = true;
  stage.showWheel(false);
  ui.update({ fire: state.fire });
}

// ── 제작 단계 ─────────────────────────────────────────────────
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

// 단계를 바꾸면 그 단계의 도구(+확대·축소)만 보이고, 되돌리기는 이 단계에서 한 작업까지만 된다.
function setPhase(i) {
  const list = phases();
  const phase = list[i];
  state.step = i;
  state.phase = phase;
  if (phase === 'join') startJoin();
  if (phase === 'smooth' && LEVELS[state.level].parts) startMerge();
  if (phase === 'fire') startFire();
  phaseStart = history.length;
  const tools = phaseTools(phase);
  showGoal();
  changed();
  // 도구 목록과 고른 도구를 함께 넘겨 배치가 사라진 도구를 기준으로 계산되지 않게 한다.
  // 굽기 단계는 모닥불만 누르면 되므로 확대·축소 도구를 두지 않는다.
  ui.update({ phase, tools: phase === 'fire' ? tools : [...tools, 'zoom'], tool: tools[0], lastPhase: i === list.length - 1 });
  setTool(tools[0]);
}

// 오른쪽 아래 버튼: 다음 단계로, 마지막 단계면 완성. 모양 단계는 (모든 부분을) 끝까지 쌓아야, 붙이기 단계는 붙여야 넘어간다.
function nextPhase() {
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

// 마지막 단계를 마치면 결과창을 띄우고 토기를 천천히 돌린다. 결과창에서는 토기를 고칠 수 없다(재시작만).
function finish() {
  const { pass, results } = liveResult();
  flow = step(flow, { type: 'submit', pass }, content);
  // 결과창은 따로 된 장면: 모닥불을 치우고 공방의 완성품 선반 위에 구운 토기를 올린다(구운 빛깔은 남긴다).
  campfire.group.visible = false;
  pottery.mesh.material.emissive.setRGB(0, 0, 0);
  stage.showShelf(true);
  ui.showResult({ pass, checks: state.checks, results });
  resize();
  stage.setAutoRotate(true);
}

// ── 화면 흐름(flow.md 3) ──────────────────────────────────────
const content = { story: STORY, levels: LEVELS, ending: ENDING };
let flow = { scene: 'title', level: 0, line: 0 };

// 제작은 레벨 설명을 마치거나 재시작할 때만 새로 시작한다. 결과창은 finish 가 띄운다.
function go(event) {
  const prev = flow;
  flow = step(flow, event, content);
  if (flow === prev) return;
  if (flow.scene === 'make') {
    ui.hideText();
    startLevel(flow.level);
  } else showFlowText();
}

// 글 화면(시작화면·스토리·레벨 설명·엔딩). 뒤의 3D 장면에서는 토기가 천천히 돈다.
function showFlowText() {
  const { scene, level, line } = flow;
  if (scene === 'title') {
    resetGame();
    // 개발 서버에서만 왼쪽 위에 레벨 바로가기 버튼을 둔다(배포 빌드에는 없음).
    ui.showText({ title: GAME_TITLE, button: '시작하기', devLevels: import.meta.env.DEV ? LEVELS.length : 0 });
  } else {
    const title = scene === 'intro' ? `레벨 ${level + 1} · ${LEVELS[level].name}` : GAME_TITLE;
    ui.showText({ title, line: linesOf(flow, content)[line], skip: true });
  }
  ui.hideResult();
  resize();
  stage.setAutoRotate(true);
}

// 시작화면으로 돌아오면 진행 상황과 고른 옵션을 모두 버린다(다음 관람객을 위해).
function resetGame() {
  state.holeSize = 'medium';
  state.patternKind = 'free';
  stage.setZoom(1);
  ui.update({ holeSize: state.holeSize, patternKind: state.patternKind, zoom: stage.userZoom });
  startLevel(0);
}

// ── 무조작 시 처음으로(flow.md 7) ─────────────────────────────
const idle = new IdleTimer();
let countdown = null; // 경고 중 남은 초(경고가 없으면 null)

function setCountdown(n) {
  if (n === countdown) return;
  countdown = n;
  ui.showCountdown(n);
}

// 시작화면에서는 재지 않는다. 누르고 있는 동안은 조작 중으로 본다.
function checkIdle(now) {
  if (flow.scene === 'title') return;
  const s = idle.state(now, Boolean(op));
  setCountdown(s === 'warn' ? idle.secondsLeft(now) : null);
  if (s === 'reset') go({ type: 'idle' });
}

// 쌓기: 지금 입구 반지름 그대로의 흙 고리(새 층)를 만들어 위에서 떨어뜨린다.
function startStack() {
  pushHistory(snapshot());
  const built = Math.min(state.built + STACK_RINGS, maxBuilt());
  const r = state.radii[state.built - 1];
  const y0 = topY(state.built);
  const y1 = topY(built);
  // 토기 단면과 같은 순서(바깥 벽 → 둥근 윗면 → 안쪽 벽 → 둥근 아랫면)라 법선이 바깥을 향한다.
  // 아랫면도 윗면처럼 반원으로 둥글려 흙 띠처럼 보이게 한다(내려앉으면 토기 입술과 겹쳐 가려진다).
  const pts = [];
  const half = (y, from) => {
    for (let k = 0; k <= 12; k++) {
      const a = from + (k / 12) * Math.PI;
      pts.push(new THREE.Vector2(r - WALL / 2 + (WALL / 2) * Math.cos(a), y + (WALL / 2) * Math.sin(a)));
    }
  };
  half(y1, 0); // 바깥 → 위 → 안쪽
  half(y0, Math.PI); // 안쪽 → 아래 → 바깥
  pts.push(pts[0].clone()); // 처음 점으로 닫는다
  dropRing.geometry.dispose();
  dropRing.geometry = new THREE.LatheGeometry(pts, 96);
  dropRing.position.y = DROP_H;
  dropRing.visible = true;
  drop = { start: performance.now(), built };
}

// 떨어지는 흙 고리가 입구에 닿으면 토기의 새 층이 된다.
function landStack() {
  if (!drop) return;
  state.built = drop.built;
  drop = null;
  dropRing.visible = false;
  changed();
}

// 중력처럼 점점 빨라지며 떨어진다.
function updateDrop(now) {
  if (!drop) return;
  const t = Math.min((now - drop.start) / DROP_MS, 1);
  dropRing.position.y = DROP_H * (1 - t * t);
  if (t >= 1) landStack();
}

function handleAction(id, value) {
  // 떨어지는 중에 다른 버튼을 누르면 먼저 쌓기를 마친다(되돌리기·다음 단계가 쌓은 뒤 상태를 보게).
  if (id !== 'stack') landStack();
  if (id === 'zoom:set') {
    stage.setZoom(value);
    ui.update({ zoom: stage.userZoom });
  } else if (id.startsWith('tool:')) setTool(id.slice(5));
  else if (id.startsWith('size:')) {
    state.holeSize = id.slice(5);
    ui.update({ holeSize: state.holeSize });
    updateSlots();
  } else if (id.startsWith('part:')) switchPart(Number(id.slice(5)));
  else if (id.startsWith('pattern:')) {
    state.patternKind = id.slice(8);
    ui.update({ patternKind: state.patternKind });
  } else if (id === 'undo' && canUndo()) {
    Object.assign(state, history.pop());
    changed();
  } else if (id === 'reset' && state.phase === 'shape') {
    pushHistory(snapshot());
    resetPot();
    changed();
    ui.toast(MESSAGES.reset);
  } else if (id === 'stack' && !drop && state.phase === 'shape' && state.built < maxBuilt()) {
    // 지금 입구 그대로 위로 한 층 올린다. 아래 층들은 그대로 두고 조작할 수 있는 부분만 늘어난다.
    startStack();
  } else if (id === 'hint:toggle') ui.update({ hintOpen: !ui.state.hintOpen });
  else if (id === 'next') nextPhase();
  else if (id === 'rotate:left') stage.rotateStep(-1);
  else if (id === 'rotate:right') stage.rotateStep(1);
  else if (id === 'result:restart') go({ type: 'restart' });
  else if (id === 'result:next') go({ type: 'next' });
  else if (id.startsWith('dev:level:')) go({ type: 'jump', level: Number(id.slice(10)) });
  else if (id.startsWith('flow:')) go({ type: id.slice(5) });
}

// ── 편집 작업 ──────────────────────────────────────────────────
// 한 번에 하나의 포인터만 작업(op)을 가진다. 작업 중 다른 손가락은 무시한다.
let op = null;
let hover = null; // 마우스 hover 위치(개발용 미리보기)

// 모양 도구: 드래그 평면 위에서 윤곽 끝 근처를 눌렀을 때만 (y, 평면 점) 을 돌려준다.
// 가운데를 누르면 변형 방향이 모호하므로 null 을 돌려주어 회전으로 넘긴다.
// 윤곽 끝이어도 최근 세 층보다 아래면 { locked: true } 를 돌려준다(잡지 않고 회전으로 넘긴다).
function edgeGrab(x, y) {
  const { plane, right } = stage.dragFrame();
  const p = stage.ray(x, y).intersectPlane(plane, hitPoint);
  if (!p) return null;
  const wpp = stage.worldPerPixel();
  if (!isNearEdge(state.radii, p.y, p.dot(right), EDGE_INSIDE_PX * wpp, EDGE_OUTSIDE_PX * wpp, state.built)) return null;
  if (p.y < grabMinY(state.built)) return { locked: true, y: p.y };
  return { plane, right, y: p.y };
}

function tryStartDeform(x, y) {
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

function applyDeform(o) {
  const s = dragCoord(o, o.x);
  if (s === null) return;
  const limited = deformProfile(o.base, state.holes, o.yGrab, o.side * (s - o.s0), state.radii, state.built, o.soft);
  drawPot();
  marks.showArea(state.radii, o.weights, state.built);
  ui.update({ ...chartState(), live: hintLive() });
  if (limited && limited !== o.limited) ui.toast(MESSAGES[limited]);
  o.limited = limited;
}

function finishDeform(o) {
  applyDeform(o);
  marks.hide();
  commitShape(o.base);
}

// 누른 곳의 구멍 후보를 만들고 미리보기를 보여 준다.
function previewHole(o, x, y) {
  const { hit, wall } = wallUnder(x, y);
  o.onPot = Boolean(hit);
  if (!wall) {
    o.candidate = null;
    marks.hide();
    return;
  }
  const size = state.holeSize;
  o.candidate = { y: wall.y, theta: wall.theta, rho: HOLE_SIZES[size].rho, size };
  o.reason = checkNewHole(state.radii, state.holes, o.candidate, state.built);
  marks.showHole(state.radii, o.candidate, !o.reason, wall.inner);
}

function finishHole(o) {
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

// 무늬 도구: 바깥 옆면을 맞히면 점을 더해 바로 덧그리고, 벗어나면 null 로 획을 끊는다.
function carve(o) {
  const { wall } = wallUnder(o.x, o.y);
  const pts = o.stroke.points;
  if (wall && !wall.inner) {
    if (appendPoint(state.radii, o.stroke, wall.y, wall.theta)) patternTex.draw(state.radii, state.patterns, o.stroke);
  } else if (pts.at(-1)) pts.push(null);
}

// 한 번 그은 것(누름~뗌)은 여러 조각으로 나뉘어도 되돌리기 한 번에 지워진다.
function finishPattern(o) {
  const parts = splitStroke(o.stroke.points);
  if (!parts.length) {
    ui.toast(MESSAGES.notWall);
    return;
  }
  pushHistory(snapshot());
  state.patterns = [...state.patterns, ...parts.map((points) => ({ kind: o.stroke.kind, points }))];
  changed();
}

// 다듬기 도구: 바깥 옆면을 문지르는 동안 손가락 아래 좁은 띠를 다듬고, 그 범위를 그라데이션으로 보여 준다.
// 손가락이 움직인 거리만큼만 다듬는다(가만히 누르고 있으면 바뀌지 않는다).
function smoothAt(o) {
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

function showSmoothArea(y) {
  marks.showArea(state.radii, deformWeights(y, state.built, null, SMOOTH_SIGMA), state.built);
}

// 붙이기: 손가락을 내린 만큼 접시를 내린다(올리면 처음 높이까지 다시 뜬다). 충분히 가까워지면 붙는다.
function dragJoin(o, y) {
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

function finishSmooth(o) {
  marks.hide();
  commitShape(o.base);
}

// ── 포인터 입력 ────────────────────────────────────────────────
// 모든 포인터 입력은 무조작 타이머를 다시 잰다.
for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
  canvas.addEventListener(type, () => idle.poke(performance.now()));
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
  if (countdown !== null) {
    // 경고 중 누르면 하던 곳에서 계속한다. 이 누름은 아래 화면을 건드리지 않는다.
    setCountdown(null);
    op = { kind: 'poke' };
  } else if (ui.pointerDown(x, y)) {
    op = { kind: 'ui' };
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
    op ??= { kind: 'orbit', lastX: x, lastY: y };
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
  else if (op.kind === 'join') dragJoin(op, y);
  else if (op.kind === 'orbit') {
    stage.rotateBy(x - op.lastX, y - op.lastY);
    op.lastX = x;
    op.lastY = y;
  } else {
    // 변형·구멍 미리보기·무늬·다듬기는 프레임마다 한 번만 계산한다.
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
      patternTex.draw(state.radii, state.patterns); // 손을 떼지 않은 획은 남기지 않는다.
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

// 브라우저 기본 확대·스크롤·길게 누르기 메뉴가 편집에 끼어들지 않게 막는다.
for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'contextmenu', 'selectstart']) {
  document.addEventListener(type, (e) => e.preventDefault());
}
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
window.addEventListener('wheel', (e) => e.ctrlKey && e.preventDefault(), { passive: false });

// 마우스 hover 미리보기(터치에는 hover 가 없으므로 누를 때 미리보기를 띄운다)
function updateHover() {
  const { x, y } = hover;
  hover = null;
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

// 잡을 수 있는 곳은 실제 변형 세기로, 잡을 수 없는 곳은 누른 높이 둘레를 붉게(굳기와 상관없이 잘 보이게) 칠한다.
function showGrabArea(grab) {
  const y = THREE.MathUtils.clamp(grab.y, ringY(1), topY(state.built));
  if (grab.locked) marks.showArea(state.radii, deformWeights(y, state.built), state.built, true);
  else marks.showArea(state.radii, deformWeights(y, state.built, softness(state.built)), state.built);
}

// 굽기: 프레임마다 불 세기와 구운 시간을 바꾼다. 다 구워지면 완성한다(finish 가 모닥불을 치운다).
function updateFire(now, dt) {
  if (!campfire.group.visible) return;
  state.fire = stepFire(state.fire, op?.kind === 'fire', dt);
  campfire.update(now, state.fire, pottery.mesh.material);
  ui.update({ fire: state.fire });
  if (state.fire.baked >= FIRE_GOAL_S) finish();
}

// ── 시작 ──────────────────────────────────────────────────────
function resize() {
  // 화면이 바뀌면 카메라 기준이 달라지므로 진행 중인 작업을 먼저 끝낸다(변형은 확정, 구멍·무늬는 취소).
  if (op?.kind === 'pinch') for (const id of [...op.pointers.keys()]) endPointer({ pointerId: id }, true);
  else if (op) endPointer({ pointerId: op.id }, true);
  const free = ui.layout(window.innerWidth, window.innerHeight, stage.renderer.getPixelRatio());
  stage.resize(window.innerWidth, window.innerHeight, free);
}
window.addEventListener('resize', resize);
// 둥근 글꼴을 다 불러오면 글자 폭이 달라지므로 배치만 다시 계산한다(진행 중인 조작은 끊지 않는다).
loadDisplayFont().then(() => {
  const free = ui.layout(window.innerWidth, window.innerHeight, stage.renderer.getPixelRatio());
  if (!op) stage.resize(window.innerWidth, window.innerHeight, free);
});

showFlowText(); // 시작화면

let lastFrame = 0;
stage.renderer.setAnimationLoop((now) => {
  const dt = Math.min(now - lastFrame, 100) / 1000; // 탭이 멈췄다 돌아와도 한 번에 크게 바뀌지 않게
  lastFrame = now;
  if (op?.pending) {
    op.pending = false;
    if (op.kind === 'deform') applyDeform(op);
    else if (op.kind === 'hole') previewHole(op, op.x, op.y);
    else if (op.kind === 'pattern') carve(op);
    else if (op.kind === 'smooth') smoothAt(op);
  }
  if (!op && hover) updateHover();
  updateDrop(now);
  updateFire(now, dt);
  checkIdle(now);
  stage.update(now);
  ui.frame(now);
  stage.render(ui.scene, ui.camera);
});
