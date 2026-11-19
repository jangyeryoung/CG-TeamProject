import { stage, pottery, campfire, ui } from '../world.js';
import { state, liveResult } from '../state.js';
import { resize } from '../layout.js';
import { submitResult } from '../screens.js';
import { setLightPreset } from '../../render/lighting.js';
import { LEVELS, RETRY } from '../../core/goals.js';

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
  // talk: 결과창 왼쪽에서 무진이 하는 말. 성공하면 칭찬(goals.js 레벨 데이터 praise), 실패하면 고칠 곳.
  const talk = pass ? LEVELS[state.level].praise : retryTalk(results);
  ui.showResult({ pass, checks: state.checks, results, talk });
  resize();
  stage.setAutoRotate(true);
}

// 판정 안내('…해 주세요.')를 무진의 말투('…해 주렴.')로
function asMujin(hint) {
  return hint
    .replace(/\s*\(점선 모양 참고\)/, '')
    .replace(/주세요/g, '주렴')
    .replace(/있어요/g, '있구나')
    .replace(/많아요/g, '많구나')
    .replace(/없어요/g, '없단다');
}

// 실패한 조건의 고칠 방향(judge.js 의 hint)을 앞에서부터 두 개까지 모아 무진의 말 하나로 만든다.
function retryTalk(results) {
  const hints = results.filter((r) => r.ok === false && r.hint).map((r) => asMujin(r.hint)).slice(0, 2);
  return { who: RETRY.who, face: RETRY.face, text: [RETRY.first, ...hints, RETRY.last].join(' ') };
}
