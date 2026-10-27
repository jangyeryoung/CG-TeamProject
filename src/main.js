
import * as THREE from 'three';
import './style.css';

// 1. 3D 장면 생성
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf5f0e8);

// 2. 카메라 설정
const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);

camera.position.set(0, 1.5, 5.5);
camera.lookAt(0, 1, 0);

// 3. 렌더러 생성
const renderer = new THREE.WebGLRenderer({
  antialias: true
});

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

document.querySelector('#app').appendChild(renderer.domElement);

// 4. 토기의 단면 좌표 설정
const points = [
  new THREE.Vector2(0.4, 0.0),
  new THREE.Vector2(0.65, 0.1),
  new THREE.Vector2(1.0, 0.55),
  new THREE.Vector2(1.15, 1.0),
  new THREE.Vector2(1.1, 1.3),
  new THREE.Vector2(0.85, 1.65),
  new THREE.Vector2(0.68, 1.86),
  new THREE.Vector2(0.68, 2.0)
];

// 5. 3D 토기 생성
const geometry = new THREE.LatheGeometry(points, 64);

const material = new THREE.MeshStandardMaterial({
  color: 0xa66b45,
  roughness: 0.8,
  side: THREE.DoubleSide
});

const pottery = new THREE.Mesh(geometry, material);
scene.add(pottery);

// 회전 확인용 작은 점 추가
const marker = new THREE.Mesh(
  new THREE.SphereGeometry(0.08, 16, 16),
  new THREE.MeshStandardMaterial({ color: 0x5c3929 })
);

marker.position.set(0, 1.1, 1.16);
pottery.add(marker);

// 6. 조명 설정
const ambientLight = new THREE.AmbientLight(0xffffff, 1.0);
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(
  0xffffff,
  2.0
);

directionalLight.position.set(3, 5, 4);
scene.add(directionalLight);

// 7. 브라우저 화면 크기 변경 대응
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// 8. 토기 회전 애니메이션
function animate() {
  pottery.rotation.y += 0.005;
  renderer.render(scene, camera);
}

renderer.setAnimationLoop(animate);
