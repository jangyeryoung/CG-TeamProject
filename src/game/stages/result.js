import { stage, pottery, campfire, ui } from '../world.js';
import { state, liveResult } from '../state.js';
import { resize } from '../layout.js';
import { submitResult } from '../screens.js';
import { setLightPreset } from '../../render/lighting.js';
import { LEVELS } from '../../core/goals.js';

// 결과창: 마지막 단계를 마치면 판정 결과를 띄우고, 완성품 선반 위에서 토기를 천천히 돌린다.
// 결과창에서는 토기를 고칠 수 없다(재시작만). 결과창을 닫는 것은 레벨 시작(phases.js startLevel)이다.
export function finish() {
  const { pass, results } = liveResult();
  submitResult(pass);
  // 결과창은 따로 된 장면: 모닥불을 치우고 공방의 완성품 선반 위에 구운 토기를 올린다(구운 빛깔은 남긴다).
  campfire.group.visible = false;
  pottery.mesh.material.emissive.setRGB(0, 0, 0);
  stage.showShelf(true);
  setLightPreset(stage.lights, 'result', performance.now()); // 전시용 조명으로
  // praise: 성공했을 때 무진이 말풍선으로 하는 칭찬(goals.js 레벨 데이터)
  ui.showResult({ pass, checks: state.checks, results, praise: LEVELS[state.level].praise });
  resize();
  stage.setAutoRotate(true);
}
