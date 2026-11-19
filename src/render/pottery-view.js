import * as THREE from 'three';
import { HEIGHT, RINGS, WALL, FLOOR, MAX_HOLES, EDGE_STEPS, ringY, topY, radiusAt } from '../core/pottery.js';
import { SEGMENTS, COS, SIN, gridIndex } from './geometry.js';
import { createClayMaterial } from './clay-material.js';

// 토기 메시: 단면(radii)을 둘레로 돌린 회전체와 구멍 절단면. 상태가 바뀔 때마다 정점을 다시 계산한다.

const LIP_STEPS = 6; // 둥근 입술 분할 수
const INNER_FROM = Math.ceil(((FLOOR + 0.05) / HEIGHT) * (RINGS - 1)); // 안쪽 벽이 시작되는 고리
const PROFILE_LEN = 2 + (RINGS - 1) + (LIP_STEPS - 1) + (RINGS - INNER_FROM) + 2;

// 닫힌 단면: 바닥 중심 → 바깥 바닥 → 바깥 벽 → 둥근 입술 → 안쪽 벽 → 안쪽 바닥 중심.
// 이 순서로 돌면 (dy, -dx) 가 항상 표면 바깥(안쪽 벽은 빈 공간 쪽)을 향한다.
// 아직 쌓지 않은 고리는 지금 입구 높이(top)에 겹쳐 두어 보이지 않게 한다(정점 수는 늘 같다).
// floorY: 안쪽 바닥 높이. 높이면(붙인 제기형 토기의 접시 바닥) 그 아래 안쪽 벽은 바닥 한 점에 겹쳐 속이 찬 기둥이 된다.
const PX = new Float32Array(PROFILE_LEN);
const PY = new Float32Array(PROFILE_LEN);
function fillProfile(radii, built, floorY) {
  const topH = topY(built);
  let n = 0;
  const put = (x, y) => {
    PX[n] = x;
    PY[n] = y;
    n++;
  };
  put(0, 0);
  put(Math.max(radii[0] - 0.04, 0.05), 0);
  for (let i = 1; i < RINGS; i++) put(radii[i], Math.min(ringY(i), topH));
  const top = radii[built - 1];
  for (let k = 1; k < LIP_STEPS; k++) {
    const a = (k / LIP_STEPS) * Math.PI;
    put(top - WALL / 2 + (WALL / 2) * Math.cos(a), topH + (WALL / 2) * Math.sin(a));
  }
  const innerFrom = Math.min(Math.ceil(((floorY + 0.05) / HEIGHT) * (RINGS - 1)), RINGS - 1); // 기본 바닥이면 INNER_FROM
  const floorR = Math.max(Math.min(radiusAt(radii, floorY), radii[innerFrom]) - WALL - 0.04, 0.02);
  for (let i = RINGS - 1; i >= INNER_FROM; i--) {
    if (ringY(i) < floorY) put(floorR, floorY);
    else put(radii[i] - WALL, Math.min(ringY(i), topH));
  }
  put(floorR, floorY);
  put(0, floorY);
}

// 안쪽은 깊을수록 어둡게(빛이 덜 드는 효과를 미리 구워 둔다). 깊이는 지금 입구 높이 기준.
const INNER_START = 2 + (RINGS - 1) + (LIP_STEPS - 1);
function shadeAt(k, built, floorY) {
  if (k < INNER_START) return 1;
  if (k >= PROFILE_LEN - 2) return 0.28;
  const topH = topY(built);
  const y = THREE.MathUtils.clamp(ringY(RINGS - 1 - (k - INNER_START)), floorY, topH);
  return 0.3 + 0.42 * ((y - floorY) / (topH - floorY));
}

// 겹쳐 둔 점을 건너뛰고 앞뒤로 다른 점을 찾는다(법선이 0 이 되지 않게).
function distinct(k, dir) {
  let j = k + dir;
  while (j > 0 && j < PROFILE_LEN - 1 && PX[j] === PX[k] && PY[j] === PY[k]) j += dir;
  return THREE.MathUtils.clamp(j, 0, PROFILE_LEN - 1);
}

export class PotteryView {
  // patternTexture: 무늬 텍스처(pattern-texture.js 의 PatternTexture)
  constructor(patternTexture) {
    this.patternTexture = patternTexture;
    this.group = new THREE.Group();

    const count = PROFILE_LEN * (SEGMENTS + 1);
    const body = new THREE.BufferGeometry();
    body.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    body.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    body.setAttribute('shade', new THREE.BufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage));
    this.shadeKey = ''; // 그늘을 마지막으로 계산한 쌓은 고리 수·바닥 높이
    body.setIndex(gridIndex(PROFILE_LEN, SEGMENTS));

    this.holeUniforms = Array.from({ length: MAX_HOLES }, () => new THREE.Vector4());
    this.holeCount = { value: 0 };
    this.mesh = new THREE.Mesh(body, createClayMaterial(this.holeUniforms, this.holeCount, patternTexture.texture));
    this.mesh.castShadow = true;
    this.group.add(this.mesh);

    // 구멍 절단면: 경계를 따라 바깥 벽과 안쪽 벽을 잇는 짧은 관. 벽 두께가 보이게 한다.
    const cutCount = MAX_HOLES * (EDGE_STEPS + 1) * 2;
    const cut = new THREE.BufferGeometry();
    cut.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cutCount * 3), 3).setUsage(THREE.DynamicDrawUsage));
    cut.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(cutCount * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const cutIndex = [];
    for (let h = 0; h < MAX_HOLES; h++) {
      for (let k = 0; k < EDGE_STEPS; k++) {
        const a = (h * (EDGE_STEPS + 1) + k) * 2;
        cutIndex.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    cut.setIndex(cutIndex);
    cut.setDrawRange(0, 0);
    this.cut = new THREE.Mesh(
      cut,
      new THREE.MeshStandardMaterial({ color: 0x8a4c2e, roughness: 0.95, side: THREE.DoubleSide }),
    );
    this.cut.frustumCulled = false;
    this.group.add(this.cut);
  }

  // patterns 를 주면 무늬 텍스처도 다시 그린다(변형 중 매 프레임에는 주지 않는다).
  // built: 쌓은 고리 수(그 위는 아직 없는 부분), floorY: 안쪽 바닥 높이(fillProfile 참고)
  update(radii, built, holes, patterns, floorY = FLOOR) {
    fillProfile(radii, built, floorY);
    const pos = this.mesh.geometry.attributes.position;
    const nor = this.mesh.geometry.attributes.normal;
    const key = `${built}:${floorY}`;
    if (key !== this.shadeKey) {
      const shade = this.mesh.geometry.attributes.shade;
      for (let k = 0; k < PROFILE_LEN; k++) shade.array.fill(shadeAt(k, built, floorY), k * (SEGMENTS + 1), (k + 1) * (SEGMENTS + 1));
      shade.needsUpdate = true;
      this.shadeKey = key;
    }
    for (let k = 0; k < PROFILE_LEN; k++) {
      const prev = distinct(k, -1);
      const next = distinct(k, 1);
      const tx = PX[next] - PX[prev];
      const ty = PY[next] - PY[prev];
      const len = Math.hypot(tx, ty) || 1;
      const nx = ty / len;
      const ny = -tx / len;
      for (let j = 0; j <= SEGMENTS; j++) {
        const v = k * (SEGMENTS + 1) + j;
        pos.setXYZ(v, PX[k] * COS[j], PY[k], PX[k] * SIN[j]);
        nor.setXYZ(v, nx * COS[j], ny, nx * SIN[j]);
      }
    }
    pos.needsUpdate = true;
    nor.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();

    for (let i = 0; i < MAX_HOLES; i++) {
      const h = holes[i];
      if (h) this.holeUniforms[i].set(h.y, h.theta, h.rho, radiusAt(radii, h.y));
    }
    this.holeCount.value = holes.length;
    this.updateCut(radii, holes);
    if (patterns) this.patternTexture.draw(radii, patterns);
  }

  updateCut(radii, holes) {
    const pos = this.cut.geometry.attributes.position;
    const nor = this.cut.geometry.attributes.normal;
    const EPS = 0.0015; // 둘레 분할로 생기는 미세한 틈을 덮도록 벽 밖으로 살짝 연장
    holes.forEach((h, hi) => {
      const R = radiusAt(radii, h.y);
      const rr = h.rho / Math.cos(Math.PI / EDGE_STEPS); // 외접 다각형: 셰이더 경계를 빈틈없이 덮는다
      for (let k = 0; k <= EDGE_STEPS; k++) {
        const p = (k / EDGE_STEPS) * Math.PI * 2;
        const y = h.y + rr * Math.sin(p);
        const th = h.theta + (rr * Math.cos(p)) / R;
        const r = radiusAt(radii, y);
        const c = Math.cos(th);
        const s = Math.sin(th);
        const v = (hi * (EDGE_STEPS + 1) + k) * 2;
        pos.setXYZ(v, (r + EPS) * c, y, (r + EPS) * s);
        pos.setXYZ(v + 1, (r - WALL - EPS) * c, y, (r - WALL - EPS) * s);
        // 구멍 중심을 향하는 법선
        const nx = Math.cos(p) * s;
        const ny = -Math.sin(p);
        const nz = -Math.cos(p) * c;
        nor.setXYZ(v, nx, ny, nz);
        nor.setXYZ(v + 1, nx, ny, nz);
      }
    });
    pos.needsUpdate = true;
    nor.needsUpdate = true;
    this.cut.geometry.setDrawRange(0, holes.length * EDGE_STEPS * 6);
  }
}
