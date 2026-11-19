import { stage, ui } from './world.js';
import { cancelOp } from './input.js';

// 화면 크기나 UI 배치가 바뀌면 UI 를 다시 배치하고, 남은 빈 영역에 3D 화면을 맞춘다.
export function resize() {
  // 화면이 바뀌면 카메라 기준이 달라지므로 진행 중인 작업을 먼저 끝낸다(변형은 확정, 구멍·무늬는 취소).
  cancelOp();
  const free = ui.layout(window.innerWidth, window.innerHeight, stage.renderer.getPixelRatio());
  stage.resize(window.innerWidth, window.innerHeight, free);
}
