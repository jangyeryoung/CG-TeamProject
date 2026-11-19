import * as THREE from 'three';
import { HEIGHT } from '../core/pottery.js';

// 장면 조명. 단계마다 다른 조명 값(LIGHT_PRESETS)을 쓰고, 단계가 바뀌면 부드럽게 넘어간다.
// 굽기 단계의 모닥불 빛은 campfire.js 에 따로 있다.

// 단계가 바뀔 때 조명이 넘어가는 시간. 카메라 이동(TWEEN_MS = 450)과 맞춘다.
const LIGHT_TWEEN_MS = 450;

// 기본 조명(지금까지 모든 단계가 쓰던 값). 재료 준비 단계와 처음 화면도 이것을 쓴다.
// spot: 결과창 전시 조명(위에서 내리쬐는 스포트라이트) 세기, bg: 배경 그림 밝기(1 = 그대로)
const BASE = {
  hemiSky: 0xfff4e6, hemiGround: 0x957358, hemi: 1.1, // 땅 반사광: 접시 아랫면처럼 아래를 향한 면이 새까매지지 않게
  keyColor: 0xffffff, key: 2.4, keyPos: [3, 6, 4],
  rimColor: 0xffe2c4, rim: 0.8, rimPos: [-4, 3, -3],
  spot: 0, bg: 1,
};

// 재료 준비 작업판(공방): 주광을 옆으로 조금 낮춰 흙 질감과 불순물이 그림자로 도드라지게
const WORKBENCH = { ...BASE, hemi: 0.9, key: 2.6, keyPos: [4, 4, 2] };

// 단계별 조명: BASE 를 복사한 뒤 바꿀 값만 덮어쓴다.
export const LIGHT_PRESETS = {
  base: BASE,
  // 모양 잡기: 옆모습 윤곽이 배경과 잘 떨어지게 윤곽광을 세게
  shape: { ...BASE, rim: 1.6 },
  // 붙이기: 접시와 기둥 사이 이음매 높이가 보이게 옆에서 비추는 빛
  join: { ...BASE, keyPos: [5, 3, 2], rim: 1.0 },
  // 다듬기: 낮은 각도에서 스치는 빛(그레이징 라이트)으로 울퉁불퉁한 곳을 드러낸다.
  // 바탕 빛을 줄여야 요철 그림자가 묻히지 않는다.
  smooth: { ...BASE, hemi: 0.7, key: 2.6, keyPos: [5, 1.5, 2.5] },
  // 구멍·무늬: 옆에서 비춰 홈을 보이게 하고, 구멍 안쪽이 너무 어둡지 않게 바탕 빛은 조금 올린다
  decorate: { ...BASE, hemi: 1.3, keyPos: [4, 3.5, 3] },
  // 굽기: 작업장보다 어둑하고 따뜻하게 해서 모닥불 빛을 살리되, 구워지는 색 변화는 보일 만큼 밝게
  fire: { ...BASE, hemi: 0.75, keyColor: 0xffd8b0, key: 1.5, rim: 0.5 },
  // 결과창: 박물관 전시. 주변(바탕 빛·배경 그림)을 어둡게 가라앉히고, 위에서 좁게 내리쬐는 스포트라이트로
  // 토기만 밝힌다. 그림자도 바로 아래로 떨어지게 주광을 거의 머리 위로 옮기고, 뒤쪽 윤곽광으로 테두리를 살린다.
  result: {
    ...BASE, hemi: 0.55, keyColor: 0xfff0dc, key: 1.4, keyPos: [1.5, 5, 4],
    rimColor: 0xffe8cc, rim: 1.4, rimPos: [-2, 3, -4], spot: 5, bg: 0.4,
  },
  // ── 재료 준비(prep.js setStep). 이름은 core/prep.js 의 PREP_STEPS 와 같다 ──
  // 점토 캐기(강가): 야외 낮. 하늘색 바탕 빛과 높이 뜬 햇빛
  dig: { ...BASE, hemiSky: 0xe3f0ff, hemiGround: 0x7d6b4c, hemi: 1.2, keyColor: 0xfff6e8, key: 2.8, keyPos: [4, 8, 3], rimColor: 0xfff0dc, rim: 0.6 },
  sift: WORKBENCH,
  water: WORKBENCH,
  // 반죽: 접고 누른 자국이 보이게 더 낮은 각도에서 비춘다
  knead: { ...WORKBENCH, hemi: 0.75, key: 2.8, keyPos: [5, 2.5, 1.5] },
  coil: WORKBENCH,
};

// 숫자로 적은 값을 three.js 색·위치 객체로 미리 바꿔 둔다(매 프레임 새로 만들지 않게).
function toState(p) {
  return {
    hemiSky: new THREE.Color(p.hemiSky), hemiGround: new THREE.Color(p.hemiGround), hemi: p.hemi,
    keyColor: new THREE.Color(p.keyColor), key: p.key, keyPos: new THREE.Vector3(...p.keyPos),
    rimColor: new THREE.Color(p.rimColor), rim: p.rim, rimPos: new THREE.Vector3(...p.rimPos),
    spot: p.spot, bg: p.bg,
  };
}
const STATES = Object.fromEntries(Object.entries(LIGHT_PRESETS).map(([name, p]) => [name, toState(p)]));

// 지금 조명 상태를 복사해 둔다(넘어가는 도중에 또 단계가 바뀌어도 지금 모습에서 이어지게).
function snapshot(l) {
  return {
    hemiSky: l.hemi.color.clone(), hemiGround: l.hemi.groundColor.clone(), hemi: l.hemi.intensity,
    keyColor: l.key.color.clone(), key: l.key.intensity, keyPos: l.key.position.clone(),
    rimColor: l.rim.color.clone(), rim: l.rim.intensity, rimPos: l.rim.position.clone(),
    spot: l.spot.intensity, bg: l.scene.backgroundIntensity,
  };
}

// 조명 상태 a 와 b 를 t(0~1)만큼 섞어서 실제 조명에 넣는다.
function blend(l, a, b, t) {
  const { lerp } = THREE.MathUtils;
  l.hemi.color.lerpColors(a.hemiSky, b.hemiSky, t);
  l.hemi.groundColor.lerpColors(a.hemiGround, b.hemiGround, t);
  l.hemi.intensity = lerp(a.hemi, b.hemi, t);
  l.key.color.lerpColors(a.keyColor, b.keyColor, t);
  l.key.intensity = lerp(a.key, b.key, t);
  l.key.position.lerpVectors(a.keyPos, b.keyPos, t);
  l.rim.color.lerpColors(a.rimColor, b.rimColor, t);
  l.rim.intensity = lerp(a.rim, b.rim, t);
  l.rim.position.lerpVectors(a.rimPos, b.rimPos, t);
  l.spot.intensity = lerp(a.spot, b.spot, t);
  l.scene.backgroundIntensity = lerp(a.bg, b.bg, t);
}

export function createLights(scene) {
  const hemi = new THREE.HemisphereLight(0xfff4e6, 0x957358, 1.1);
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(3, 6, 4);
  key.target.position.set(0, HEIGHT / 2, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 20 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  const rim = new THREE.DirectionalLight(0xffe2c4, 0.8);
  rim.position.set(-4, 3, -3);
  // 결과창 전시용 스포트라이트: 토기 바로 위에서 좁게 내리쬔다. 다른 단계에서는 세기 0(꺼짐).
  // 거의 머리 위라 결과창에서 토기가 돌아도 비치는 모습이 같다. 그림자는 주광이 맡으므로 만들지 않는다(가볍게).
  // decay 0: 거리에 따라 어두워지지 않게 해서 세기 숫자를 다른 빛과 비슷하게 맞춘다.
  const spot = new THREE.SpotLight(0xfff0dc, 0, 0, 0.3, 0.7, 0);
  spot.position.set(1, 5, 5); // 앞쪽 위에서 비스듬히: 박물관 조명처럼 몸통 정면까지 비춘다
  spot.target = key.target; // 토기 가운데
  scene.add(hemi, key, key.target, rim, spot);
  return { hemi, key, rim, spot, scene, tween: null };
}

// 단계가 바뀔 때 부른다. now 는 지금 시각(ms).
// instant 를 true 로 주면 넘어가는 효과 없이 바로 바꾼다(레벨 재시작·처음 화면으로 돌아갈 때).
export function setLightPreset(lights, name, now, instant = false) {
  const target = STATES[name] ?? STATES.base;
  if (instant) {
    blend(lights, target, target, 1);
    lights.tween = null;
    return;
  }
  lights.tween = { from: snapshot(lights), to: target, start: now };
}

// 매 프레임 부른다. 넘어가는 중일 때만 조명을 조금씩 바꾼다.
export function updateLights(lights, now) {
  const tw = lights.tween;
  if (!tw) return;
  const t = THREE.MathUtils.smoothstep(now - tw.start, 0, LIGHT_TWEEN_MS);
  blend(lights, tw.from, tw.to, t);
  if (t >= 1) lights.tween = null;
}
