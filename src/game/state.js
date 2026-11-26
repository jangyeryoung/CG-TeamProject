import { createInitialRadii, BASE_RINGS, RINGS } from '../core/pottery.js';
import { LEVELS } from '../core/goals.js';
import { judge, guideRadii } from '../core/judge.js';
import { squeeze, splitParts, joinedProfile } from '../core/parts.js';

// 게임 상태와 되돌리기 기록, 상태에서 바로 계산되는 값(판정, 힌트 단면).

const HISTORY_LIMIT = 50;

export const state = {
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
  merged: false, // 다듬기 단계: radii 가 두 부분을 이어 붙인 한 단면(parts.js mergeParts)
  fire: null, // 굽기 단계: { heat(불 세기 0~1), baked(알맞은 불에 있었던 초) }
  holeSize: 'medium',
  patternKind: 'free',
  level: 0,
  checks: [],
};

// ── 되돌리기 기록 ──────────────────────────────────────────────
const history = []; // 작업 단위 스냅샷(snapshot)
let phaseStart = 0; // 지금 단계를 시작할 때의 history 길이 — 앞 단계의 작업으로는 되돌리지 않는다(단계는 앞으로만 간다)

export function snapshot() {
  return { radii: state.radii.slice(), built: state.built, holes: state.holes.slice(), patterns: state.patterns.slice() };
}

export function pushHistory(prev) {
  history.push(prev);
  if (history.length > HISTORY_LIMIT) history.shift();
}

export function canUndo() {
  return history.length > phaseStart;
}

export function undo() {
  Object.assign(state, history.pop());
}

// 단계·부분을 바꿀 때 부른다. 그 전에 한 작업으로는 되돌리지 않는다.
export function markPhaseStart() {
  phaseStart = history.length;
}

export function clearHistory() {
  history.length = 0;
}

// 빚던 토기를 버리고 처음 원통(아래 BASE_RINGS 고리만)으로 되돌린다.
export function resetPot() {
  state.radii = createInitialRadii();
  state.built = BASE_RINGS;
  state.holes = [];
  state.patterns = [];
}

// ── 상태에서 계산하는 값 ────────────────────────────────────────
// 지금 모양으로 계산한 판정. 힌트의 체크 표시가 토기를 바꿀 때마다 따라 바뀐다.
export function liveResult() {
  const parts = LEVELS[state.level].parts?.map((p, i) => ({ radii: partRadii()[i], rings: p.rings }));
  return judge(state.checks, state.radii, state.holes, state.patterns, parts);
}

// 부분마다 지금 반지름(부분이 있는 레벨만)
export function partRadii() {
  const parts = LEVELS[state.level].parts;
  if (state.merged) return splitParts(parts, state.radii);
  return parts.map((_, i) => (i === state.part ? state.radii : (state.parts[i]?.radii ?? createInitialRadii())));
}

// 힌트에는 모양 단계에서 지금 빚는 부분의 조건만 보인다(붙인 뒤와 부분이 없는 레벨은 모두).
export const shownCheck = (c) => c.part == null || state.phase !== 'shape' || c.part === state.part;

export function hintLive() {
  const live = liveResult();
  return { ...live, results: live.results.filter((_, i) => shownCheck(state.checks[i])) };
}

// 지금 부분을 쌓을 수 있는 고리 수
export function maxBuilt() {
  return LEVELS[state.level].parts?.[state.part].rings ?? RINGS;
}

// 제기형: 접시(1번 부분)는 받침 기둥(0번 부분)을 끝까지 쌓아야 빚을 수 있다.
export function partReady() {
  const parts = LEVELS[state.level].parts;
  if (!parts) return false;
  const built = state.part === 0 ? state.built : (state.parts[0]?.built ?? BASE_RINGS);
  return built >= parts[0].rings;
}

// 힌트의 단면 그림: 모양 단계면 지금 부분의 점선 모양(부분 높이에 맞춤), 붙이기·다듬기 단계면 이어 붙인 모양.
export function chartState() {
  const level = LEVELS[state.level];
  if (!level.parts) return { radii: state.radii, built: state.built, maxBuilt: RINGS };
  const guides = level.parts.map((p) => ({ radii: squeeze(guideRadii(p), p.rings), rings: p.rings }));
  if (state.phase === 'shape') return { radii: state.radii, built: state.built, maxBuilt: maxBuilt(), guide: guides[state.part].radii };
  const made = partRadii().map((radii, i) => ({ radii, rings: level.parts[i].rings }));
  return { radii: joinedProfile(made), built: RINGS, maxBuilt: RINGS, guide: joinedProfile(guides) };
}
