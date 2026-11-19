import * as THREE from 'three';
import { RINGS, WALL, MAX_HOLES, EDGE_STEPS, ringY, topY, radiusAt, holeDistance } from '../core/pottery.js';
import { SEGMENTS, COS, SIN, gridIndex } from './geometry.js';

// ── 편집 표시(잡은 높이 띠, 구멍 미리보기) ──────────────────────
function ribbon(count, color, opacity) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(gridIndex(count, 1)); // 정점 2k(안쪽)·2k+1(바깥쪽) 띠, 양면 재질이라 감기 방향 무관
  const mesh = new THREE.Mesh(
    g,
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
  );
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 1;
  return mesh;
}

const AREA_ALPHA = 0.85; // 가장 세게 바뀌는 곳의 불투명도
const AREA_GAMMA = 0.6; // 1보다 작으면 약하게 바뀌는 곳도 희미하게 보인다(굳은 곳을 잡아도 표시가 남게)
const AREA_COLOR = new THREE.Color(0xfff0c8); // 잡을 수 있는 곳
const AREA_LOCKED_COLOR = new THREE.Color(0xec9a86); // 잡을 수 없는 곳(굳은 아래쪽): 옅은 붉은색

function areaShell() {
  const count = RINGS * (SEGMENTS + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(gridIndex(RINGS, SEGMENTS));
  const mesh = new THREE.Mesh(
    g,
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
  );
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 1;
  return mesh;
}

// 표면 위 원판(fill: 중심~경계)과 테두리(ring)를 구멍 자리에 맞춰 놓는다. inner 면 안쪽 벽 위.
function placeDisc(radii, hole, fillMesh, ringMesh, inner) {
  const R = radiusAt(radii, hole.y);
  const fill = fillMesh.geometry.attributes.position;
  const ring = ringMesh.geometry.attributes.position;
  const at = (attr, v, rho, p) => {
    const y = hole.y + rho * Math.sin(p);
    const th = hole.theta + (rho * Math.cos(p)) / R;
    const r = radiusAt(radii, y) + (inner ? -WALL - 0.006 : 0.006);
    attr.setXYZ(v, r * Math.cos(th), y, r * Math.sin(th));
  };
  for (let k = 0; k <= EDGE_STEPS; k++) {
    const p = (k / EDGE_STEPS) * Math.PI * 2;
    at(fill, 2 * k, 0, p);
    at(fill, 2 * k + 1, hole.rho, p);
    at(ring, 2 * k, hole.rho, p);
    at(ring, 2 * k + 1, hole.rho + 0.014, p);
  }
  fill.needsUpdate = true;
  ring.needsUpdate = true;
}

export class SurfaceMarks {
  constructor() {
    this.group = new THREE.Group();
    this.area = areaShell();
    this.holeFill = ribbon(EDGE_STEPS + 1, 0x2a1a10, 0.55);
    this.holeRing = ribbon(EDGE_STEPS + 1, 0xfff3d6, 0.95);
    // 구멍 자리 표시(희미한 원). 미리보기·변형 표시와 따로 켜고 끈다.
    this.slots = Array.from({ length: MAX_HOLES }, () => [ribbon(EDGE_STEPS + 1, 0x3a2214, 0.2), ribbon(EDGE_STEPS + 1, 0xfff3d6, 0.35)]);
    this.group.add(...this.slots.flat(), this.area, this.holeFill, this.holeRing);
  }

  // 구멍 자리마다 희미한 원을 그린다. 이미 구멍이 있는 자리는 표시하지 않는다.
  showSlots(radii, slots, holes) {
    this.slots.forEach(([fill, ring], i) => {
      const slot = slots[i];
      const taken = slot && holes.some((h) => holeDistance(h, radiusAt(radii, h.y), slot.y, slot.theta) < h.rho + slot.rho);
      fill.visible = ring.visible = Boolean(slot) && !taken;
      if (fill.visible) placeDisc(radii, slot, fill, ring, false);
    });
  }

  hideSlots() {
    for (const [fill, ring] of this.slots) fill.visible = ring.visible = false;
  }

  // 변형 영역: 바깥 벽을 덮는 얇은 껍질. 고리마다 변형 세기(deformWeights)만큼 진하게 칠한다.
  // locked: 잡을 수 없는 곳이면 붉게 칠한다.
  showArea(radii, weights, built, locked = false) {
    const top = topY(built);
    const pos = this.area.geometry.attributes.position;
    const col = this.area.geometry.attributes.color;
    const c = locked ? AREA_LOCKED_COLOR : AREA_COLOR;
    for (let i = 0; i < RINGS; i++) {
      const r = radii[i] + 0.008;
      const y = Math.min(ringY(i), top);
      const a = AREA_ALPHA * weights[i] ** AREA_GAMMA;
      for (let j = 0; j <= SEGMENTS; j++) {
        const v = i * (SEGMENTS + 1) + j;
        pos.setXYZ(v, r * COS[j], y, r * SIN[j]);
        col.setXYZW(v, c.r, c.g, c.b, a);
      }
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.area.visible = true;
  }

  // inner: 안쪽 벽을 눌렀으면 미리보기를 안쪽 면 위에 그린다.
  showHole(radii, hole, ok, inner) {
    placeDisc(radii, hole, this.holeFill, this.holeRing, inner);
    this.holeRing.material.color.set(ok ? 0xfff3d6 : 0xe0483a);
    this.holeFill.material.color.set(ok ? 0x2a1a10 : 0xc0392b);
    this.holeFill.material.opacity = ok ? 0.55 : 0.3;
    this.holeFill.visible = true;
    this.holeRing.visible = true;
  }

  hide() {
    this.area.visible = false;
    this.holeFill.visible = false;
    this.holeRing.visible = false;
  }
}
