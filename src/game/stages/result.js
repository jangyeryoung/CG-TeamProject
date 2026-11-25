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
  ui.showResult({ pass, checks: state.checks, results, talk: resultTalk(pass, state.checks, results) });
  resize();
  stage.setAutoRotate(true);
}

// 판정 안내·조건 문장('…해 주세요.', '…있어요')을 무진의 말투('…해 주렴.', '…있구나')로
function asMujin(text) {
  return text
    .replace(/\s*\(점선 모양 참고\)/, '')
    .replace(/주세요/g, '주렴')
    .replace(/져요/g, '졌구나')
    .replace(/있어요/g, '있구나')
    .replace(/없어요/g, '없구나')
    .replace(/많아요/g, '많구나')
    .replace(/([가-힣])아요/g, '$1구나')
    .replace(/([가-힣])어요/g, '$1구나');
}

// 문장 끝에 마침표·느낌표·물음표가 없으면 mark 를 붙인다.
function endWith(text, mark) {
  return /[.!?]$/.test(text) ? text : text + mark;
}

// 결과창에서 무진이 하는 말(result-screen.js 가 말풍선으로 그린다, docs/scenario.md 7장 '잘한 점 → 살펴볼 점'):
// text 첫 말(성공: 레벨 칭찬, 실패: '음, 조금 아쉽구나!'),
// items 조건마다 한 줄 — 맞힌 조건(✓)은 조건 문장을 무진 말투로, 틀린 조건(✗)은 고칠 방향(judge.js hint), 맞힌 것 먼저,
// after 끝 말(실패: 다시 해 보자는 말).
function resultTalk(pass, checks, results) {
  const good = [];
  const fix = [];
  checks.forEach((c, i) => {
    const r = results[i];
        if (r?.ok === false) fix.push({ ok: false, text: endWith(asMujin(r.hint ?? c.label), '.') });
    else good.push({ ok: true, text: endWith(asMujin(c.label), '!') });
  });
  if (pass) {
    const praise = LEVELS[state.level].praise;
    return { ...praise, items: good };
  }
  return { who: RETRY.who, face: RETRY.face, text: RETRY.first, items: [...good, ...fix], after: RETRY.last };
}
