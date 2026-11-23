import { step, linesOf, IdleTimer } from '../core/flow.js';
import { LEVELS, STORY, ENDING } from '../core/goals.js';
import { stage, ui } from './world.js';
import { state } from './state.js';
import { GAME_TITLE } from './texts.js';
import { resize } from './layout.js';
import { startLevel } from './phases.js';
import { startPrep, endPrep } from './stages/prep.js';

// 화면 흐름(flow.md 3): 시작화면 → 스토리 → 레벨 설명 → 재료 준비 → 제작 → 결과 → 엔딩, 무조작 시 처음으로.
// 시작할 때 레벨 하나를 무작위로 골라 그 레벨만 한다.

let flow = { scene: 'title', level: 0, line: 0 };

// 스토리·엔딩 대사의 'buddy'(길잡이 아이)를 그 레벨의 아이로 바꾼다(goals.js 레벨 데이터 buddy).
// 그래서 공렬토기에는 다래만, 제기형 토기에는 아리만 나온다.
function contentFor(level) {
  const buddy = LEVELS[level]?.buddy ?? 'ari';
  const cast = (lines) => lines.map((l) => (l?.who === 'buddy' ? { ...l, who: buddy } : l));
  return { story: cast(STORY), levels: LEVELS, ending: cast(ENDING) };
}

// 제작은 레벨 설명을 마치거나 재시작할 때만 새로 시작한다. 결과창은 phases.js 의 finish 가 띄운다.
export function go(event) {
  if (event.type === 'start') event = { ...event, level: Math.floor(Math.random() * LEVELS.length) };
  const prev = flow;
  flow = step(flow, event, contentFor(event.level ?? flow.level));
  if (flow === prev) return;
  const { level } = flow;
  ui.buddy = LEVELS[level]?.buddy; // 재료 준비·제작 말풍선의 길잡이 아이(prep-screen.js castTalk)
  if (flow.scene === 'prep') {
    // 레벨 설명 뒤: 화면을 잠깐 덮고 재료 준비의 첫 장면으로 바꾼다.
    ui.fadeThrough(() => {
      ui.hideText();
      startPrep();
    });
  } else if (prev.scene === 'prep' && flow.scene === 'make') {
    ui.fadeThrough(() => {
      endPrep();
      startLevel(level);
      stage.finishTween(); // 덮인 사이에 카메라를 제작 시점으로 바로 옮긴다
    });
  } else if (flow.scene === 'make') {
    ui.hideText();
    startLevel(level);
  } else {
    if (prev.scene === 'prep') endPrep(); // 재료 준비 중 무조작으로 처음 화면에 돌아갈 때
    showFlowText();
  }
}

// 완성하면 흐름을 결과 장면으로 옮긴다(화면은 finish 가 그린다).
export function submitResult(pass) {
  flow = step(flow, { type: 'submit', pass }, contentFor(flow.level));
}

// 글 화면(시작화면·스토리·레벨 설명·엔딩). 뒤의 3D 장면에서는 토기가 천천히 돈다.
// 레벨 설명에는 만들 토기 그림을 함께 보이도록 레벨 데이터를 넘긴다(pot).
export function showFlowText() {
  const { scene, level, line } = flow;
  if (scene === 'title') {
    resetGame();
    // 주소 끝에 ?dev 를 붙여 열었을 때만(개발 서버에서만) 왼쪽 위에 레벨 바로가기 버튼을 둔다. 평소에는 보이지 않는다.
    const showDev = import.meta.env.DEV && new URLSearchParams(location.search).has('dev');
    ui.showText({ title: GAME_TITLE, button: '시작하기', devLevels: showDev ? LEVELS.map((l) => l.name) : null });
  } else {
    const intro = scene === 'intro';
    const title = intro ? LEVELS[level].name : GAME_TITLE;
    ui.showText({ title, line: linesOf(flow, contentFor(level))[line], skip: true, pot: intro ? LEVELS[level] : null });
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

export function pokeIdle(now) {
  idle.poke(now);
}

export function countdownShown() {
  return countdown !== null;
}

export function setCountdown(n) {
  if (n === countdown) return;
  countdown = n;
  ui.showCountdown(n);
}

// 시작화면에서는 재지 않는다. busy: 누르고 있는 중이면 조작 중으로 본다.
export function checkIdle(now, busy) {
  if (flow.scene === 'title') return;
  const s = idle.state(now, busy);
  setCountdown(s === 'warn' ? idle.secondsLeft(now) : null);
  if (s === 'reset') go({ type: 'idle' });
}
