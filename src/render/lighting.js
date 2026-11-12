import * as THREE from 'three';
import { HEIGHT } from '../core/pottery.js';

// 장면 조명. 지금은 모든 단계가 같은 조명을 쓴다(굽기 단계의 모닥불 빛은 campfire.js).
// 단계별로 바꾸려면 돌려준 조명들을 Stage(this.lights)에서 바꾼다.
export function createLights(scene) {
  const hemi = new THREE.HemisphereLight(0xfff4e6, 0x6b4a35, 1.1);
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(3, 6, 4);
  key.target.position.set(0, HEIGHT / 2, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 20 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  const rim = new THREE.DirectionalLight(0xffe2c4, 0.8);
  rim.position.set(-4, 3, -3);
  scene.add(hemi, key, key.target, rim);
  return { hemi, key, rim };
}
