import * as THREE from 'three';
import { WATER_ZONE, WATER_START } from '../core/prep.js';
import { ClayBlob, ClayCoil } from './prep-clay.js';

// 재료 준비 2~5 — 공방 바닥의 나무 작업판과 그 위의 것들: 흙덩이, 섞여 있는 불순물, 물바가지와 물줄기, 흙띠.
// 무엇을 누르면 어떻게 되는지는 game/stages/prep.js 가 정하고, 여기서는 물체를 만들고 움직이는 방법만 둔다.
// 작업판 윗면이 y = 0, 카메라는 +z 쪽에서 내려다본다.

const mat = (color, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 흙바닥: 얼룩진 흙빛. 가장자리는 투명해져 뒤의 공방 배경으로 스며든다.
function buildFloor() {
  const map = canvasTexture(512, 512, (ctx) => {
    ctx.fillStyle = '#7a5a40';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(58, 38, 24, 0.07)' : 'rgba(190, 150, 110, 0.06)';
      ctx.beginPath();
      ctx.arc(Math.random() * 512, Math.random() * 512, 4 + Math.random() * 22, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const fade = canvasTexture(256, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 60, 128, 128, 128);
    g.addColorStop(0, '#fff');
    g.addColorStop(1, '#000');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  });
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(11, 48).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map, alphaMap: fade, transparent: true, roughness: 1, metalness: 0 }),
  );
  floor.position.y = -0.18;
  floor.receiveShadow = true;
  return floor;
}

// 작업판: 나뭇결이 있는 널빤지 세 장
function buildBoard() {
  const grain = canvasTexture(512, 128, (ctx) => {
    ctx.fillStyle = '#8a5f3c';
    ctx.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 46; i++) {
      const y = Math.random() * 128;
      ctx.strokeStyle = i % 3 ? 'rgba(70, 42, 22, 0.22)' : 'rgba(205, 160, 110, 0.18)';
      ctx.lineWidth = 0.6 + Math.random() * 1.6;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(170, y + 6 * Math.random() - 3, 340, y + 6 * Math.random() - 3, 512, y);
      ctx.stroke();
    }
  });
  const board = new THREE.Group();
  [0xffffff, 0xe9d8c4, 0xf6e9d8].forEach((shade, i) => {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.18, 1.02), new THREE.MeshStandardMaterial({ map: grain, color: shade, roughness: 0.85, metalness: 0 }));
    plank.position.set(i === 1 ? 0.06 : 0, -0.09, (i - 1) * 1.04);
    plank.castShadow = true;
    plank.receiveShadow = true;
    board.add(plank);
  });
  return board;
}

// 불순물: 종류(kind)와 흙 위의 자리(x, z). 골라내면 작업판 오른쪽 끝에 모아 둔다.
// 카메라에서 잘 보이도록 흙덩이의 꼭대기와 앞쪽 비탈에 둔다.
const ITEMS = [
  ['stone', -0.62, 0.2], ['twig', 0.08, -0.05], ['stone', 0.68, 0.25],
  ['root', -0.15, 0.52], ['twig', 0.42, 0.5], ['stone', -0.42, -0.22],
];

function buildItem(kind, i) {
  const group = new THREE.Group();
  const add = (geo, material) => {
    const m = new THREE.Mesh(geo, material);
    m.castShadow = true;
    group.add(m);
    return m;
  };
  if (kind === 'stone') {
    add(new THREE.DodecahedronGeometry(0.13), mat(i % 2 ? 0x8a8479 : 0x9d958a)).scale.set(1.2, 0.8, 1);
  } else if (kind === 'twig') {
    const wood = mat(0x64422a);
    add(new THREE.CylinderGeometry(0.034, 0.044, 0.62, 7).rotateZ(Math.PI / 2), wood);
    const branch = add(new THREE.CylinderGeometry(0.022, 0.028, 0.24, 6).rotateZ(Math.PI / 2), wood);
    branch.position.set(0.12, 0.01, 0.08);
    branch.rotation.y = -0.8;
  } else {
    const root = mat(0xdcc9a2, 0.8);
    const curve = (pts) => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    add(new THREE.TubeGeometry(curve([[-0.3, 0, 0], [-0.12, 0.05, 0.07], [0.05, 0, -0.05], [0.2, 0.04, 0.06], [0.32, 0, 0]]), 24, 0.022, 6), root);
    add(new THREE.TubeGeometry(curve([[0.05, 0, -0.05], [0.07, 0.02, -0.13], [0.13, 0, -0.2]]), 8, 0.013, 5), root);
  }
  group.rotation.y = kind === 'stone' ? i * 1.9 : (i - 2) * 0.35; // 나뭇가지·뿌리는 잘 보이게 가로로 눕힌다
  return group;
}

const GOURD = new THREE.Vector3(0.95, 1.45, -0.1); // 물바가지가 떠 있는 자리
const GOURD_R = 0.42;
const POUR_TILT = 0.95; // 물을 부을 때 기울이는 각도

// 장면마다 흙덩이의 자리와 모양
const CLAY = {
  sift: { radius: 0.82, sx: 1.25, sy: 0.55, sz: 1.05, lumpiness: 1, mottle: 0.5, moisture: WATER_START * 0.82 },
  knead: { radius: 0.82, sx: 1.25, sy: 0.55, sz: 1.05, lumpiness: 1, mottle: 1, moisture: 0.5 },
  rest: { radius: 0.5, sx: 1.05, sy: 0.8, sz: 1, lumpiness: 0, mottle: 0, moisture: 0.5 }, // 흙띠를 떼고 남은 반죽
};

export class Workbench {
  constructor() {
    const g = (this.group = new THREE.Group());
    g.visible = false;
    g.add(buildFloor(), buildBoard());

    this.clay = new ClayBlob({ seed: 5, ...CLAY.sift });
    this.clay.mesh.receiveShadow = true;
    g.add(this.clay.mesh);

    this.items = ITEMS.map(([kind, x, z], i) => {
      const group = buildItem(kind, i);
      g.add(group);
      // 돌은 흙에 반쯤 묻혀 있고, 나뭇가지·뿌리는 위에 얹혀 있다.
      const home = new THREE.Vector3(x, this.clay.topAt(x, z) + (kind === 'stone' ? -0.02 : 0.03), z);
      const slot = new THREE.Vector3(1.78 + (i % 2) * 0.38, 0.08, -0.72 + Math.floor(i / 2) * 0.72);
      return { kind, group, home, slot, target: home.clone(), removed: false };
    });

    // 물바가지: 반으로 가른 박. 기울이면 물줄기가 흙 위로 떨어진다.
    this.gourd = new THREE.Group();
    this.gourd.position.copy(GOURD);
    const bowl = new THREE.Mesh(
      new THREE.SphereGeometry(GOURD_R, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xcaa66a, roughness: 0.7, metalness: 0, side: THREE.DoubleSide }),
    );
    bowl.castShadow = true;
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x6fb7d6, roughness: 0.15, metalness: 0, transparent: true, opacity: 0.85 });
    const surface = new THREE.Mesh(new THREE.CircleGeometry(GOURD_R * 0.97, 28).rotateX(-Math.PI / 2), waterMat);
    surface.position.y = -0.05;
    this.gourd.add(bowl, surface);
    this.stream = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 1, 8, 1, true).translate(0, -0.5, 0), waterMat);
    this.ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.08, 0.11, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xdff3fb, transparent: true, depthWrite: false }),
    );
    // 물이 넘치면 흙 둘레 작업판에 고이는 물
    this.puddle = new THREE.Mesh(
      new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x86c5e0, roughness: 0.1, metalness: 0, transparent: true, opacity: 0.5, depthWrite: false }),
    );
    this.puddle.position.y = 0.006;
    g.add(this.gourd, this.stream, this.ripple, this.puddle);

    this.coil = new ClayCoil();
    g.add(this.coil.mesh);

    this.pouring = false;
    this.yaw = 0; // 반죽을 접어 돌린 각도(목표)
    this.pulse = 0; // 접을 때 눌렸다 돌아오는 정도(1 → 0)
    this.progress = null; // 반죽 진행(0~1). 반죽 장면이 아니면 null
  }

  // 장면에 쓰는 것만 보이고, 흙덩이를 그 장면의 처음 모양으로 둔다. key 가 null 이면 모두 숨긴다.
  show(key) {
    this.group.visible = Boolean(key);
    for (const item of this.items) {
      item.group.visible = key === 'sift';
      item.removed = false;
      item.target.copy(item.home);
      item.group.position.copy(item.home);
    }
    this.gourd.visible = key === 'water';
    this.gourd.rotation.z = 0;
    this.stream.visible = this.ripple.visible = this.puddle.visible = false;
    this.coil.mesh.visible = key === 'coil';
    this.pouring = false;
    this.yaw = this.pulse = 0;
    this.progress = key === 'knead' ? 0 : null; // 반죽 장면에서만 진행에 따라 모양을 바꾼다
    this.clay.press(null);
    this.clay.set(CLAY[{ sift: 'sift', water: 'sift', knead: 'knead', coil: 'rest' }[key] ?? 'sift']);
    this.clay.mesh.rotation.y = 0;
    this.clay.mesh.position.set(key === 'coil' ? -1.6 : 0, 0, key === 'coil' ? -0.9 : 0);
    this.clay.update();
  }

  // 물 넣기: 물기(0~1)에 따라 흙 빛깔이 짙어지고, 알맞은 정도를 넘으면 흙이 퍼지며 둘레에 물이 고인다.
  setWater(level, pouring) {
    const over = Math.max(0, (level - WATER_ZONE.to) / (1 - WATER_ZONE.to));
    const { radius, sx, sz } = this.clay.shape;
    this.clay.set({ moisture: level * 0.82, sx: CLAY.sift.sx + 0.08 * over, sy: CLAY.sift.sy - 0.1 * over, sz: CLAY.sift.sz + 0.08 * over });
    this.pouring = pouring;
    this.puddle.visible = over > 0;
    this.puddle.scale.set(radius * sx * (1.05 + 0.45 * over), 1, radius * sz * (1.05 + 0.45 * over));
  }

  // 반죽: 진행(0~1)만큼 울퉁불퉁함과 물기 얼룩이 사라지고 둥글게 뭉친다. folds 는 접어 돌린 횟수.
  setKnead(progress, folds) {
    const yaw = (folds * Math.PI) / 2;
    if (yaw !== this.yaw) this.pulse = 1;
    this.yaw = yaw;
    this.progress = progress;
  }

  // 반죽을 누르는 곳(월드 좌표). 손을 떼면 null.
  pressClay(x, z) {
    if (x == null) {
      this.clay.press(null);
      return;
    }
    // 흙덩이가 돌아가 있으므로 덩이 기준 좌표로 바꾼다.
    const c = Math.cos(this.clay.mesh.rotation.y);
    const s = Math.sin(this.clay.mesh.rotation.y);
    this.clay.press({ x: x * c - z * s, z: x * s + z * c, r: 0.26, depth: 0.32, dark: 0.3 });
  }

  // 흙띠: 길이·굵기·굴린 각도와 판 위의 앞뒤 위치(z)
  setCoil(length, radius, roll, z, bumpy) {
    this.coil.update(length, radius, roll, bumpy);
    this.coil.mesh.position.set(0.25, 0, z);
  }

  update(now, dt) {
    const t = now / 1000;
    const ease = 1 - Math.exp(-dt * 16);
    for (const item of this.items) item.group.position.lerp(item.target, ease);

    if (this.gourd.visible) {
      this.gourd.rotation.z += ((this.pouring ? POUR_TILT : 0) - this.gourd.rotation.z) * (1 - Math.exp(-dt * 10));
      const tilt = this.gourd.rotation.z;
      const flowing = tilt > POUR_TILT * 0.6;
      // 기울어진 바가지의 낮은 쪽 끝에서 물줄기가 떨어진다.
      const x = GOURD.x - GOURD_R * Math.cos(tilt);
      const y = GOURD.y - GOURD_R * Math.sin(tilt);
      const land = this.clay.topAt(x, GOURD.z);
      this.stream.visible = this.ripple.visible = flowing;
      this.stream.position.set(x, y, GOURD.z);
      this.stream.scale.set(1 + 0.15 * Math.sin(t * 31), y - land, 1 + 0.15 * Math.cos(t * 27));
      const k = (t * 2.2) % 1;
      this.ripple.position.set(x, land + 0.012, GOURD.z);
      this.ripple.scale.setScalar(1 + 1.6 * k);
      this.ripple.material.opacity = 0.7 * (1 - k);
    }

    if (this.progress != null) {
      // 접을 때마다 4분의 1바퀴 돌리며 한 번 꾹 눌렸다 돌아온다.
      const p = this.progress;
      this.pulse = Math.max(0, this.pulse - dt * 3);
      this.clay.mesh.rotation.y += (this.yaw - this.clay.mesh.rotation.y) * ease;
      const squash = 0.16 * Math.sin(this.pulse * Math.PI) + (this.clay.pressAt ? 0.06 : 0);
      this.clay.set({
        lumpiness: 1 - p,
        mottle: 1 - p,
        sx: (CLAY.knead.sx - 0.17 * p) * (1 + squash * 0.5),
        sy: (CLAY.knead.sy + 0.17 * p) * (1 - squash),
        sz: (CLAY.knead.sz - 0.02 * p) * (1 + squash * 0.5),
      });
    }
    this.clay.update();
  }
}
