import * as THREE from 'three';
import { HEIGHT } from './pottery.js';

// 렌더러·카메라·조명·물레 받침. 카메라는 도자기 축을 도는 궤도 카메라이며
// 도구에 따라 거리만 바꿔 확대한다(도자기 자체의 크기는 바꾸지 않는다).

const FOV = 34;
const POT_FIT_H = 2.35; // 화면에 담을 도자기 높이(입술 포함 + 여유)
const POT_FIT_W = 2.9; // 화면에 담을 도자기 너비
const VIEWS = {
  shape: { zoom: 1, el: 0.24 },
  zoom: { zoom: 1, el: 0.24 }, // 확대·축소 도구: 모양 도구와 같은 시점에서 userZoom 으로 조절
  hole: { zoom: 0.68, el: 0.16 }, // 구멍 도구: 약 1.5배 확대
  pattern: { zoom: 1, el: 0.24 }, // 무늬 도구: 모양 도구와 같은 시점(자동 확대 없음)
  smooth: { zoom: 1, el: 0.24 }, // 다듬기 도구: 모양 도구와 같은 시점
};
export const ZOOM_MIN = 0.7;
export const ZOOM_MAX = 2.0;

// 두 손가락 간격 비율대로 배율을 바꾸고 범위로 자른다.
export function pinchZoom(startZoom, startGap, gap) {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, (startZoom * gap) / startGap));
}
const EL_MIN = -0.1;
const EL_MAX = 1.1;
const TWEEN_MS = 450;
const AUTO_ROTATE_SPEED = 0.4; // 결과창 자동 회전(rad/초)

function gradientTexture() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#f7f0e6');
  g.addColorStop(1, '#d9c5a9');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 선사시대 공방 배경 그림(AI 생성, public/images). 3D 토기가 돋보이게 살짝 흐리고 어둡게, 가장자리는 더 어둡게 해서 쓴다.
function loadBackground(onLoad) {
  const img = new Image();
  img.onload = () => {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.filter = 'blur(3px) brightness(0.8) saturate(0.85)';
    ctx.drawImage(img, -8, -8, w + 16, h + 16); // 흐림이 가장자리에서 비지 않게 조금 크게 그린다
    ctx.filter = 'none';
    const g = ctx.createRadialGradient(w / 2, h * 0.55, Math.min(w, h) * 0.35, w / 2, h * 0.55, Math.max(w, h) * 0.75);
    g.addColorStop(0, 'rgba(30, 14, 4, 0)');
    g.addColorStop(1, 'rgba(30, 14, 4, 0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    onLoad(tex, w / h);
  };
  img.src = `${import.meta.env.BASE_URL}images/workshop-bg.png`;
}

const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);

export class Stage {
  constructor(container) {
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.autoClear = false;
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = gradientTexture(); // 배경 그림을 불러오기 전 임시
    this.scene = scene;
    this.bgAspect = 0;
    loadBackground((tex, aspect) => {
      scene.background.dispose(); // 임시 그라데이션
      scene.background = tex;
      this.bgAspect = aspect;
      this.fitBackground();
    });
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 50);

    scene.add(new THREE.HemisphereLight(0xfff4e6, 0x6b4a35, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(3, 6, 4);
    key.target.position.set(0, HEIGHT / 2, 0);
    this.key = key;
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 20 });
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.03;
    scene.add(key, key.target);
    const rim = new THREE.DirectionalLight(0xffe2c4, 0.8);
    rim.position.set(-4, 3, -3);
    scene.add(rim);

    // 물레 받침
    const wheel = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.82, 0.14, 72),
      new THREE.MeshStandardMaterial({ color: 0x5e4130, roughness: 0.75 }),
    );
    wheel.position.y = -0.071;
    this.wheel = wheel;
    wheel.receiveShadow = true;
    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.6, 1.6, 48),
      new THREE.MeshStandardMaterial({ color: 0x3f2b20, roughness: 0.85 }),
    );
    stand.position.y = -0.94;
    this.stand = stand;
    scene.add(wheel, stand);

    this.ground = 0; // 굽다리 높이: 물레 받침을 이만큼 내린다
    this.mode = 'shape';
    this.userZoom = 1;
    this.fitDist = 6;
    this.view = { az: 0.5, el: VIEWS.shape.el, dist: 6, ty: HEIGHT / 2 };
    this.tween = null;
    this.autoRotate = false;
    this.lastNow = 0;
    this.size = { w: 1, h: 1 };
    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
  }

  // 굽다리가 있으면 받침을 내리고, 화면 맞춤 높이와 시점 중심에 굽다리를 포함한다. resize 를 다시 불러야 거리에 반영된다.
  setGround(offset) {
    this.ground = offset;
    this.wheel.position.y = -0.071 - offset;
    this.stand.position.y = -0.94 - offset;
    this.key.target.position.y = this.targetY();
    this.finishTween();
    this.view.ty = this.targetY();
    this.applyView();
  }

  targetY() {
    return HEIGHT / 2 - this.ground / 2;
  }

  // free: UI 를 뺀 빈 영역(CSS px). 도자기가 이 영역 가운데에 오도록 투영 중심을 옮긴다.
  resize(w, h, free) {
    this.size = { w, h };
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    const cx = free.x + free.w / 2;
    const cy = free.y + free.h / 2;
    this.camera.setViewOffset(w, h, w / 2 - cx, h / 2 - cy, w, h);
    this.camera.updateProjectionMatrix();
    const visible = Math.max(((POT_FIT_H + this.ground) * h) / (0.72 * free.h), (POT_FIT_W * h) / (0.9 * free.w));
    this.fitDist = visible / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    this.finishTween();
    this.view.dist = this.autoRotate ? this.fitDist : this.modeDist(this.mode);
    this.fitBackground();
  }

  // 배경 그림을 늘리지 않고 화면 비율에 맞춰 가운데를 잘라 채운다(cover).
  fitBackground() {
    if (!this.bgAspect) return;
    const tex = this.scene.background;
    const a = this.size.w / this.size.h;
    if (a > this.bgAspect) tex.repeat.set(1, this.bgAspect / a);
    else tex.repeat.set(a / this.bgAspect, 1);
    tex.offset.set((1 - tex.repeat.x) / 2, (1 - tex.repeat.y) / 2);
  }

  // 구멍 도구는 고정 배율, 나머지는 사용자가 정한 배율을 따른다.
  modeDist(mode) {
    return (this.fitDist * VIEWS[mode].zoom) / (mode === 'hole' ? 1 : this.userZoom);
  }

  setMode(mode) {
    this.mode = mode;
    this.animateTo({ dist: this.modeDist(mode), el: VIEWS[mode].el, ty: this.targetY() });
  }

  // 결과창: 켜면 기본 시점(배율 1)으로 옮긴 뒤 천천히 돈다. 끄면 그 자리에 멈춘다.
  setAutoRotate(on) {
    this.autoRotate = on;
    if (on) this.animateTo({ el: VIEWS.shape.el, dist: this.fitDist, ty: this.targetY() });
  }

  // 슬라이더·핀치가 바로 따라오도록 애니메이션 없이 적용한다.
  setZoom(z) {
    this.userZoom = THREE.MathUtils.clamp(z, ZOOM_MIN, ZOOM_MAX);
    if (this.mode === 'hole') return;
    const dist = this.modeDist(this.mode);
    this.view.dist = dist;
    if (this.tween) this.tween.from.dist = this.tween.to.dist = dist;
  }

  rotateStep(sign) {
    this.finishTween();
    this.animateTo({ az: this.view.az + (sign * Math.PI) / 4 });
  }

  rotateBy(dx, dy) {
    this.view.az -= dx * 0.008;
    this.view.el = THREE.MathUtils.clamp(this.view.el + dy * 0.006, EL_MIN, EL_MAX);
  }

  animateTo(to) {
    this.tween = { from: { ...this.view }, to: { ...this.view, ...to }, start: performance.now() };
  }

  // 편집을 시작할 때 카메라가 움직이는 중이면 끝 위치로 맞춰 계산 기준을 고정한다.
  finishTween() {
    if (!this.tween) return;
    Object.assign(this.view, this.tween.to);
    this.tween = null;
    this.applyView();
  }

  update(now) {
    const dt = Math.min(now - this.lastNow, 100); // 탭이 멈췄다 돌아와도 한 번에 크게 돌지 않게
    this.lastNow = now;
    if (this.tween) {
      const k = Math.min(1, (now - this.tween.start) / TWEEN_MS);
      const e = ease(k);
      for (const key of Object.keys(this.view)) {
        this.view[key] = this.tween.from[key] + (this.tween.to[key] - this.tween.from[key]) * e;
      }
      if (k === 1) this.tween = null;
    } else if (this.autoRotate) {
      this.view.az += (AUTO_ROTATE_SPEED * dt) / 1000;
    }
    this.applyView();
  }

  applyView() {
    const { az, el, dist, ty } = this.view;
    this.camera.position.set(dist * Math.cos(el) * Math.sin(az), ty + dist * Math.sin(el), dist * Math.cos(el) * Math.cos(az));
    this.camera.lookAt(0, ty, 0);
    this.camera.updateMatrixWorld();
  }

  ray(x, y) {
    this.ndc.set((x / this.size.w) * 2 - 1, -(y / this.size.h) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    return this.raycaster.ray;
  }

  // 축 거리에서 화면 1px 에 해당하는 월드 길이
  worldPerPixel() {
    return (2 * this.view.dist * Math.tan(THREE.MathUtils.degToRad(FOV / 2))) / this.size.h;
  }

  pick(x, y, object) {
    this.ray(x, y);
    return this.raycaster.intersectObject(object, false)[0] ?? null;
  }

  // 변형 드래그용: 도자기 축을 포함하고 카메라를 정면으로 보는 평면과, 그 평면의 가로 방향.
  dragFrame() {
    const normal = new THREE.Vector3(Math.sin(this.view.az), 0, Math.cos(this.view.az));
    const right = new THREE.Vector3(Math.cos(this.view.az), 0, -Math.sin(this.view.az));
    return { plane: new THREE.Plane(normal, 0), right };
  }

  render(overlay, overlayCamera) {
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.renderer.clearDepth();
    this.renderer.render(overlay, overlayCamera);
  }
}
