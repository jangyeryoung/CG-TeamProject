import * as THREE from 'three';
import { FIRE_GOAL_S } from '../core/fire.js';
import { clayShared } from './clay-material.js';

const FIRE_Y = -0.42; // 땔감 바닥 높이(토기 바닥은 y = 0)
const GROUND_Y = FIRE_Y - 0.12; // 공터 땅 높이
const GLOW = new THREE.Color(0xff6a1a);


function flameMaterial(color) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
}

const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 1, metalness: 0 });

// 굽기 장면의 배경: 마을 바깥 공터. 청동기 시대 토기는 가마 없이 야외의 맨땅(얕은 구덩이)에서 구웠다(노천 소성).
// 하늘, 불 자리 둘레가 그을린 다져진 맨땅, 둘레의 풀밭, 멀리 둥근 초가지붕 움집(반지하라 지붕만 보인다), 나무, 언덕.
// 카메라를 빙 돌려 볼 수 있으므로 사방을 채운다.
function buildYard() {
  const yard = new THREE.Group();

  const skyGeo = new THREE.SphereGeometry(38, 24, 16);
  const skyPos = skyGeo.attributes.position;
  const skyColor = new Float32Array(skyPos.count * 3);
  const low = new THREE.Color(0xf6e7c8);
  const high = new THREE.Color(0x8fc4de);
  const c = new THREE.Color();
  for (let i = 0; i < skyPos.count; i++) {
    c.lerpColors(low, high, THREE.MathUtils.clamp(skyPos.getY(i) / 38, 0, 1) ** 0.6);
    skyColor.set([c.r, c.g, c.b], i * 3);
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(skyColor, 3));
  yard.add(new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, toneMapped: false, depthWrite: false })));

  // 땅: 가운데(불 자리)는 재와 그을음, 그 둘레는 다져진 맨땅, 멀어질수록 풀밭
  const ringGeo = new THREE.RingGeometry(0.01, 34, 96, 48).rotateX(-Math.PI / 2); // 가운데부터 고리 모양으로 잘게 나눈 원판
  const pos = ringGeo.attributes.position;
  const color = new Float32Array(pos.count * 3);
  const ash = new THREE.Color(0x3b322b);
  const scorched = new THREE.Color(0x6e5440);
  const earth = new THREE.Color(0xa8875f);
  const grass = new THREE.Color(0x8d9f55);
  const { smoothstep } = THREE.MathUtils;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const wob = Math.sin(x * 0.9 + z * 0.4) * Math.sin(z * 0.7 - x * 0.3 + 1.3);
    pos.setY(i, GROUND_Y + 0.12 * wob * smoothstep(r, 4, 9)); // 불 둘레는 평평하게
    c.copy(ash);
    c.lerp(scorched, smoothstep(r, 0.9, 1.7));
    c.lerp(earth, smoothstep(r, 1.6, 2.8));
    c.lerp(grass, smoothstep(r + 1.5 * wob, 5, 10));
    color.set([c.r, c.g, c.b], i * 3);
  }
  ringGeo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  ringGeo.computeVertexNormals();
  // 그림자는 받지 않는다: 그림자 카메라 범위(토기 둘레)를 벗어난 넓은 땅에 그림자가 길게 번진다.
  yard.add(new THREE.Mesh(ringGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 })));

  // 움집: 둥근 반지하 집이라 땅 위로는 짚을 덮은 원뿔 지붕만 보인다
  const roofGeo = new THREE.ConeGeometry(2.3, 2.1, 20).translate(0, 1.05, 0);
  const thatch = mat(0xa58a58);
  for (const [a, d, k] of [[0.5, 13, 1], [1.25, 15, 1.15], [2.4, 14, 0.95], [3.6, 16, 1.1], [5.2, 13.5, 1]]) {
    const hut = new THREE.Mesh(roofGeo, thatch);
    hut.position.set(Math.sin(a) * d, GROUND_Y - 0.05, Math.cos(a) * d);
    hut.scale.setScalar(k);
    yard.add(hut);
  }

  // 나무와 언덕
  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.16, 0.9, 7).translate(0, 0.45, 0);
  const leafGeo = new THREE.ConeGeometry(0.75, 1.5, 8).translate(0, 0.75, 0);
  const trunk = mat(0x5a3b22);
  const leaves = [mat(0x4f6f3c), mat(0x5d7f45)];
  for (let i = 0; i < 22; i++) {
    const a = i * 0.2856 * Math.PI + 0.3;
    const d = 19 + ((i * 5.3) % 5);
    const tree = new THREE.Group();
    const lower = new THREE.Mesh(leafGeo, leaves[0]);
    lower.position.y = 0.7;
    const top = new THREE.Mesh(leafGeo, leaves[1]);
    top.position.y = 1.45;
    top.scale.setScalar(0.72);
    tree.add(new THREE.Mesh(trunkGeo, trunk), lower, top);
    tree.position.set(Math.sin(a) * d, GROUND_Y, Math.cos(a) * d);
    tree.scale.setScalar(1.3 + ((i * 0.37) % 0.6));
    yard.add(tree);
  }
  for (const [a, r, hex] of [[0.2, 8, 0x86995c], [1.4, 10, 0x758d54], [2.6, 7, 0x8fa062], [3.7, 9, 0x7f9358], [4.9, 8, 0x86995c], [5.8, 7, 0x758d54]]) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 10), mat(hex));
    hill.scale.y = 0.42;
    hill.position.set(Math.sin(a) * 30, GROUND_Y, Math.cos(a) * 30);
    yard.add(hill);
  }
  return yard;
}

// 노천 소성 불 자리: 청동기 시대에는 가마나 돌 화덕 없이, 땅을 얕게 판 구덩이에 땔감을 깔고 토기를 얹은 뒤
// 둘레에 짚과 잔가지를 기대어 쌓아 구웠다. 실제로는 토기를 땔감으로 거의 덮었지만, 게임에서는 색이 변하는 것을
// 보여야 하므로 땔감을 토기 바닥 높이(y = 0) 아래까지만 쌓는다.
function buildPit() {
  const pit = new THREE.Group();
  // 얕은 구덩이: 그을린 바닥과, 파낸 흙을 둘레에 낮게 북돋운 둔덕
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.75, 40).rotateX(-Math.PI / 2), mat(0x2f2620));
  floor.position.y = GROUND_Y - 0.04;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.18, 8, 48).rotateX(Math.PI / 2), mat(0x9a7a52));
  rim.scale.y = 0.35;
  rim.position.y = GROUND_Y;
  pit.add(floor, rim);

  // 바닥에 깐 땔감: 굵은 가지를 두 겹 엇갈려 깔아 그 위에 토기가 얹힌다(맨 윗면이 y ≈ 0).
  const wood = [mat(0x4a2d1a), mat(0x5b3a24)];
  const branchGeo = new THREE.CylinderGeometry(0.075, 0.09, 2.3, 8).rotateZ(Math.PI / 2);
  [FIRE_Y + 0.09, FIRE_Y + 0.25].forEach((y, layer) => {
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(branchGeo, wood[(i + layer) % 2]);
      m.position.set(0, y + 0.02 * Math.sin(i * 2.3), (i - 2) * 0.32);
      m.rotation.y = layer * (Math.PI / 2) + 0.08 * Math.sin(i * 1.7);
      if (layer) m.position.set(m.position.z, m.position.y, 0); // 윗겹은 아랫겹과 직각
      m.scale.x = 0.85 + 0.15 * Math.cos(i * 1.3);
      pit.add(m);
    }
  });

  // 둘레에 기대어 쌓은 짚단과 잔가지: 바깥 밑동에서 토기 쪽으로 비스듬히 눕힌다.
  const straw = [mat(0xc9a55e), mat(0xb08a48)];
  const strawGeo = new THREE.CylinderGeometry(0.015, 0.1, 0.85, 7).translate(0, 0.42, 0); // 밑동은 묶여 굵고 끝은 가늘게 흩어진 짚 다발
  const twigGeo = new THREE.CylinderGeometry(0.025, 0.035, 0.95, 5).translate(0, 0.47, 0);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2 + 0.08 * Math.sin(i * 3.1);
    const twig = i % 3 === 2;
    const m = new THREE.Mesh(twig ? twigGeo : strawGeo, twig ? wood[i % 2] : straw[i % 2]);
    const r = 1.6 + 0.08 * Math.sin(i * 2.7);
    m.position.set(Math.cos(a) * r, FIRE_Y - 0.06, Math.sin(a) * r);
    // 위쪽 끝이 안쪽(토기 쪽)으로 오도록 바깥 방향 축을 기준으로 기울인다. 끝이 토기 바닥 높이를 넘지 않는다.
    m.rotation.order = 'YZX';
    m.rotation.y = -a;
    m.rotation.z = 1.05 + 0.1 * Math.sin(i * 1.9);
    pit.add(m);
  }
  return pit;
}

// 토기 아래의 불 자리(노천 소성), 흔들리는 불꽃, 주황 불빛. 누름 판정은 넉넉한 보이지 않는 원기둥으로 한다.
export class Campfire {
  constructor() {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.group.add(buildYard()); // 굽기 단계에만 보이는 바깥 공터(움집 안 배경 그림을 가린다)
    this.group.add(buildPit());

    // 불꽃: 바깥 주황, 안쪽 노랑. 깔린 땔감 사이와 둘레의 짚 사이에서 피어오른다.
    const coneGeo = new THREE.ConeGeometry(0.2, 1, 12, 1, true).translate(0, 0.5, 0);
    const outer = flameMaterial(0xff5a14);
    const inner = flameMaterial(0xffc23a);
    this.flames = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const r = i % 2 ? 1.2 : 0.6;
      const m = new THREE.Mesh(coneGeo, i % 2 ? outer : inner);
      m.position.set(Math.cos(a) * r, FIRE_Y + 0.08, Math.sin(a) * r);
      m.userData.phase = i * 1.7;
      this.flames.push(m);
      this.group.add(m);
    }

    this.light = new THREE.PointLight(0xff7a2a, 0, 6, 1.5);
    this.light.position.y = FIRE_Y + 0.3;
    this.group.add(this.light);

    this.hitArea = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 0.9, 16), new THREE.MeshBasicMaterial({ visible: false }));
    this.hitArea.position.y = FIRE_Y;
    this.group.add(this.hitArea);
  }

  // 불 세기에 맞춰 불꽃 높이·불빛을 바꾸고, 구운 정도(0~1)만큼 토기 빛깔을 짙게 한다.
  update(now, fire, potMaterial) {
    const t = now / 1000;
    for (const m of this.flames) {
      const flicker = 0.8 + 0.2 * Math.sin(t * 9 + m.userData.phase) + 0.1 * Math.sin(t * 23 + m.userData.phase * 3);
      const h = (0.15 + fire.heat * 1.1) * flicker;
      m.scale.set(0.6 + fire.heat * 0.6, h, 0.6 + fire.heat * 0.6);
      m.visible = h > 0.05;
    }
    this.light.intensity = fire.heat * 10;
    clayShared.uBake.value = fire.baked / FIRE_GOAL_S; // 세 토기 재질이 함께 쓰는 구운 정도
    potMaterial.emissive.copy(GLOW).multiplyScalar(fire.heat * 0.12);
  }

  // 레벨을 새로 시작할 때: 모닥불을 숨기고 토기 빛깔을 처음대로 돌린다.
  reset(potMaterial) {
    this.group.visible = false;
        clayShared.uBake.value = 0; // 다시 젖은 흙으로
    potMaterial.emissive.setRGB(0, 0, 0);
  }
}
