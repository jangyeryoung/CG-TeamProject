import * as THREE from 'three';
import { setFont, wrapText, drawLines } from './text.js';

// 화면 UI 공통 바탕(canvas-ui.js 와 화면별 모듈이 함께 쓴다): 색, 점토판 패널, 버튼 아이콘, 조건 줄 그림

// 선사시대 공방 분위기: 빚은 점토판 같은 크림색 패널, 짙은 흙빛 글자, 테라코타 강조
export const COLOR = {
  line: '#8a5a36', // 테두리
  ink: '#442b17',
  sub: '#6e4e35',
  accent: '#b4562c',
  accentDark: '#7f3518',
  onAccent: '#f8e6bf',
  button: '#fff7ea',
  buttonEdge: '#c9a477',
  pressed: '#f1dcbf',
  ok: '#4d5730',
  bad: '#853b21',
  example: '#774322',
  clay: '#c07a50',
};
export const LEDGE = 5; // 점토판·버튼 아래 턱 두께(기준 배율 px)

const PLANE = new THREE.PlaneGeometry(1, 1);
export const measureCtx = document.createElement('canvas').getContext('2d');

export function inside(r, x, y) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export class Panel {
  constructor(scene, order, draw) {
    this.draw = draw;
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.texture = null;
    this.material = new THREE.MeshBasicMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      premultipliedAlpha: true,
    });
    this.mesh = new THREE.Mesh(PLANE, this.material);
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.rect = null;
    this.dirty = false;
  }

  place(rect, dpr) {
    this.rect = rect;
    this.mesh.visible = Boolean(rect);
    if (!rect) return;
    const w = Math.max(1, Math.round(rect.w * dpr));
    const h = Math.max(1, Math.round(rect.h * dpr));
    if (!this.texture || this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.texture?.dispose();
      this.texture = new THREE.CanvasTexture(this.canvas);
      this.texture.colorSpace = THREE.SRGBColorSpace;
      this.texture.premultiplyAlpha = true;
      this.texture.generateMipmaps = false;
      this.texture.minFilter = THREE.LinearFilter;
      this.material.map = this.texture;
      this.material.needsUpdate = true;
    }
    this.mesh.scale.set(rect.w, rect.h, 1);
    this.mesh.position.set(rect.x + rect.w / 2, -(rect.y + rect.h / 2), 0);
    this.dirty = true;
  }

  redraw() {
    if (!this.dirty || !this.rect) return;
    this.dirty = false;
    const { ctx, rect } = this;
    ctx.setTransform(this.canvas.width / rect.w, 0, 0, this.canvas.height / rect.h, 0, 0);
    ctx.clearRect(0, 0, rect.w, rect.h);
    ctx.textBaseline = 'top';
    this.draw(ctx, rect);
    this.texture.needsUpdate = true;
  }
}

// ── 아이콘(캔버스 경로) ──────────────────────────────────────────
function potPath(ctx, cx, cy, size) {
  const w = size * 0.3;
  const h = size * 0.42;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.55, cy - h);
  ctx.quadraticCurveTo(cx - w * 0.35, cy - h * 0.55, cx - w, cy);
  ctx.quadraticCurveTo(cx - w * 1.05, cy + h * 0.8, cx - w * 0.5, cy + h);
  ctx.lineTo(cx + w * 0.5, cy + h);
  ctx.quadraticCurveTo(cx + w * 1.05, cy + h * 0.8, cx + w, cy);
  ctx.quadraticCurveTo(cx + w * 0.35, cy - h * 0.55, cx + w * 0.55, cy - h);
}

function arrowHead(ctx, x, y, angle, size) {
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(angle) * size, y + Math.sin(angle) * size);
  ctx.lineTo(x + Math.cos(angle + 2.4) * size, y + Math.sin(angle + 2.4) * size);
  ctx.lineTo(x + Math.cos(angle - 2.4) * size, y + Math.sin(angle - 2.4) * size);
  ctx.closePath();
  ctx.fill();
}

function arcArrow(ctx, cx, cy, r, from, to, size) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, from, to, to < from);
  ctx.stroke();
  const dir = to < from ? -1 : 1;
  arrowHead(ctx, cx + Math.cos(to) * r, cy + Math.sin(to) * r, to + (dir * Math.PI) / 2, size * 0.16);
}

function speakerPath(ctx, cx, cy, k) {
  ctx.beginPath();
  ctx.moveTo(cx - k * 1.3, cy - k * 0.5);
  ctx.lineTo(cx - k * 0.6, cy - k * 0.5);
  ctx.lineTo(cx + k * 0.2, cy - k * 1.1);
  ctx.lineTo(cx + k * 0.2, cy + k * 1.1);
  ctx.lineTo(cx - k * 0.6, cy + k * 0.5);
  ctx.lineTo(cx - k * 1.3, cy + k * 0.5);
  ctx.closePath();
}

export const ICONS = {
  shape(ctx, cx, cy, size) {
    potPath(ctx, cx, cy, size);
    ctx.closePath();
    ctx.stroke();
    const y = cy + size * 0.02;
    const x = size * .53;
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(cx + side * size * .36, y);
      ctx.lineTo(cx + side * x, y);
    }
    ctx.stroke();
    arrowHead(ctx, cx - x, y, Math.PI, size * 0.13);
    arrowHead(ctx, cx + x, y, 0, size * 0.13);
  },
    // 소리 켜짐: 스피커와 소리 물결
  sound(ctx, cx, cy, size) {
    const k = size * 0.3;
    speakerPath(ctx, cx, cy, k);
    ctx.stroke();
    for (const r of [0.75, 1.4]) {
      ctx.beginPath();
      ctx.arc(cx + k * 0.2, cy, k * r, -0.8, 0.8);
      ctx.stroke();
    }
  },
  // 소리 꺼짐: 스피커와 ✕
  mute(ctx, cx, cy, size) {
    const k = size * 0.3;
    speakerPath(ctx, cx, cy, k);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + k * 0.6, cy - k * 0.55);
    ctx.lineTo(cx + k * 1.6, cy + k * 0.55);
    ctx.moveTo(cx + k * 1.6, cy - k * 0.55);
    ctx.lineTo(cx + k * 0.6, cy + k * 0.55);
    ctx.stroke();
  },
  hole(ctx, cx, cy, size) {
    for (let row = -1; row <= 1; row++) {
      for (let col = -1; col <= 1; col++) {
        ctx.beginPath();
        ctx.arc(cx + (col + (row === 0 ? .22 : 0)) * size * .28, cy + row * size * .25, size * .084, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  },
  undo(ctx, cx, cy, size) {
    ctx.beginPath();
    ctx.moveTo(cx - .38 * size, cy - .18 * size);
    ctx.lineTo(cx + .12 * size, cy - .18 * size);
    ctx.bezierCurveTo(cx + .54 * size, cy - .18 * size, cx + .54 * size, cy + .32 * size, cx + .12 * size, cy + .32 * size);
    ctx.lineTo(cx - .10 * size, cy + .32 * size);
    ctx.stroke();
    arrowHead(ctx, cx - .32 * size, cy - .18 * size, Math.PI, size * .22);
  },
  reset(ctx, cx, cy, size) {
    arcArrow(ctx, cx, cy, size * .33, -.22 * Math.PI, 1.52 * Math.PI, size);
  },
  pattern(ctx, cx, cy, size) {
    ctx.beginPath();
    for (const row of [-.17, .14]) {
      for (let i = 0; i <= 6; i++) {
        const x = cx + (i - 3) * .17 * size;
        const y = cy + (row + (i % 2 ? -.10 : .10)) * size;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
  },
  zoom(ctx, cx, cy, size) {
    const r = size * 0.24;
    const x = cx - size * 0.07;
    const y = cy - size * 0.07;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + r * 0.72, y + r * 0.72);
    ctx.lineTo(cx + size * 0.36, cy + size * 0.36);
    ctx.moveTo(x - r * 0.5, y);
    ctx.lineTo(x + r * 0.5, y);
    ctx.moveTo(x, y - r * 0.5);
    ctx.lineTo(x, y + r * 0.5);
    ctx.stroke();
  },
  hint(ctx, cx, cy, size) {
    setFont(ctx, size * 1.1, 'display');
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.fillText('?', cx, cy + size * .05);
    ctx.restore();
  },
  submit(ctx, cx, cy, size) {
    potPath(ctx, cx - size * .10, cy, size);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + size * .04, cy + size * .03);
    ctx.lineTo(cx + size * .18, cy + size * .18);
    ctx.lineTo(cx + size * .45, cy - size * .16);
    ctx.stroke();
  },
  // 토기 옆면을 문지르는 물결 손길: 울퉁불퉁한 선이 매끈한 선으로 바뀐다
  smooth(ctx, cx, cy, size) {
    ctx.beginPath();
    ctx.moveTo(cx - .36 * size, cy - .22 * size);
    for (let i = 1; i <= 6; i++) ctx.lineTo(cx - .36 * size + i * .12 * size, cy - .22 * size + (i % 2 ? -.09 : .03) * size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - .36 * size, cy + .2 * size);
    ctx.bezierCurveTo(cx - .12 * size, cy + .08 * size, cx + .12 * size, cy + .32 * size, cx + .36 * size, cy + .2 * size);
    ctx.stroke();
    arrowHead(ctx, cx, cy + .02 * size, Math.PI / 2, size * .12);
  },
  // 흙 띠 세 줄을 쌓고 위로 올리는 화살표
  stack(ctx, cx, cy, size) {
    for (const [dy, w] of [[.30, .36], [.12, .36], [-.06, .36]]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy + dy * size, w * size, .07 * size, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx, cy - .16 * size);
    ctx.lineTo(cx, cy - .40 * size);
    ctx.stroke();
    arrowHead(ctx, cx, cy - .40 * size, -Math.PI / 2, size * .14);
  },
  // 붙이기: 위의 접시를 아래 기둥 쪽으로 내리는 화살표
  join(ctx, cx, cy, size) {
    ctx.beginPath();
    ctx.moveTo(cx - .4 * size, cy - .3 * size);
    ctx.lineTo(cx + .4 * size, cy - .3 * size);
    ctx.lineTo(cx + .12 * size, cy - .12 * size);
    ctx.lineTo(cx - .12 * size, cy - .12 * size);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - .1 * size, cy + .1 * size);
    ctx.lineTo(cx - .1 * size, cy + .26 * size);
    ctx.lineTo(cx - .26 * size, cy + .4 * size);
    ctx.lineTo(cx + .26 * size, cy + .4 * size);
    ctx.lineTo(cx + .1 * size, cy + .26 * size);
    ctx.lineTo(cx + .1 * size, cy + .1 * size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + .42 * size, cy - .2 * size);
    ctx.lineTo(cx + .42 * size, cy + .14 * size);
    ctx.stroke();
    arrowHead(ctx, cx + .42 * size, cy + .2 * size, Math.PI / 2, size * .12);
  },
  // 굽기: 엇갈린 장작 위의 불꽃
  fire(ctx, cx, cy, size) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - .4 * size);
    ctx.bezierCurveTo(cx + .34 * size, cy - .08 * size, cx + .3 * size, cy + .24 * size, cx, cy + .24 * size);
    ctx.bezierCurveTo(cx - .3 * size, cy + .24 * size, cx - .34 * size, cy - .08 * size, cx, cy - .4 * size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - .38 * size, cy + .42 * size);
    ctx.lineTo(cx + .38 * size, cy + .3 * size);
    ctx.moveTo(cx - .38 * size, cy + .3 * size);
    ctx.lineTo(cx + .38 * size, cy + .42 * size);
    ctx.stroke();
  },
  // 다음 단계: 오른쪽 화살표
  next(ctx, cx, cy, size) {
    ctx.beginPath();
    ctx.moveTo(cx - .34 * size, cy);
    ctx.lineTo(cx + .2 * size, cy);
    ctx.stroke();
    arrowHead(ctx, cx + .26 * size, cy, 0, size * .2);
  },
  left(ctx, cx, cy, size) {
    arcArrow(ctx, cx, cy + size * 0.05, size * 0.32, -0.15 * Math.PI, -0.95 * Math.PI, size);
  },
  right(ctx, cx, cy, size) {
    arcArrow(ctx, cx, cy + size * 0.05, size * 0.32, -0.85 * Math.PI, -0.05 * Math.PI, size);
  },
};

// 무늬 종류 버튼의 작은 견본(가로 약 28px)
export const SWATCHES = {
  free(ctx, cx, cy, s) {
    ctx.beginPath();
    ctx.moveTo(cx - 14 * s, cy + 4 * s);
    ctx.bezierCurveTo(cx - 5 * s, cy - 14 * s, cx + 5 * s, cy + 14 * s, cx + 14 * s, cy - 4 * s);
    ctx.stroke();
  },
  hatch(ctx, cx, cy, s) {
    ctx.beginPath();
    for (const dx of [-10, 0, 10]) {
      ctx.moveTo(cx + (dx - 4) * s, cy + 7 * s);
      ctx.lineTo(cx + (dx + 4) * s, cy - 7 * s);
    }
    ctx.stroke();
  },
  dots(ctx, cx, cy, s) {
    for (const dx of [-10, 0, 10]) {
      ctx.beginPath();
      ctx.arc(cx + dx * s, cy, 3.5 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  },
};

// 조건 한 줄: 상태 표시(✓ 통과, ✗ 실패, 빈 원 = 아직) + 요약 문장. 색만이 아니라 모양으로도 구분한다.
// showHint 이면 실패한 줄 아래에 고칠 방향을 쓴다(결과창). 다음 줄의 y 를 돌려준다.
export function drawCheck(ctx, s, c, res, x, y, w, showHint) {
  const status = res?.ok;
  const ix = x + 12 * s;
  const iy = y + 12 * s;
  ctx.lineWidth = 2.5 * s;
  ctx.beginPath();
  ctx.arc(ix, iy, 11 * s, 0, Math.PI * 2);
  if (status === true) {
    ctx.fillStyle = COLOR.ok;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(ix - 5 * s, iy);
    ctx.lineTo(ix - 1 * s, iy + 4 * s);
    ctx.lineTo(ix + 5 * s, iy - 4 * s);
    ctx.stroke();
  } else if (status === false) {
    ctx.fillStyle = COLOR.bad;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(ix - 4 * s, iy - 4 * s);
    ctx.lineTo(ix + 4 * s, iy + 4 * s);
    ctx.moveTo(ix + 4 * s, iy - 4 * s);
    ctx.lineTo(ix - 4 * s, iy + 4 * s);
    ctx.stroke();
  } else {
    ctx.strokeStyle = COLOR.line;
    ctx.stroke();
  }
  const tx = x + 34 * s;
  const tw = w - 34 * s;
  ctx.textAlign = 'left';
  ctx.fillStyle = COLOR.ink;
  setFont(ctx, 20 * s, 'display');
  y = drawLines(ctx, wrapText(ctx, c.label, tw), tx, y + 1 * s, 27 * s) + 14 * s;
  if (showHint && status === false) {
    ctx.fillStyle = COLOR.bad;
    setFont(ctx, 15 * s, 600);
    y = drawLines(ctx, wrapText(ctx, res.hint, tw), tx, y - 8 * s, 21 * s) + 10 * s;
  }
  return y;
}
