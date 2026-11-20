import * as THREE from 'three';
import { HEIGHT } from '../core/pottery.js';
import { createLights, updateLights } from './lighting.js';
import { createWheel, createShelf } from './props.js';

// 렌더러·카메라·배경. 조명은 lighting.js, 물레·선반은 props.js. 카메라는 도자기 축을 도는 궤도 카메라이며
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
  join: { zoom: 1, el: 0.24 }, // 붙이기(레벨 3): 모양 도구와 같은 시점
  fire: { zoom: 1.3, el: 0.2, az: 0.5, dy: -0.35 }, // 굽기: 조금 물러나 아래로 내려 토기 밑의 모닥불까지 보이게. 정해진 방향에서 본다(돌려 볼 수 없다).
  // 재료 준비: 정해진 방향(az)에서 본다(돌려 볼 수 없다).
  // 4:3 화면에서도 바구니와 작업판 끝이 잘리지 않을 만큼 물러난다.
  riverbank: { zoom: 1, el: 0.4, az: 0, dy: -0.45 }, // 강가: 강둑의 점토와 뒤의 강이 함께 보이게
  workbench: { zoom: 1, el: 0.72, az: 0, dy: -0.75 }, // 작업판: 위에서 비스듬히 내려다본다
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
const SHELF_ZOOM = 1.05; // 결과창 선반 장면에서 물러나는 비율(작을수록 토기가 크게)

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

    this.lights = createLights(scene);
    this.wheel = createWheel(); // 물레 받침
    scene.add(...this.wheel);
    this.shelf = createShelf(); // 결과창: 완성품 선반(물레 대신)
    scene.add(this.shelf);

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

  targetY() {
    return HEIGHT / 2;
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
    const visible = Math.max((POT_FIT_H * h) / (0.72 * free.h), (POT_FIT_W * h) / (0.9 * free.w));
    this.fitDist = visible / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    this.finishTween();
    this.view.dist = this.autoRotate ? this.showDist() : this.modeDist(this.mode);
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
    // 정해진 방향이 있으면 지금 방향에서 가장 가까운 쪽으로 돈다(여러 바퀴 돌려 둔 뒤에도 한 바퀴 안에서 멈추게).
    const fixed = VIEWS[mode].az;
    const az = fixed === undefined ? this.view.az : this.view.az + THREE.MathUtils.euclideanModulo(fixed - this.view.az + Math.PI, 2 * Math.PI) - Math.PI;
    this.animateTo({ dist: this.modeDist(mode), el: VIEWS[mode].el, az, ty: this.targetY() + (VIEWS[mode].dy ?? 0) });
  }

  // 굽기 단계에서는 물레 받침을 치우고 그 자리에 모닥불을 둔다.
  showWheel(on) {
    for (const m of this.wheel) m.visible = on;
  }

  // 결과창: 물레를 치우고 완성품 선반 위에 토기를 올린다. 레벨을 새로 시작하면 끈다.
  showShelf(on) {
    this.shelf.visible = on;
    this.showWheel(!on);
  }

  // 결과창: 켜면 기본 시점(배율 1)으로 옮긴 뒤 천천히 돈다. 끄면 그 자리에 멈춘다.
  setAutoRotate(on) {
    this.autoRotate = on;
    if (on) this.animateTo({ el: VIEWS.shape.el + (this.shelf.visible ? 0.08 : 0), dist: this.showDist(), ty: this.targetY() });
  }

  // 자동 회전 시점의 거리: 선반 장면이면 조금 물러나 선반까지 한 장면으로 담는다.
  showDist() {
    return this.fitDist * (this.shelf.visible ? SHELF_ZOOM : 1);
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
    // 선반은 늘 카메라 쪽을 보게 돌려, 선반은 그대로 있고 토기만 도는 것처럼 보이게 한다.
    this.shelf.rotation.y = this.view.az;
    updateLights(this.lights, now); // 단계가 바뀌면 조명도 카메라와 함께 부드럽게 넘어간다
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

  // 월드 좌표가 화면에 놓이는 자리(CSS px)
  toScreen(point) {
    const p = point.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * this.size.w, y: ((1 - p.y) / 2) * this.size.h };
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
