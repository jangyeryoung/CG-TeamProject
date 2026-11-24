import { stage, ui } from './world.js';
import { state, snapshot, pushHistory, canUndo, undo, resetPot, maxBuilt } from './state.js';
import { changed, setTool, updateSlots } from './sync.js';
import { MESSAGES } from './texts.js';
import { switchPart, nextPhase } from './phases.js';
import { go } from './screens.js';
import { startStack, landStack, isDropping } from './stages/stack.js';
import { nextPrep } from './stages/prep.js';
import { play, toggleMuted } from './sound.js';
import { fillHoles } from './stages/hole.js';

// UI 버튼(id)을 게임 동작으로 바꾼다.
export function handleAction(id, value) {
  // 떨어지는 중에 다른 버튼을 누르면 먼저 쌓기를 마친다(되돌리기·다음 단계가 쌓은 뒤 상태를 보게).
  if (id !== 'stack') landStack();
  if (id !== 'zoom:set' && id !== 'sound:toggle') play('click'); // 모든 버튼 공통 클릭 소리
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
    undo();
    changed();
  } else if (id === 'reset' && state.phase === 'shape') {
    pushHistory(snapshot());
    resetPot();
    changed();
    ui.toast(MESSAGES.reset);
  } else if (id === 'stack' && !isDropping() && state.phase === 'shape' && state.built < maxBuilt()) startStack();
  else if (id === 'hint:toggle') ui.update({ hintOpen: !ui.state.hintOpen });
  else if (id === 'hole:fill') fillHoles();
  else if (id === 'sound:toggle') {
    ui.update({ muted: toggleMuted() });
    play('click'); // 소리를 켰을 때만 들린다
  }
  else if (id === 'next') nextPhase();
  else if (id === 'rotate:left') stage.rotateStep(-1);
  else if (id === 'rotate:right') stage.rotateStep(1);
  else if (id === 'result:restart') go({ type: 'restart' });
  else if (id === 'result:next') go({ type: 'next' });
  else if (id === 'prep:next') {
    if (nextPrep()) go({ type: 'prepared' }); // 마지막 장면까지 마쳤으면 제작으로
  } else if (id.startsWith('dev:level:')) go({ type: 'jump', level: Number(id.slice(10)) });
  else if (id.startsWith('flow:')) go({ type: id.slice(5) });
}
