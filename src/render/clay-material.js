import * as THREE from 'three';
import { MAX_HOLES, FLOOR, HEIGHT } from '../core/pottery.js';

// 토기 셰이더: MeshStandardMaterial 에 구멍(discard)·무늬 홈(범프)·물레 결·안쪽 그늘을 끼워 넣는다.
// 정점 속성 shade(바깥 벽 1, 안쪽 벽은 깊을수록 어둡게)가 필요하다(pottery-view.js 참고).

const GROOVE_DEPTH = 0.004; // 무늬 홈의 겉보기 깊이(법선을 기울이는 정도)

export function createClayMaterial(holeUniforms, holeCount, patternMap) {
  const material = new THREE.MeshStandardMaterial({ color: 0xb8714a, roughness: 0.88, metalness: 0 });
  // 구멍 가장자리의 반투명 alpha 를 MSAA 샘플 커버리지로 바꿔 계단 현상을 줄인다.
  material.alphaToCoverage = true;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHoles = { value: holeUniforms };
    shader.uniforms.uHoleCount = holeCount;
    shader.uniforms.uPattern = { value: patternMap };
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
varying float vShade;
varying vec3 vLocal;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float carve = 0.0;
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
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  // 무늬 홈: 깊이 마스크의 기울기만큼 법선을 기울인다(범프 매핑). 화면 1px 의 표면 길이로 나눠 확대해도 같은 경사.
  vec3 px = dFdx(-vViewPosition);
  vec3 py = dFdy(-vViewPosition);
  vec3 sx = normalize(px);
  vec3 sy = normalize(py);
  vec2 dh = -${GROOVE_DEPTH.toFixed(4)} * vec2(dFdx(carve) / length(px), dFdy(carve) / length(py));
  vec3 r1 = cross(sy, normal);
  vec3 r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  normal = normalize(abs(det) * normal - sign(det) * (dh.x * r1 + dh.y * r2));
}`,
      );
  };
  return material;
}
