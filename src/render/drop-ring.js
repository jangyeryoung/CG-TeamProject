import * as THREE from 'three';
import { WALL } from '../core/pottery.js';

// 쌓기: 위에서 떨어지는 새 흙 고리. 떨어지는 동안만 보이고, 닿으면 토기에 합쳐진다(game/tools/stack.js).
// 토기 메시(pottery.group)에 붙여 같은 좌표를 쓴다.
export class DropRing {
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: 0xb8714a, roughness: 0.88, metalness: 0 }));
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
    this.mesh.geometry.dispose();
    this.mesh.geometry = new THREE.LatheGeometry(pts, 96);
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
