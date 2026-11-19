import * as THREE from 'three';
import { MAX_HOLES, FLOOR, HEIGHT } from '../core/pottery.js';

// 토기 셰이더: MeshStandardMaterial 에 구멍(discard)·무늬 홈(범프)·물레 결·안쪽 그늘·굽기 색·구운 겉면을 끼워 넣는다.
// 정점 속성 shade(바깥 벽 1, 안쪽 벽은 깊을수록 어둡게)가 필요하다(pottery-view.js 참고).

const GROOVE_DEPTH = 0.004; // 무늬 홈의 겉보기 깊이(법선을 기울이는 정도)
const GRAIN_DEPTH = 0.0004; // 구운 겉면 흙 알갱이의 겉보기 깊이(아주 얕게: 크게 하면 돌 때 반짝거린다)

// 모든 토기 재질(빚는 토기·받침 기둥·떨어지는 고리)이 함께 쓰는 유니폼. 값을 한 번 바꾸면 셋 모두에 적용된다.
export const clayShared = {
  uBake: { value: 0 }, // 구운 정도 0~1 (campfire.js 가 굽기 진행도로 바꾸고, reset 이 0 으로 돌린다)
};

// 굽기 색 정류장(진행도 순서). 셰이더 안은 선형 색공간이라 THREE.Color 로 바꿔서 넣는다.
const BAKE_COLORS = {
  wet: 0xb8714a, // 굽기 전(빚는 동안): 재료 준비의 반죽과 이어지는 흙색(원래 토기 색)
  dry: 0xc9a07c, // 마르며 밝아짐: 붉은 기가 빠지고 옅어진다
  orange: 0xc8743f, // 불기운에 주황빛
  baked: 0x94502f, // 다 구운 붉은 갈색
};
const SOOT_COLOR = 0x3a2a22; // 그을음 반점(흑반): 불길·땔감이 닿은 자리가 검게 그을린다
const glslColor = (hex) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

export function createClayMaterial(holeUniforms, holeCount, patternMap) {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0 });
  // 구멍 가장자리의 반투명 alpha 를 MSAA 샘플 커버리지로 바꿔 계단 현상을 줄인다.
  material.alphaToCoverage = true;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHoles = { value: holeUniforms };
    shader.uniforms.uHoleCount = holeCount;
    shader.uniforms.uPattern = { value: patternMap };
    shader.uniforms.uBake = clayShared.uBake; // 같은 객체를 넘겨야 세 재질이 값을 함께 쓴다
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float shade;\nvarying float vShade;\nvarying vec3 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = shade;\nvLocal = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec4 uHoles[${MAX_HOLES}]; // (높이, 각도, 반지름, 구멍 높이의 바깥 반지름)
uniform int uHoleCount;
uniform sampler2D uPattern; // 무늬 홈 깊이(펼친 바깥 벽)
uniform float uBake; // 구운 정도 0~1
varying float vShade;
varying vec3 vLocal;

// 굽기 얼룩용 값 노이즈(0~1). 각도 대신 위치(x, z)로 읽어 둘레를 한 바퀴 돌아도 이음매가 없다.
float bakeHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float bakeNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(bakeHash(i), bakeHash(i + vec2(1.0, 0.0)), f.x),
             mix(bakeHash(i + vec2(0.0, 1.0)), bakeHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// 구운 정도 k(0~1)에 따른 흙 색: 흙색 → 마름 → 주황 → 붉은 갈색
vec3 bakeColor(float k) {
  vec3 c = mix(${glslColor(BAKE_COLORS.wet)}, ${glslColor(BAKE_COLORS.dry)}, smoothstep(0.0, 0.3, k));
  c = mix(c, ${glslColor(BAKE_COLORS.orange)}, smoothstep(0.35, 0.65, k));
  return mix(c, ${glslColor(BAKE_COLORS.baked)}, smoothstep(0.7, 1.0, k));
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float carve = 0.0;
float bakeK = 0.0; // 이 점의 구운 정도(roughness 에서도 쓴다)
float fired = 0.0; // 다 구운 겉면이 드러난 정도(굽기 끝무렵 0 → 1, 결과창까지 이어진다)
float grain = 0.0; // 흙 알갱이 노이즈(색 차·범프)
{
  // 굽기: 불에 가까운 아래쪽부터 구워지고, 노이즈로 고르지 않게 번진다.
  // 노이즈 세기는 굽는 도중에만 커지므로 굽기 전(uBake = 0)과 다 구운 뒤(uBake = 1)에는 고르다.
  float h = clamp(vLocal.y / ${HEIGHT.toFixed(3)}, 0.0, 1.0);
  float n = 0.5 * (bakeNoise(vLocal.xy * 6.0) + bakeNoise(vLocal.zy * 6.0 + 17.0));
  float spread = 4.0 * uBake * (1.0 - uBake);
  bakeK = clamp(uBake * 1.75 - h * 0.6 + (n - 0.5) * 0.5 * spread, 0.0, 1.0);
  vec3 col = bakeColor(bakeK);

  // 다 구운 토기의 겉면: 흙 알갱이 같은 잔 색 차와 그을음 반점(흑반).
  // 굽기 끝무렵(uBake 0.6~1)에 서서히 생기므로 결과창으로 넘어갈 때 겉모습이 튀지 않고, 재시작(uBake = 0)하면 사라진다.
  fired = smoothstep(0.6, 1.0, uBake);
  grain = 0.5 * (bakeNoise(vLocal.xy * 70.0) + bakeNoise(vLocal.zy * 70.0 + 31.0));
  float sootN = 0.5 * (bakeNoise(vLocal.xy * 5.0 + 5.0) + bakeNoise(vLocal.zy * 5.0 + 41.0));
  float soot = smoothstep(0.64, 0.8, sootN) * (1.0 - 0.6 * h) * fired; // 작은 반점 몇 개, 불에 가까운 아래쪽에 더 많이
  col *= mix(1.0, 0.9 + 0.2 * grain, fired);
  col = mix(col, ${glslColor(SOOT_COLOR)}, 0.28 * soot);
  diffuseColor.rgb *= col; // material.color 는 흰색이라 이 색이 그대로 바탕색이 된다
}
{
  float theta = atan(vLocal.z, vLocal.x);
  float open = 1.0;
  for (int i = 0; i < ${MAX_HOLES}; i++) {
    if (i >= uHoleCount) break;
    vec4 h = uHoles[i];
    float dt = theta - h.y;
    dt = atan(sin(dt), cos(dt));
    float d = length(vec2(dt * h.w, vLocal.y - h.x));
    float aa = fwidth(d) + 1e-4;
    open = min(open, smoothstep(h.z - aa, h.z + aa, d));
  }
  if (open < 0.02) discard;
  diffuseColor.a *= open;
  // 무늬는 바깥 벽에만. 화면 미분을 쓰므로 분기 없이 읽고 곱해서 거른다.
  float outer = step(0.99, vShade) * step(${(FLOOR + 0.04).toFixed(3)}, vLocal.y) * step(vLocal.y, ${HEIGHT.toFixed(3)});
  carve = texture2D(uPattern, vec2((theta + PI) / PI2, vLocal.y / ${HEIGHT.toFixed(3)})).r * outer;
  // 물레 자국처럼 보이는 가는 가로 결
  float lines = 0.965 + 0.035 * sin(vLocal.y * 150.0 + sin(theta * 3.0) * 1.5);
  diffuseColor.rgb *= vShade * lines * (1.0 - 0.35 * carve);
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
// 젖은 흙은 살짝 반들거리고(덜 거칠고), 마르고 구울수록 거칠어진다.
roughnessFactor = mix(0.62, 0.9, smoothstep(0.0, 0.3, bakeK));
roughnessFactor = mix(roughnessFactor, 0.97, fired); // 다 구운 토기는 빛을 거의 반사하지 않는 거친 표면`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  // 무늬 홈과 구운 겉면의 흙 알갱이: 높이(relief)의 기울기만큼 법선을 기울인다(범프 매핑).
  // 화면 1px 의 표면 길이로 나눠 확대해도 같은 경사.
  vec3 px = dFdx(-vViewPosition);
  vec3 py = dFdy(-vViewPosition);
  vec3 sx = normalize(px);
  vec3 sy = normalize(py);
  float relief = ${GROOVE_DEPTH.toFixed(4)} * carve + ${GRAIN_DEPTH.toFixed(4)} * grain * fired;
  vec2 dh = -vec2(dFdx(relief) / length(px), dFdy(relief) / length(py));
  vec3 r1 = cross(sy, normal);
  vec3 r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
}`,
      );
  };
  return material;
}
