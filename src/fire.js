import * as THREE from 'three';

// 굽기 단계: 모닥불 위에 토기를 올려 굽는다.
// 모닥불을 누르고 있으면 불이 세지고, 떼고 있으면 조금씩 약해진다.
// 불 세기가 알맞은 구간에 있었던 시간을 모두 합쳐 FIRE_GOAL_S 초가 되면 다 구워진다.

export const HEAT_START = 0.2; // 굽기 단계를 시작할 때 불 세기(0~1)
export const HEAT_UP = 0.45; // 누르는 동안 1초에 오르는 불 세기
export const HEAT_DOWN = 0.12; // 떼고 있는 동안 1초에 줄어드는 불 세기
export const HEAT_ZONE = { from: 0.55, to: 0.8 }; // 알맞은 불 세기
export const FIRE_GOAL_S = 10;

// fire = { heat, baked(알맞은 구간에 있었던 초) }, held: 모닥불을 누르고 있는지, dt: 초
export function stepFire(fire, held, dt) {
  const heat = THREE.MathUtils.clamp(fire.heat + (held ? HEAT_UP : -HEAT_DOWN) * dt, 0, 1);
  const ok = heatLevel(heat) === 'ok';
  return { heat, baked: Math.min(FIRE_GOAL_S, fire.baked + (ok ? dt : 0)) };
}

export function heatLevel(heat) {
  if (heat < HEAT_ZONE.from) return 'low';
  if (heat > HEAT_ZONE.to) return 'high';
  return 'ok';
}

const FIRE_Y = -0.42; // 장작 높이(토기 바닥은 y = 0)
const CLAY = new THREE.Color(0xb8714a);
const BAKED = new THREE.Color(0x94502f); // 다 구운 토기 빛깔
const GLOW = new THREE.Color(0xff6a1a);

function flameMaterial(color) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
}

// 토기 아래의 모닥불: 돌 둘레, 엇갈린 장작, 흔들리는 불꽃, 주황 불빛. 누름 판정은 넉넉한 보이지 않는 원기둥으로 한다.
export class Campfire {
  constructor() {
    this.group = new THREE.Group();
    this.group.visible = false;

    const stone = new THREE.MeshStandardMaterial({ color: 0x6f665c, roughness: 0.95 });
    const stoneGeo = new THREE.DodecahedronGeometry(0.17);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const m = new THREE.Mesh(stoneGeo, stone);
      m.position.set(Math.cos(a) * 1.25, FIRE_Y - 0.05, Math.sin(a) * 1.25);
      m.rotation.set(a, a * 2, 0);
      m.scale.set(1.2, 0.8, 1);
      this.group.add(m);
    }
    const wood = new THREE.MeshStandardMaterial({ color: 0x4a2d1a, roughness: 0.9 });
    const logGeo = new THREE.CylinderGeometry(0.09, 0.1, 1.9, 10);
    for (let i = 0; i < 4; i++) {
      const log = new THREE.Mesh(logGeo, wood);
      log.rotation.set(Math.PI / 2, 0, (i / 4) * Math.PI);
      log.position.y = FIRE_Y + 0.05 + (i % 2) * 0.1;
      this.group.add(log);
    }

    // 불꽃: 바깥 주황, 안쪽 노랑. 밑면이 장작 높이에 오도록 원뿔을 위로 옮겨 둔다.
    const coneGeo = new THREE.ConeGeometry(0.2, 1, 12, 1, true).translate(0, 0.5, 0);
    const outer = flameMaterial(0xff5a14);
    const inner = flameMaterial(0xffc23a);
    this.flames = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const r = i % 2 ? 0.75 : 0.4;
      const m = new THREE.Mesh(coneGeo, i % 2 ? outer : inner);
      m.position.set(Math.cos(a) * r, FIRE_Y + 0.08, Math.sin(a) * r);
      m.userData.phase = i * 1.7;
      this.flames.push(m);
      this.group.add(m);
    }

    this.light = new THREE.PointLight(0xff7a2a, 0, 6, 1.5);
    this.light.position.y = FIRE_Y + 0.3;
    this.group.add(this.light);

    this.hitArea = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.9, 16), new THREE.MeshBasicMaterial({ visible: false }));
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
    potMaterial.color.lerpColors(CLAY, BAKED, fire.baked / FIRE_GOAL_S);
    potMaterial.emissive.copy(GLOW).multiplyScalar(fire.heat * 0.12);
  }

  // 레벨을 새로 시작할 때: 모닥불을 숨기고 토기 빛깔을 처음대로 돌린다.
  reset(potMaterial) {
    this.group.visible = false;
    potMaterial.color.copy(CLAY);
    potMaterial.emissive.setRGB(0, 0, 0);
  }
}
