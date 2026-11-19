import * as THREE from 'three';
import { WALL, MAX_HOLES } from '../core/pottery.js';
import { createClayMaterial } from './clay-material.js';

// 쌓기: 위에서 떨어지는 새 흙 고리. 떨어지는 동안만 보이고, 닿으면 토기에 합쳐진다(game/tools/stack.js).
// 토기 메시(pottery.group)에 붙여 같은 좌표를 쓴다.
// 토기와 같은 셰이더(createClayMaterial)를 써서 떨어지는 동안에도 물레 결·안쪽 그늘이 같고, 내려앉아도 겉모습이 바뀌지 않는다.

// 안쪽 벽의 shade. pottery-view.js shadeAt 에서 입구 높이의 안쪽 벽 값(0.3 + 0.42)과 같다.
// 둥근 윗면은 토기 입술처럼 안쪽 끝까지 1 이다.
const INNER_SHADE = 0.72;

// 쌓는 중에는 구멍·무늬가 없다: 빈 구멍 목록, 구멍 0개, 까만 1x1 무늬 텍스처(홈 깊이 0)
function blankClayInputs() {
  const holes = Array.from({ length: MAX_HOLES }, () => new THREE.Vector4());
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  return [holes, { value: 0 }, blank];
}

export class DropRing {
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), createClayMaterial(...blankClayInputs()));
    this.mesh.castShadow = true;
    this.mesh.visible = false;
  }

  // 반지름 r, 높이 y0~y1 의 고리를 만들어 보인다.
  // 토기 단면과 같은 순서(바깥 벽 → 둥근 윗면 → 안쪽 벽 → 둥근 아랫면)라 법선이 바깥을 향한다.
  // 아랫면도 윗면처럼 반원으로 둥글려 흙 띠처럼 보이게 한다(내려앉으면 토기 입술과 겹쳐 가려진다).
  show(r, y0, y1) {
    const pts = [];
    const half = (y, from) => {
      for (let k = 0; k <= 12; k++) {
        const a = from + (k / 12) * Math.PI;
        pts.push(new THREE.Vector2(r - WALL / 2 + (WALL / 2) * Math.cos(a), y + (WALL / 2) * Math.sin(a)));
      }
    };
    half(y1, 0); // 바깥 → 위 → 안쪽
    half(y0, Math.PI); // 안쪽 → 아래 → 바깥
    pts.push(pts[0].clone()); // 처음 점으로 닫는다
    const geo = new THREE.LatheGeometry(pts, 96);
    geo.setAttribute('shade', ringShade(pts, r, geo.attributes.position.count));
    this.mesh.geometry.dispose();
    this.mesh.geometry = geo;
    this.mesh.visible = true;
  }

  // 놓일 자리 위로 떠 있는 높이
  setLift(h) {
    this.mesh.position.y = h;
  }

  hide() {
    this.mesh.visible = false;
  }
}

// 셰이더가 쓰는 정점 속성 shade. 토기(pottery-view.js shadeAt)와 같은 규칙:
// 둥근 윗면(입술)은 모두 1, 둥근 아랫면은 안쪽 끝 INNER_SHADE 에서 바깥 끝 1 로.
// 단면 점 순서: 0~12 윗면(바깥 → 안쪽), 13~25 아랫면(안쪽 → 바깥), 26 닫는 점(= 0).
// LatheGeometry 는 단면 점들을 한 바퀴 돌며 같은 순서로 반복해 놓으므로 정점 i 는 단면 점 i % pts.length 이다.
const TOP_POINTS = 13;
function ringShade(pts, r, count) {
  const mid = r - WALL / 2; // 벽 두께의 가운데
  const profile = pts.map((p, k) => {
    if (k < TOP_POINTS) return 1;
    const t = ((p.x - mid) / (WALL / 2)) * 0.5 + 0.5; // 안쪽 0 ~ 바깥 1
    return INNER_SHADE + (1 - INNER_SHADE) * t;
  });
  const shade = new Float32Array(count);
  for (let i = 0; i < count; i++) shade[i] = profile[i % pts.length];
  return new THREE.BufferAttribute(shade, 1);
}
