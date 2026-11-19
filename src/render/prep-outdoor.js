import * as THREE from 'three';
import { VoxelMound, noise, smoothSphere } from './prep-clay.js';

// 재료 준비 1 — 강가: 하늘·땅·강·건너편 산과 나무, 그리고 점토를 캐는 데 쓰는 것들(점토 둔덕, 돌괭이, 캔 덩이, 바구니).
// 무엇을 누르면 어떻게 되는지는 game/stages/prep.js 가 정하고, 여기서는 물체를 만들고 움직이는 방법만 둔다.
// 카메라는 +z 쪽에서 -z 쪽(강)을 본다. 점토를 캐는 자리의 땅이 y = 0.

const { clamp, smoothstep } = THREE.MathUtils;
const mat = (color, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });

const RIVER_NEAR = -2.1; // 이쪽 물가(z)
const RIVER_FAR = -8.8; // 건너편 물가
const WATER_Y = -0.12;
const MOUND = new THREE.Vector3(-0.45, 0, 0.15); // 점토 둔덕 자리
const BASKET = new THREE.Vector3(1.8, 0, 1.0);
const HOE_REST = { x: 1.3, y: 0, z: -0.9, rz: -0.3 }; // 쓰지 않을 때: 손잡이 끝을 땅에 꽂아 세워 둔 자리와 기울기
const HOE_HEAD = 1.4; // 손잡이 끝에서 돌날을 묶은 곳까지(자루 방향)
const HOE_TIP = { x: -0.44, y: 1.3 }; // 날 끝의 자리(괭이 기준: y 가 자루 방향)
const HOE_UP = 0.35; // 치켜들었을 때의 기울기(rotation.z)
const HOE_DOWN = 1.75; // 내리쳤을 때의 기울기: 자루가 거의 눕고 날이 아래를 향한다

// 돌괭이 한 번 휘두르기(초): 치켜들기 → 내리치기 → 흙을 긁어 당기기 → 제자리로
const SWING = { raise: 0.2, hit: 0.34, hold: 0.5, end: 0.85 };
const FLY_S = 0.6; // 캔 덩이가 바구니까지 날아가는 시간
const FLY_H = 1.1; // 날아가는 포물선 높이
const CHIP_S = 0.55; // 흙 부스러기가 튀는 시간
// 바구니 안에 덩이가 놓이는 자리(바구니 기준)
const SLOTS = [[-0.2, 0.22, 0.05], [0.2, 0.22, -0.1], [0.02, 0.25, 0.25], [-0.06, 0.46, -0.03], [0.15, 0.5, 0.13]];

const wobble = (x, z) => Math.sin(x * 0.9 + z * 0.4) * Math.sin(z * 0.7 - x * 0.3 + 1.3);

// 하늘: 안쪽을 보는 큰 구. 지평선은 밝은 크림색, 위로 갈수록 하늘색.
function buildSky() {
  const geo = new THREE.SphereGeometry(38, 24, 16);
  const pos = geo.attributes.position;
  const color = new Float32Array(pos.count * 3);
  const low = new THREE.Color(0xf6e7c8);
  const high = new THREE.Color(0x8fc4de);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    c.lerpColors(low, high, clamp(pos.getY(i) / 38, 0, 1) ** 0.6);
    color.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, toneMapped: false, depthWrite: false }));
}

// 땅: 이쪽 강둑(풀밭, 캐는 자리는 평평한 맨땅) → 강바닥 → 건너편으로 갈수록 높아지는 언덕.
function buildGround() {
  const geo = new THREE.PlaneGeometry(52, 36, 78, 54).rotateX(-Math.PI / 2).translate(0, 0, -7);
  const pos = geo.attributes.position;
  const color = new Float32Array(pos.count * 3);
  const grass = new THREE.Color(0x93a356);
  const earth = new THREE.Color(0xb59768);
  const wet = new THREE.Color(0x8c6d4b);
  const bed = new THREE.Color(0x6a6753);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const near = RIVER_NEAR + 0.3 * Math.sin(x * 0.7) + 0.12 * Math.sin(x * 1.9 + 1);
    const far = RIVER_FAR + 0.35 * Math.sin(x * 0.5 + 2);
    const land = smoothstep(z, near - 1.1, near); // 1 = 이쪽 땅
    const farLand = 1 - smoothstep(z, far, far + 1.1); // 1 = 건너편 땅
    const river = (1 - land) * (1 - farLand);
    const work = 1 - smoothstep(Math.hypot(x, z - 0.3), 2.8, 5); // 1 = 점토를 캐는 자리
    const rise = farLand * Math.min(1.6, Math.max(0, far - z) * 0.13);
    pos.setY(i, 0.09 * wobble(x, z) * (1 - work) * (1 - river) - 0.6 * river + rise);
    c.lerpColors(grass, earth, clamp(0.5 + 0.5 * wobble(x * 1.7, z * 1.7) + 0.6 * work, 0, 1));
    c.lerp(wet, Math.max(Math.sin(Math.PI * land), Math.sin(Math.PI * farLand)) * 0.8); // 물가의 젖은 흙
    c.lerp(bed, river);
    color.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
  ground.receiveShadow = true;
  return ground;
}

// 캔 점토 덩이·흙 부스러기에 함께 쓰는 울퉁불퉁한 덩이 모양
function lumpGeometry(radius, detail) {
  const geo = smoothSphere(detail);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const r = radius * (1 + 0.2 * noise(pos.getX(i) * 1.5, pos.getY(i) * 1.5, pos.getZ(i) * 1.5, 2));
    pos.setXYZ(i, pos.getX(i) * r, pos.getY(i) * r * 0.85, pos.getZ(i) * r);
  }
  geo.computeVertexNormals();
  return geo;
}

// 돌괭이: 나무 자루 머리에 납작한 돌날을 자루와 엇갈리게 묶었다(ㄱ 자 모양).
// 원점이 손잡이 끝이라, 그 자리를 축으로 돌리면(rotation.z) 날이 호를 그리며 휘둘러진다.
function buildHoe() {
  const hoe = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.036, 1.5, 10), mat(0x6b4428, 0.85));
  handle.position.y = 0.75;
  // 돌날: 자루 쪽은 두껍고 좁게, 날 끝은 얇고 넓게
  const stone = new THREE.BoxGeometry(0.5, 0.09, 0.2, 4, 1, 1);
  const pos = stone.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const k = 0.5 - pos.getX(i) / 0.5; // 0 = 자루 쪽, 1 = 날 끝
    pos.setY(i, pos.getY(i) * (1 - 0.8 * k));
    pos.setZ(i, pos.getZ(i) * (0.8 + 0.6 * k));
  }
  stone.computeVertexNormals();
  const blade = new THREE.Mesh(stone, mat(0x8b867c, 0.75));
  blade.position.set(HOE_TIP.x / 2 + 0.03, (HOE_HEAD + HOE_TIP.y) / 2, 0);
  blade.rotation.z = Math.atan2(HOE_HEAD - HOE_TIP.y, -HOE_TIP.x); // 날 끝이 손잡이 쪽으로 조금 숙는다
  const cord = mat(0xcdb07a, 0.95);
  const lashings = [-0.05, 0.05].map((dy) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.024, 8, 16).rotateX(Math.PI / 2), cord);
    m.position.y = HOE_HEAD + dy;
    m.rotation.z = dy * 6; // 엇갈려 감은 끈
    return m;
  });
  for (const m of [blade, handle, ...lashings]) m.castShadow = true;
  hoe.add(blade, handle, ...lashings);
  return hoe;
}

// 바구니: 짚을 둥글게 감아 올린 모양(고리를 쌓아 만든다).
function buildBasket() {
  const basket = new THREE.Group();
  const straw = [mat(0xc09a5e, 0.95), mat(0xa9824c, 0.95)];
  for (let i = 0; i < 6; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46 + 0.04 * i, 0.05, 8, 40).rotateX(Math.PI / 2), straw[i % 2]);
    ring.position.y = 0.05 + 0.085 * i;
    ring.castShadow = true;
    basket.add(ring);
  }
  const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.05, 32), straw[1]);
  bottom.position.y = 0.025;
  basket.add(bottom);
  return basket;
}

export class Riverbank {
  constructor() {
    const g = (this.group = new THREE.Group());
    g.visible = false;
    g.add(buildSky(), buildGround());

    // 강: 잔물결이 이는 물 면과 흘러가는 반짝임
    this.river = new THREE.Mesh(
      new THREE.PlaneGeometry(52, 8.6, 52, 8).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x5aa0b8, roughness: 0.18, metalness: 0, transparent: true, opacity: 0.86 }),
    );
    this.river.position.set(0, WATER_Y, (RIVER_NEAR + RIVER_FAR) / 2);
    g.add(this.river);
    this.glints = [];
    const glintGeo = new THREE.PlaneGeometry(0.7, 0.045).rotateX(-Math.PI / 2);
    for (let i = 0; i < 12; i++) {
      const glint = new THREE.Mesh(glintGeo, new THREE.MeshBasicMaterial({ color: 0xf2fbff, transparent: true, depthWrite: false }));
      glint.position.set(-11 + ((i * 7.3) % 22), WATER_Y + 0.03, RIVER_NEAR - 0.9 - ((i * 2.9) % 5.4));
      this.glints.push(glint);
      g.add(glint);
    }

    // 건너편: 언덕과 나무
    for (const [x, z, r, color] of [[-13, -19, 8, 0x86995c], [3, -22, 10, 0x758d54], [16, -18, 7, 0x8fa062], [-27, -16, 7, 0x7f9358], [28, -15, 6, 0x86995c]]) {
      const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 10), mat(color, 1));
      hill.scale.y = 0.42;
      hill.position.set(x, 0.3, z);
      g.add(hill);
    }
    const trunkGeo = new THREE.CylinderGeometry(0.11, 0.16, 0.9, 7).translate(0, 0.45, 0);
    const leafGeo = new THREE.ConeGeometry(0.75, 1.5, 8).translate(0, 0.75, 0);
    const trunk = mat(0x5a3b22);
    const leaves = [mat(0x4f6f3c, 1), mat(0x5d7f45, 1)];
    for (const [x, z, k] of [[-13.5, -13, 1.1], [-10, -11, 1.3], [-7, -12.6, 1], [-3.5, -11.4, 1.2], [1, -13, 0.9], [5, -11, 1.25], [8.5, -12.6, 1.1], [12, -11.2, 1.3]]) {
      const tree = new THREE.Group();
      const low = new THREE.Mesh(leafGeo, leaves[0]);
      low.position.y = 0.7;
      const top = new THREE.Mesh(leafGeo, leaves[1]);
      top.position.y = 1.45;
      top.scale.setScalar(0.72);
      tree.add(new THREE.Mesh(trunkGeo, trunk), low, top);
      tree.position.set(x, 0.15, z);
      tree.scale.setScalar(k);
      g.add(tree);
    }

    // 이쪽 강둑: 돌과 갈대
    const rockGeo = new THREE.DodecahedronGeometry(0.3);
    const rock = [mat(0x7d766b, 0.95), mat(0x938b7e, 0.95)];
    [[-2.8, 0.06, -1.3, 1.5], [-3.5, 0.02, -0.8, 0.9], [3.1, 0.06, -1.5, 1.3], [2.3, -0.1, -2.7, 1.6], [-4.9, 0.02, 1.3, 1.1], [4.4, 0.02, 0.7, 0.8], [-1.3, -0.15, -3.3, 1.2]].forEach(([x, y, z, k], i) => {
      const m = new THREE.Mesh(rockGeo, rock[i % 2]);
      m.position.set(x, y, z);
      m.scale.set(k * 1.2, k * 0.75, k);
      m.rotation.set(i, i * 2.1, 0);
      m.castShadow = true;
      g.add(m);
    });
    this.reeds = [];
    const reedGeo = new THREE.ConeGeometry(0.03, 1, 5).translate(0, 0.5, 0);
    const reed = mat(0x8fa055, 0.95);
    for (const [x, z] of [[-5.4, -1.8], [-3.9, -2.2], [2.7, -2.1], [4.2, -1.9], [6.1, -2.3], [-7.4, -2.1]]) {
      const cluster = new THREE.Group();
      cluster.position.set(x, -0.03, z);
      for (let k = 0; k < 6; k++) {
        const m = new THREE.Mesh(reedGeo, reed);
        m.position.set(0.17 * Math.cos(k * 2.4), 0, 0.13 * Math.sin(k * 2.4));
        m.scale.y = 0.8 + 0.12 * ((k * 7) % 5);
        m.rotation.set(0.1 * Math.cos(k * 1.3), 0, 0.12 * Math.sin(k * 1.9));
        cluster.add(m);
      }
      this.reeds.push(cluster);
      g.add(cluster);
    }

    // 점토 둔덕: 강가에 드러난 붉은 점토. 캘 때마다 괭이가 닿은 자리의 흙이 사라진다.
    this.mound = new VoxelMound({ rx: 1.35, rz: 0.82, height: 0.68, seed: 3 });
    this.mound.group.position.copy(MOUND);
    g.add(this.mound.group);

    this.hoe = buildHoe();
    this.basket = buildBasket();
    this.basket.position.copy(BASKET);
    g.add(this.hoe, this.basket);

    const lumpGeo = lumpGeometry(0.2, 3);
    const lump = mat(0xa5623e, 0.75);
    this.lumps = SLOTS.map(() => {
      const m = new THREE.Mesh(lumpGeo, lump);
      m.castShadow = true;
      g.add(m);
      return m;
    });
    const chipGeo = lumpGeometry(0.045, 1);
    const chip = mat(0x8f5234, 0.9);
    this.chips = Array.from({ length: 8 }, () => {
      const m = new THREE.Mesh(chipGeo, chip);
      m.userData.v = new THREE.Vector3();
      g.add(m);
      return m;
    });
    this.reset();
  }

  // 장면을 처음 상태로: 둔덕의 캔 자리를 되살리고, 캔 덩이를 치우고, 괭이를 제자리에 둔다.
  reset() {
    this.dug = 0;
    this.swing = null; // 휘두르는 중이면 { t, point, from, hit, onLand }
    this.flights = []; // 날아가는 덩이 { mesh, t, from, to, onLand }
    this.chipT = CHIP_S;
    this.mound.reset();
    for (const m of [...this.lumps, ...this.chips]) m.visible = false;
    this.hoe.position.set(HOE_REST.x, HOE_REST.y, HOE_REST.z);
    this.hoe.rotation.z = HOE_REST.rz;
  }

  // 괭이가 내리치기 전까지는 다음 것을 받지 않는다.
  get busy() {
    return Boolean(this.swing && !this.swing.hit);
  }

  // point(둔덕 위의 월드 좌표)에 괭이를 휘둘러 덩이 하나를 캔다. 덩이가 바구니에 담기면 onLand 를 부른다.
  dig(point, onLand) {
    const { x, y, z } = this.hoe.position;
    this.swing = { t: 0, point: point.clone(), from: { x, y, z, rz: this.hoe.rotation.z }, hit: false, onLand };
  }

  update(now, dt) {
    const t = now / 1000;
    // 잔물결: 물 면의 정점을 위아래로 흔들고 법선을 다시 계산해 햇빛이 일렁이게 한다.
    const water = this.river.geometry.attributes.position;
    for (let i = 0; i < water.count; i++) {
      const x = water.getX(i);
      const z = water.getZ(i);
      water.setY(i, 0.022 * Math.sin(1.1 * x + 1.7 * t + 0.8 * z) + 0.013 * Math.sin(2.7 * x - 2.2 * t + 2 * z));
    }
    water.needsUpdate = true;
    this.river.geometry.computeVertexNormals();
    this.glints.forEach((m, i) => {
      m.position.x = ((m.position.x + 11 + dt * 0.55) % 22) - 11; // 강물을 따라 흘러간다
      m.material.opacity = 0.28 + 0.26 * Math.sin(t * 2.1 + i * 1.7);
    });
    this.reeds.forEach((r, i) => (r.rotation.z = 0.05 * Math.sin(t * 1.3 + i * 1.9)));
    this.updateSwing(dt);
    this.updateFlights(dt);
    this.mound.update(dt);
  }

  // 괭이 자세를 시간에 따라 잇는다: from → 치켜들기 → 내리치기 → 긁어 당기기 → 제자리.
  updateSwing(dt) {
    const w = this.swing;
    if (!w) return;
    w.t += dt;
    const p = w.point;
    // 날 끝이 p 에 닿도록 손잡이 끝(축)의 자리를 정한다. 치켜든 자세와 내리친 자세는 축이 같고 기울기만 달라,
    // 그 사이에 날이 호를 그리며 떨어진다. 내리친 뒤에는 축을 조금 당겨 흙을 긁어낸다.
    const c = Math.cos(HOE_DOWN);
    const n = Math.sin(HOE_DOWN);
    const grip = { x: p.x - (HOE_TIP.x * c - HOE_TIP.y * n), y: p.y + 0.03 - (HOE_TIP.x * n + HOE_TIP.y * c), z: p.z };
    const up = { ...grip, rz: HOE_UP };
    const down = { ...grip, rz: HOE_DOWN };
    const pull = { ...grip, x: grip.x + 0.16, rz: HOE_DOWN + 0.08 };
    let [a, b, k] = [w.from, up, w.t / SWING.raise];
    if (w.t >= SWING.hold) [a, b, k] = [pull, HOE_REST, (w.t - SWING.hold) / (SWING.end - SWING.hold)];
    else if (w.t >= SWING.hit) [a, b, k] = [down, pull, (w.t - SWING.hit) / (SWING.hold - SWING.hit)];
    else if (w.t >= SWING.raise) [a, b, k] = [up, down, ((w.t - SWING.raise) / (SWING.hit - SWING.raise)) ** 2]; // 점점 빠르게 내리친다
    k = clamp(k, 0, 1);
    this.hoe.position.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k);
    this.hoe.rotation.z = a.rz + (b.rz - a.rz) * k;
    if (!w.hit && w.t >= SWING.hit) {
      w.hit = true;
      this.mound.dig(p.x - MOUND.x, p.z - MOUND.z);
      const slot = SLOTS[this.dug];
      const mesh = this.lumps[this.dug++];
      mesh.visible = true;
      mesh.rotation.set(this.dug * 1.3, this.dug * 2.1, 0);
      this.flights.push({ mesh, t: 0, from: p.clone().setY(p.y + 0.1), to: new THREE.Vector3(...slot).add(BASKET), onLand: w.onLand });
      this.chips.forEach((m, i) => {
        const dir = i * 0.8 + this.dug;
        m.visible = true;
        m.position.copy(p);
        m.userData.v.set(Math.cos(dir) * 1.1, 2 + (i % 3) * 0.5, Math.sin(dir) * 1.1);
      });
      this.chipT = 0;
    }
    if (w.t >= SWING.end) this.swing = null;
  }

  updateFlights(dt) {
    for (const f of this.flights) {
      f.t = Math.min(f.t + dt / FLY_S, 1);
      f.mesh.position.lerpVectors(f.from, f.to, f.t);
      f.mesh.position.y += FLY_H * 4 * f.t * (1 - f.t);
      f.mesh.rotation.x += dt * 6;
      if (f.t === 1) f.onLand();
    }
    this.flights = this.flights.filter((f) => f.t < 1);
    if (this.chipT < CHIP_S) {
      this.chipT += dt;
      for (const m of this.chips) {
        m.userData.v.y -= 9 * dt;
        m.position.addScaledVector(m.userData.v, dt);
        m.visible = this.chipT < CHIP_S && m.position.y > 0;
      }
    }
  }
}
