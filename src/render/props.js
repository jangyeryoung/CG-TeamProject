import * as THREE from 'three';

// 공방 소품: 제작 중의 물레 받침, 결과창의 완성품 선반.

// 물레 받침: 회전판과 다리. 윗면이 y = 0(토기 바닥).
export function createWheel() {
  const wheel = new THREE.Mesh(
    new THREE.CylinderGeometry(1.75, 1.82, 0.14, 72),
    new THREE.MeshStandardMaterial({ color: 0x5e4130, roughness: 0.75 }),
  );
  wheel.position.y = -0.071;
  wheel.receiveShadow = true;
  const stand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.6, 1.6, 48),
    new THREE.MeshStandardMaterial({ color: 0x3f2b20, roughness: 0.85 }),
  );
  stand.position.y = -0.94;
  return [wheel, stand];
}

// 결과창의 완성품 선반: 기둥 둘에 걸친 나무 판 두 단. 만든 토기 하나만 윗판 가운데에 놓인다(윗판 윗면이 y = 0).
export function createShelf() {
  const group = new THREE.Group();
  group.visible = false;
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4428, roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x4a2d1a, roughness: 0.9 });
  for (const y of [-0.08, -1.5]) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.16, 1.7), wood);
    board.position.y = y;
    board.castShadow = true;
    board.receiveShadow = true;
    group.add(board);
  }
  for (const x of [-2.1, 2.1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.6, 0.22), dark);
    post.position.set(x, 0, -0.7);
    group.add(post);
  }
  const back = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.5, 0.08), dark);
  back.position.set(0, 0.25, -0.85);
  group.add(back);

  return group;
}
