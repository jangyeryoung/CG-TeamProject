import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';
import { gridIndex } from './geometry.js';

// 재료 준비 장면의 흙: 누르면 들어가는 흙덩이(ClayBlob), 굴리면 길어지는 흙띠(ClayCoil), 캐면 그 자리가 사라지는 점토 둔덕(VoxelMound).
// 모양 값이 바뀐 프레임에만 정점을 다시 계산한다. 셰이더에서 모양을 바꾸지 않는다(누른 곳 찾기는 이 메시 기준).

const DRY = new THREE.Color(0xc08c64); // 마른 흙
const MOIST = new THREE.Color(0xb8714a); // 알맞게 젖은 흙(빚는 토기와 같은 빛깔)
const WET = new THREE.Color(0x85462a); // 질척한 흙
const tint = new THREE.Color();

// 물기(0 마름 ~ 0.5 알맞음 ~ 1 질척함)에 따른 흙 빛깔. 결과는 tint 에 담는다.
function clayColor(moisture) {
  return moisture < 0.5 ? tint.lerpColors(DRY, MOIST, moisture * 2) : tint.lerpColors(MOIST, WET, moisture * 2 - 1);
}

// 부드러운 잡음(-1~1): 울퉁불퉁함과 얼룩에 쓴다.
export function noise(x, y, z, seed) {
  return (
    Math.sin(2.9 * x + 1.7 * y - 2.3 * z + seed) +
    Math.sin(-1.9 * x + 3.3 * y + 2.1 * z + seed * 2.4) +
    0.6 * Math.sin(4.7 * x - 2.2 * y + 3.9 * z + seed * 0.7) +
    0.4 * Math.sin(-5.9 * x - 4.1 * y + 3.1 * z + seed * 1.3)
  ) / 3;
}

// 이음매 없는 구(정점을 합친 정이십면체 분할). 방향마다 정점이 하나라 법선이 매끈하게 이어진다.
export function smoothSphere(detail) {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  geo.deleteAttribute('normal');
  geo.deleteAttribute('uv');
  return mergeVertices(geo);
}

function clayMaterial() {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
}

const BASE = 0.7; // 덩이 중심을 반지름의 이만큼 올려 아래쪽이 바닥에 눌린 모양이 되게 한다

// 바닥에 놓인 흙덩이. 윗면이 y > 0, 바닥이 y = 0 (mesh 기준 좌표).
// shape: radius 크기 / sx·sy·sz 가로·높이·깊이 비율 / lumpiness 울퉁불퉁함(0~1) / mottle 물기 얼룩(0~1) / moisture 물기(0~1)
export class ClayBlob {
  constructor({ detail = 10, seed = 1, ...shape } = {}) {
    const geo = smoothSphere(detail);
    const dirs = (this.dirs = geo.attributes.position.array.slice()); // 정점마다 단위 방향
    const n = (this.count = dirs.length / 3);
    geo.attributes.position.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.lump = new Float32Array(n);
    this.patch = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      this.lump[i] = noise(dirs[i * 3], dirs[i * 3 + 1], dirs[i * 3 + 2], seed);
      this.patch[i] = noise(dirs[i * 3] * 1.6, dirs[i * 3 + 1] * 1.6, dirs[i * 3 + 2] * 1.6, seed + 7);
    }
    this.mesh = new THREE.Mesh(geo, clayMaterial());
    this.mesh.castShadow = true;
    this.shape = { radius: 0.8, sx: 1, sy: 1, sz: 1, lumpiness: 0, mottle: 0, moisture: 0.5, ...shape };
    this.pressAt = null; // 지금 누르고 있는 곳 { x, z, r(퍼지는 범위), depth, dark(어둡게 하는 정도) }. 손을 떼면 null
    this.dirty = true;
    this.update();
  }

  set(patch) {
    Object.assign(this.shape, patch);
    this.dirty = true;
  }

  press(at) {
    this.pressAt = at;
    this.dirty = true;
  }

  // (x, z) 에서의 윗면 높이(울퉁불퉁함은 빼고 계산). 덩이 밖이면 0.
  topAt(x, z) {
    const { radius, sx, sy, sz } = this.shape;
    const q = 1 - (x / (radius * sx)) ** 2 - (z / (radius * sz)) ** 2;
    return q <= 0 ? 0 : radius * sy * (BASE + Math.sqrt(q));
  }

  update() {
    if (!this.dirty) return;
    this.dirty = false;
    const { radius, sx, sy, sz, lumpiness, mottle, moisture } = this.shape;
    const geo = this.mesh.geometry;
    const pos = geo.attributes.position.array;
    const col = geo.attributes.color.array;
    const lift = radius * sy * BASE;
    const top = lift + radius * sy;
    for (let i = 0, k = 0; i < this.count; i++, k += 3) {
      const r = radius * (1 + 0.17 * lumpiness * this.lump[i]);
      const x = this.dirs[k] * r * sx;
      const z = this.dirs[k + 2] * r * sz;
      let y = Math.max(this.dirs[k + 1] * r * sy + lift, 0); // 바닥 아래로는 내려가지 않는다(납작한 밑면)
      let dark = 0;
      const h = Math.min(y / top, 1); // 바닥에 가까울수록 덜 눌린다
      const d = this.pressAt;
      if (d) {
        const w = Math.exp(-((x - d.x) ** 2 + (z - d.z) ** 2) / (2 * d.r * d.r));
        y -= d.depth * w * h;
        dark = w * d.dark;
      }
      pos[k] = x;
      pos[k + 1] = Math.max(y, 0);
      pos[k + 2] = z;
      clayColor(THREE.MathUtils.clamp(moisture + 0.36 * mottle * this.patch[i] + 0.25 * dark, 0, 1));
      col[k] = tint.r;
      col[k + 1] = tint.g;
      col[k + 2] = tint.b;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    this.mesh.material.roughness = 0.95 - 0.5 * moisture; // 젖을수록 반들거린다
  }
}

const CAP = 8; // 둥근 끝 하나의 분할 수
const BODY = 48; // 가운데 원기둥 분할 수
const ROWS = CAP * 2 + BODY + 1; // 길이 방향 정점 줄 수
const AROUND = 24; // 둘레 분할 수

// 판 위에 x 축 방향으로 누운 흙띠. 바닥이 y = 0 (mesh 기준 좌표).
export class ClayCoil {
  constructor() {
    const count = ROWS * (AROUND + 1);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    // 굴릴 때 도는 것이 보이도록 정점마다 옅은 얼룩을 둔다(손자국은 update 에서 만든다).
    const color = new Float32Array(count * 3);
    for (let i = 0; i < ROWS; i++) {
      for (let j = 0; j <= AROUND; j++) {
        const a = ((j % AROUND) / AROUND) * Math.PI * 2;
        // 얼룩은 길이 방향으로 길게 이어지게 한다(짧고 굵을 때 줄이 몰려도 띠처럼 보이지 않는다).
        clayColor(0.5 + 0.1 * noise(i * 0.03, Math.cos(a) * 1.8, Math.sin(a) * 1.8, 11));
        color.set([tint.r, tint.g, tint.b], (i * (AROUND + 1) + j) * 3);
      }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
    geo.setIndex(gridIndex(ROWS, AROUND));
    this.mesh = new THREE.Mesh(geo, clayMaterial());
    this.mesh.material.roughness = 0.7;
    this.mesh.castShadow = true;
  }

  // length 길이, radius 굵기(반지름), roll 굴린 각도, bumpy 울퉁불퉁함(0~1)
  update(length, radius, roll, bumpy) {
    const geo = this.mesh.geometry;
    const pos = geo.attributes.position.array;
    let k = 0;
    for (let i = 0; i < ROWS; i++) {
      // 양 끝 CAP 줄은 반구, 가운데는 원기둥
      const fromEnd = Math.min(i, ROWS - 1 - i);
      const th = (Math.min(fromEnd / CAP, 1) * Math.PI) / 2;
      const inset = fromEnd <= CAP ? radius * (1 - Math.cos(th)) : radius + ((i - CAP) / BODY) * (length - 2 * radius);
      const s = i <= CAP || fromEnd > CAP ? -length / 2 + inset : length / 2 - inset;
      const taper = Math.sin(th);
      for (let j = 0; j <= AROUND; j++) {
        const around = ((j % AROUND) / AROUND) * Math.PI * 2;
        const a = roll - around; // 줄어드는 각도로 돌아야 면이 바깥을 향한다
        // 손자국: 정점 번호가 아니라 길이 위치(s)로 정해, 짧고 굵을 때 줄이 몰려도 경사가 가팔라지지 않게 한다.
        const rr = radius * taper * (1 + 0.1 * bumpy * noise(s * 1.6, Math.cos(around), Math.sin(around), 4));
        pos[k++] = s;
        pos[k++] = radius + rr * Math.cos(a);
        pos[k++] = rr * Math.sin(a);
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
    // 둘레 이음매(j = 0 과 j = AROUND 는 같은 자리)의 법선을 맞춰 줄이 보이지 않게 한다.
    const nor = geo.attributes.normal;
    for (let i = 0; i < ROWS; i++) {
      const a = i * (AROUND + 1);
      const b = a + AROUND;
      const x = nor.getX(a) + nor.getX(b);
      const y = nor.getY(a) + nor.getY(b);
      const z = nor.getZ(a) + nor.getZ(b);
      const len = Math.hypot(x, y, z) || 1;
      nor.setXYZ(a, x / len, y / len, z / len);
      nor.setXYZ(b, x / len, y / len, z / len);
    }
    geo.computeBoundingSphere();
  }
}

const GRID = 40; // 복셀 격자 한 변의 칸 수
const SPAN = { x: 1.6, y: 0.45, z: 1.0 }; // 격자가 덮는 범위의 절반(월드 단위)
const GROUND = 0.9; // 격자 높이 중 땅(y = 0)이 놓이는 자리: 격자 좌표 -GROUND
const CARVE_S = 0.22; // 캔 자리가 다 파일 때까지의 시간
const DIG_R = 0.24; // 한 번 캘 때 파이는 범위(가운데에서 퍼지는 정도)
const DIG_DEPTH = 0.36; // 한 번 캘 때 가운데가 파이는 깊이

// 복셀 격자에 흙의 밀도를 담고, 밀도가 0 인 면을 매끈한 표면으로 뽑아 그리는 점토 둔덕(마칭 큐브).
// 캐면 그 둘레 표면 쪽 복셀의 밀도를 깎아, 표면 부근의 흙이 얕게 사라진다. 바닥이 y = 0 (group 기준 좌표).
export class VoxelMound {
  // rx·rz: 가로·깊이 반지름, height: 가운데 높이
  constructor({ rx, rz, height, seed = 1 }) {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 });
    const mesh = (this.mesh = new MarchingCubes(GRID, material, false, true, 20000));
    mesh.isolation = 0;
    mesh.scale.set(SPAN.x, SPAN.y, SPAN.z);
    mesh.position.y = GROUND * SPAN.y;
    mesh.geometry.boundingSphere.radius = 1.8; // 격자 모서리까지 덮는다(누른 곳 찾기·화면 밖 판정)
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group = new THREE.Group();
    this.group.add(mesh);

    // 복셀마다: 처음 밀도(표면까지의 거리, 흙 속이 +)와 빛깔(속으로 갈수록 젖어 짙다)
    this.initial = new Float32Array(GRID ** 3);
    for (let k = 0, q = 0; k < GRID; k++) {
      for (let j = 0; j < GRID; j++) {
        for (let i = 0; i < GRID; i++, q++) {
          const [x, y, z] = this.cellPoint(i, j, k);
          const e = 1 - (x / rx) ** 2 - (z / rz) ** 2;
          // 가장자리는 낮고 가운데로 갈수록 높은 언덕, 잡음으로 울퉁불퉁하게
          const top = height * (e > 0 ? 0.15 + 0.85 * Math.sqrt(e) : 0.15 + 1.5 * e) * (1 + 0.2 * noise(x * 1.5, 0, z * 1.5, seed));
          this.initial[q] = top - y;
          const moisture = 0.42 + 0.34 * (1 - y / height) + 0.14 * noise(x * 2.3, y * 3.1, z * 2.3, seed + 5);
          clayColor(THREE.MathUtils.clamp(moisture, 0, 1));
          mesh.palette.set([tint.r, tint.g, tint.b], q * 3);
        }
      }
    }
    this.base = new Float32Array(GRID ** 3); // 다 파인 자리까지 반영한 밀도
    this.carving = []; // 파이는 중인 자리 { x, z, t(0~1) }
    this.height = height;
    this.reset();
  }

  // 격자 칸 (i, j, k) 의 자리(group 기준)
  cellPoint(i, j, k) {
    const half = GRID / 2;
    return [((i - half) / half) * SPAN.x, ((j - half) / half + GROUND) * SPAN.y, ((k - half) / half) * SPAN.z];
  }

  // 캔 자리를 모두 되살린다.
  reset() {
    this.base.set(this.initial);
    this.carving.length = 0;
    this.rebuild();
  }

  // (x, z) 둘레 표면의 흙을 얕게 캐낸다(조금씩 깊어지며 파인다).
  dig(x, z) {
    this.carving.push({ x, z, t: 0 });
  }

  update(dt) {
    if (!this.carving.length) return;
    for (const c of this.carving) c.t = Math.min(c.t + dt / CARVE_S, 1);
    this.rebuild();
    for (const c of this.carving) if (c.t === 1) this.carve(this.base, c, 1);
    this.carving = this.carving.filter((c) => c.t < 1);
  }

  // 밀도 field 에서 c 둘레의 표면을 깎는다: 가운데가 가장 깊고 가장자리로 갈수록 얕다. amount(0~1)는 파인 정도.
  // 그 자리에 쌓인 흙이 낮을수록 덜 깎아, 둔덕 가장자리가 땅 밑까지 파이지 않는다.
  carve(field, c, amount) {
    const half = GRID / 2;
    const range = (center, span) => [
      Math.max(0, Math.floor(((center - 3 * DIG_R) / span) * half + half)),
      Math.min(GRID - 1, Math.ceil(((center + 3 * DIG_R) / span) * half + half)),
    ];
    const [i0, i1] = range(c.x, SPAN.x);
    const [k0, k1] = range(c.z, SPAN.z);
    for (let k = k0; k <= k1; k++) {
      for (let i = i0; i <= i1; i++) {
        const [x, , z] = this.cellPoint(i, 0, k);
        const spread = Math.exp(-((x - c.x) ** 2 + (z - c.z) ** 2) / (2 * DIG_R * DIG_R));
        for (let j = 0; j < GRID; j++) {
          const q = (k * GRID + j) * GRID + i;
          const top = this.initial[q] + this.cellPoint(i, j, k)[1]; // 처음 표면 높이
          field[q] -= amount * DIG_DEPTH * spread * THREE.MathUtils.clamp(top / this.height, 0, 1);
        }
      }
    }
  }

  // 밀도에서 표면을 다시 뽑는다.
  rebuild() {
    const { mesh } = this;
    mesh.field.set(this.base);
    for (const c of this.carving) this.carve(mesh.field, c, 1 - (1 - c.t) ** 2);
    mesh.normal_cache.fill(0);
    mesh.update();
  }
}
