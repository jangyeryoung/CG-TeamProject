import './style.css';
import { stage, ui, setActionHandler } from './game/world.js';
import { loadDisplayFont } from './ui/text.js';
import { handleAction } from './game/actions.js';
import { currentOp, runFrame } from './game/input.js';
import { resize } from './game/layout.js';
import { showFlowText, checkIdle } from './game/screens.js';
import { updateDrop } from './game/stages/stack.js';
import { updateFire } from './game/stages/fire.js';
import { updatePrep } from './game/stages/prep.js';

// 시작점: UI 버튼 연결, 화면 크기, 첫 화면, 매 프레임 루프.
// 폴더: core/ 순수 계산(Node 테스트), render/ 3D 그래픽스, ui/ 2D 화면 UI, game/ 게임 진행(단계별 동작은 game/stages/).

setActionHandler(handleAction);

window.addEventListener('resize', resize);
// 둥근 글꼴을 다 불러오면 글자 폭이 달라지므로 배치만 다시 계산한다(진행 중인 조작은 끊지 않는다).
loadDisplayFont().then(() => {
  const free = ui.layout(window.innerWidth, window.innerHeight, stage.renderer.getPixelRatio());
  if (!currentOp()) stage.resize(window.innerWidth, window.innerHeight, free);
});

showFlowText(); // 시작화면

let lastFrame = 0;
stage.renderer.setAnimationLoop((now) => {
  const dt = Math.min(now - lastFrame, 100) / 1000; // 탭이 멈췄다 돌아와도 한 번에 크게 바뀌지 않게
  lastFrame = now;
  runFrame();
  updateDrop(now);
  updateFire(now, dt, currentOp()?.kind === 'fire');
  updatePrep(now, dt);
  checkIdle(now, Boolean(currentOp()));
  stage.update(now);
  ui.frame(now);
  stage.render(ui.scene, ui.camera);
});
