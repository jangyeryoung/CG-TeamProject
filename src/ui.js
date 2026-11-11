import * as THREE from 'three';
import { setFont, wrapText, drawLines } from './text.js';
import { ZOOM_MIN, ZOOM_MAX } from './scene.js';
import { HEIGHT, R_MAX, RINGS, HOLE_SIZES, ringY, radiusAt } from './pottery.js';
import { drawGoalPot, drawSlab, loadWorkshopArt } from './workshop-art.js';
import { PATTERN_KINDS } from './patterns.js';

// 화면 UI 도 3D 와 같은 WebGL 캔버스 하나에 그린다.
// 패널마다 2D 캔버스에 그린 그림을 텍스처로 올리고, 픽셀 단위 직교 카메라로 3D 장면 위에 덮는다.
// 내용이 바뀐 패널만 다시 그린다. 버튼 판정도 같은 캔버스의 포인터 좌표로 한다.

// 선사시대 공방 분위기: 빚은 점토판 같은 크림색 패널, 짙은 흙빛 글자, 테라코타 강조
const COLOR = {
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
const LEDGE = 5; // 점토판·버튼 아래 턱 두께(기준 배율 px)
const HINT_ART = 80; // 동작 삽화 너비

// 상태 항목이 바뀌면 다시 그릴 패널
const DEPENDS = {
  tool: ['toolbar', 'options'],
  holeSize: ['options'],
  part: ['parts'],
  patternKind: ['options'],
  zoom: ['options'],
  canUndo: ['toolbar'],
  goal: ['title', 'goal', 'chart'],
  checks: ['goal'],
  live: ['goal'],
  radii: ['chart'],
  built: ['chart', 'stack'],
  maxBuilt: ['chart', 'stack'],
  holes: ['chart'],
  guide: ['chart'],
  hint: ['hint'],
  phase: ['toolbar', 'stack', 'submit'],
  tools: ['toolbar'],
  lastPhase: ['submit'],
};

// 도구 버튼의 이름과 아이콘. 어떤 도구가 보일지는 제작 단계가 정한다(state.tools).
const TOOL_INFO = {
  shape: ['모양', 'shape'],
  smooth: ['다듬기', 'smooth'],
  join: ['붙이기', 'join'],
  hole: ['구멍', 'hole'],
  pattern: ['무늬', 'pattern'],
  zoom: ['확대·축소', 'zoom'],
};

const SIDE_W = 200; // 제작 화면 오른쪽 열(힌트·제출 버튼) 너비
// 제작 화면에만 있는 패널(결과창·글 화면에서는 숨긴다)
const MAKE_PANELS = ['toolbar', 'options', 'title', 'hint', 'nav', 'hintBtn', 'goal', 'chart', 'stack', 'submit', 'parts'];
const HEADER_H = 36; // 결과 패널 머리('레벨 n / 3 · 이름') 높이

const PLANE = new THREE.PlaneGeometry(1, 1);
const measureCtx = document.createElement('canvas').getContext('2d');

function inside(r, x, y) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

class Panel {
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

const ICONS = {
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
const SWATCHES = {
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

export class CanvasUI {
  constructor(onAction) {
    this.onAction = onAction;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(0, 1, 0, -1, -10, 10);
    this.state = {
      tool: 'shape',
      phase: 'shape', // 제작 단계 'shape' | 'smooth' | 'decorate' | 'join'
      tools: ['shape', 'zoom'], // 지금 단계에서 보이는 도구
      lastPhase: false, // 마지막 단계면 오른쪽 아래 버튼이 '완성하기'
      holeSize: 'medium',
      patternKind: 'free',
      part: 0, // 레벨 3 모양 단계에서 빚는 부분
      partNames: null, // 부분 이름들(부분이 있는 레벨만). 모양 단계에 위쪽 가운데 부분 고르기 버튼이 생긴다.
      zoom: 1,
      canUndo: false,
      goal: null,
      goalIndex: 0,
      goalCount: 1,
      checks: [],
      live: null, // 지금 모양으로 계산한 판정 { pass, results } — 힌트의 체크 표시
      hintOpen: false,
      radii: null,
      built: RINGS, // 쌓은 고리 수
      maxBuilt: RINGS, // 쌓을 수 있는 고리 수(레벨 3 의 부분은 더 적다)
      guide: null,
      holes: [],
      hint: { title: '', text: '', sub: '' },
    };
    this.art = loadWorkshopArt(() => {
      for (const panel of Object.values(this.panels)) panel.dirty = true;
    });
    this.buttons = [];
    this.pressed = null;
    this.toastText = '';
    this.toastUntil = 0;
    this.result = null; // 결과창 { pass, checks, results }
    this.text = null; // 글 화면 { title, line?, button?, skip? }
    this.textTap = false; // 글 화면에서 버튼이 아닌 곳을 눌렀는지
    this.countdown = null; // 무조작 경고의 남은 초

    const P = (order, fn) => new Panel(this.scene, order, fn);
    this.panels = {
      toolbar: P(1, (c, r) => this.drawToolbar(c, r)),
      parts: P(1, (c, r) => this.drawParts(c, r)),
      options: P(1, (c, r) => this.drawOptions(c, r)),
      hintBtn: P(1, (c, r) => this.drawButtons(c, r, 'hintBtn')),
      goal: P(2, (c, r) => this.drawHintPanel(c, r)),
      chart: P(3, (c, r) => this.drawChart(c, r)),
      stack: P(1, (c, r) => this.drawButtons(c, r, 'stack')),
      submit: P(1, (c, r) => this.drawButtons(c, r, 'submit')),
      title: P(1, (c, r) => this.drawTitle(c, r)),
      hint: P(1, (c, r) => this.drawHint(c, r)),
      nav: P(1, (c, r) => this.drawButtons(c, r, 'nav')),
      result: P(1, (c, r) => this.drawResult(c, r)),
      toast: P(3, (c, r) => this.drawToast(c, r)),
      text: P(4, (c, r) => this.drawText(c, r)),
      countdown: P(5, (c, r) => this.drawCountdown(c, r)),
    };
  }

  // ── 상태 반영 ─────────────────────────────────────────────────
  update(patch) {
    Object.assign(this.state, patch);
    for (const key of Object.keys(patch)) for (const p of DEPENDS[key] ?? []) this.panels[p].dirty = true;
    // 도구(옵션 패널), 목표·조건(힌트 드롭다운 높이), 힌트 펼침은 배치를 바꾼다.
    if (this.W && ['tool', 'phase', 'tools', 'lastPhase', 'goal', 'checks', 'hint', 'hintOpen', 'partNames'].some((k) => k in patch)) this.layout(this.W, this.H, this.dpr);
  }

  toast(text) {
    this.toastText = text;
    this.toastUntil = performance.now() + 2800;
    this.placeToast();
  }

  // 결과창은 목표 패널 자리에 뜨고, 그동안 툴바·옵션·안내·회전 버튼은 숨긴다.
  // 배치가 바뀌므로 부른 쪽에서 layout 과 3D 화면 크기를 다시 맞춘다.
  showResult(result) {
    this.result = result;
    this.pressed = null;
  }

  hideResult() {
    this.result = null;
    this.pressed = null;
  }

  // 글 화면(시작화면·스토리·레벨 설명·엔딩)은 화면 전체를 덮고 다른 패널은 모두 숨긴다.
  // 말풍선·캐릭터 없이 글만 보여 준다(flow.md 3). 부른 쪽에서 layout 을 다시 맞춘다.
  showText(text) {
    this.text = text;
    this.pressed = null;
  }

  hideText() {
    this.text = null;
    this.pressed = null;
  }

  // 무조작 경고: 모든 것 위에 덮는다. null 이면 숨긴다.
  showCountdown(seconds) {
    this.countdown = seconds;
    this.placeCountdown();
  }

  placeCountdown() {
    if (!this.W) return;
    this.panels.countdown.place(this.countdown === null ? null : { x: 0, y: 0, w: this.W, h: this.H }, this.dpr);
  }

  // ── 배치 ──────────────────────────────────────────────────────
  // 반환값: 도자기를 보여 줄 빈 영역
  layout(W, H, dpr) {
    Object.assign(this, { W, H, dpr });
    // 툴바가 세로 약 800px 기준이므로 높이에 맞춰 줄여 버튼끼리 겹치지 않게 한다.
    const s = (this.s = THREE.MathUtils.clamp(Math.min(W / 1280, H / 800), 0.5, 1.4));
    const S = (v) => Math.round(v * s);
    const m = S(16);
    this.camera.right = W;
    this.camera.bottom = -H;
    this.camera.updateProjectionMatrix();
    this.buttons = [];
    this.placeCountdown();

    if (this.text) {
      for (const p of [...MAKE_PANELS, 'result']) this.panels[p].place(null, dpr);
      this.toastAnchor = null;
      this.placeToast();
      this.free = { x: 0, y: 0, w: W, h: H };
      this.layoutText(this.free, S, m);
      this.panels.text.place(this.free, dpr);
      return this.free;
    }
    this.panels.text.place(null, dpr);

    const portrait = W / H < 1.15;
    const tool = { x: m, y: m, w: S(128), h: H - 2 * m };
    const optW = S(150);
    // 옵션 패널 자리는 항상 비워 둬 도자기 위치가 흔들리지 않게 한다. 결과창에서는 툴바가 없으므로 비우지 않는다.
    const left = this.result ? m : tool.x + tool.w + S(8) + optW + m;
    if (this.result) {
      // 결과창: 가로 화면은 오른쪽 세로 패널, 세로 화면은 아래쪽 패널
      let panel;
      let area;
      if (portrait) {
        const ph = Math.round(H * 0.38);
        panel = { x: left, y: H - m - ph, w: W - left - m, h: ph };
        area = { x: left, y: m, w: W - left - m, h: panel.y - 2 * m };
      } else {
        panel = { x: W - m - S(340), y: m, w: S(340), h: H - 2 * m };
        area = { x: left, y: m, w: panel.x - left - m, h: H - 2 * m };
      }
      for (const p of MAKE_PANELS) this.panels[p].place(null, dpr);
      this.layoutResult(panel, S);
      this.panels.result.place(panel, dpr);
      this.toastAnchor = { cx: area.x + area.w / 2, bottom: area.y + area.h, maxW: area.w };
      this.placeToast();
      this.free = area;
      return this.free;
    }
    this.panels.result.place(null, dpr);
    // 제작 화면: 오른쪽 열에는 힌트 버튼(위)과 제출 버튼(아래)만 둔다. 펼친 힌트는 도자기 영역 위에 겹친다.
    const area = { x: left, y: m, w: W - left - m - S(SIDE_W) - m, h: H - 2 * m };

    // 왼쪽 위: 무엇을 만들지(레벨 번호, 토기 이름, 설명 한두 문장)
    const headerX = tool.x + tool.w + S(12);
    const headerEnd = W - m - S(124 + 12);
    const titleW = Math.min(S(360), Math.round((headerEnd - headerX) * .42));
    const titlePad = S(14);
    setFont(measureCtx, S(16), 500);
    this.titleDesc = wrapText(measureCtx, this.state.goal?.description ?? '', titleW - 2 * titlePad - S(16));
    const title = { x: headerX, y: area.y, w: titleW, h: titlePad * 2 + S(20) + S(32) + this.titleDesc.length * S(23) + S(LEDGE) };

    // 그 오른쪽 남은 자리: 도구 안내
    const hintLeft = title.x + title.w + S(12);
    const hintW = Math.min(headerEnd - hintLeft, S(660));
    const hintPad = S(14);
    setFont(measureCtx, S(17), 500);
    const hintTextW = hintW - 2 * hintPad - S(HINT_ART + 12);
    this.hintLines = wrapText(measureCtx, this.state.hint.text, hintTextW);
    setFont(measureCtx, S(15), 500);
    this.hintSubLines = wrapText(measureCtx, this.state.hint.sub, hintTextW);
    const hint = {
      x: hintLeft,
      y: area.y,
      w: hintW,
      h: hintPad * 2 + S(26) + this.hintLines.length * S(24) + this.hintSubLines.length * S(20) + S(LEDGE),
    };

    // 하단 회전 버튼
    const nb = S(68);
    const gap = S(28);
    const nav = { x: Math.round(area.x + area.w / 2 - nb - gap / 2), y: area.y + area.h - nb, w: nb * 2 + gap, h: nb };
    this.addButton('rotate:left', 'nav', { x: nav.x, y: nav.y, w: nb, h: nb }, { icon: 'left' });
    this.addButton('rotate:right', 'nav', { x: nav.x + nb + gap, y: nav.y, w: nb, h: nb }, { icon: 'right' });
    this.toastAnchor = { cx: area.x + area.w / 2, bottom: nav.y - m, maxW: area.w };

    let top = Math.max(title.y + title.h, hint.y + hint.h);
    // 부분 고르기(레벨 3): 안내 글 아래 가운데에 받침 기둥/접시 버튼. 버튼은 모양 단계에만 보이지만,
    // 자리는 레벨 내내 비워 두어 단계가 바뀌어도 도자기 위치가 흔들리지 않게 한다.
    const names = this.state.partNames;
    if (names) {
      const bw = S(150);
      const bh = S(64);
      const gap = S(10);
      const pad = S(8);
      const w = names.length * bw + (names.length - 1) * gap + 2 * pad;
      const r = { x: Math.round(area.x + (area.w - w) / 2), y: top + S(10), w, h: bh + 2 * pad + S(LEDGE) };
      const shown = this.state.phase === 'shape';
      if (shown) names.forEach((label, i) => this.addButton(`part:${i}`, 'parts', { x: r.x + pad + i * (bw + gap), y: r.y + pad, w: bw, h: bh }, { label }));
      this.panels.parts.place(shown ? r : null, dpr);
      top = r.y + r.h;
    } else this.panels.parts.place(null, dpr);
    this.free = { x: area.x, y: top, w: area.w, h: nav.y - top };

    this.layoutToolbar(tool, S);
    const options = this.layoutOptions(tool, optW, S, m, title.y + title.h + S(8));
    this.layoutHint(S, m, hint.y + hint.h);
    this.panels.toolbar.place(tool, dpr);
    this.panels.options.place(options, dpr);
    this.panels.title.place(title, dpr);
    this.panels.hint.place(hint, dpr);
    this.panels.nav.place(nav, dpr);
    this.placeToast();
    return this.free;
  }

  addButton(id, panel, rect, opts = {}) {
    this.buttons.push({ id, panel, ...rect, ...opts });
  }

  layoutToolbar(r, S) {
    const pad = S(12);
    const x = r.x + pad;
    const w = r.w - 2 * pad;
    let y = r.y + pad + S(20);
    this.toolY = {};
    for (const tool of this.state.tools) {
      const [label, icon] = TOOL_INFO[tool];
      this.addButton(`tool:${tool}`, 'toolbar', { x, y, w, h: S(96) }, { label, icon });
      this.toolY[`tool:${tool}`] = y;
      y += S(96) + S(12);
    }
    const bh = S(76);
    const by = r.y + r.h - pad - S(18) - bh;
    // '처음부터'(빚은 것을 모두 버림)는 모양 단계에만 둔다. 다른 단계에서는 되돌리기만.
    const shaping = this.state.phase === 'shape';
    if (shaping) this.addButton('reset', 'toolbar', { x, y: by, w, h: bh }, { label: '처음부터', icon: 'reset' });
    this.addButton('undo', 'toolbar', { x, y: shaping ? by - bh - S(12) : by, w, h: bh }, { label: '되돌리기', icon: 'undo' });
  }

  // 선택한 도구 오른쪽에 붙는 옵션 패널(하위 탭). 옵션이 없는 도구는 null.
  layoutOptions(tool, w, S, m, minY) {
    const kind = this.state.tool;
    this.slider = null;
    if (kind !== 'hole' && kind !== 'pattern' && kind !== 'zoom') return null;
    const pad = S(12);
    const items = kind === 'hole' ? HOLE_SIZES : PATTERN_KINDS;
    const h = kind === 'zoom' ? S(340) : S(34) + Object.keys(items).length * S(66) + S(4);
    const y = Math.min(Math.max(minY, this.toolY[`tool:${kind}`]), this.H - m - h);
    const r = { x: tool.x + tool.w + S(8), y, w, h };
    if (kind !== 'zoom') {
      let by = y + S(34);
      for (const [key, item] of Object.entries(items)) {
        const rect = { x: r.x + pad, y: by, w: w - 2 * pad, h: S(58) };
        if (kind === 'hole') this.addButton(`size:${key}`, 'options', rect, { label: item.label, dot: item.rho });
        else this.addButton(`pattern:${key}`, 'options', rect, { label: item.label, swatch: key });
        by += S(66);
      }
    } else {
      const top = y + S(100);
      const bottom = y + h - S(48);
      this.slider = { top, bottom, cx: r.x + w / 2 };
      this.addButton('zoom:set', 'options', { x: r.x, y: top - S(18), w, h: bottom - top + S(36) }, { slider: true });
    }
    return r;
  }

  // 오른쪽 위 힌트 버튼(누르면 펼치고 접음), 그 아래 드롭다운(단면 그림 + 조건 줄), 오른쪽 아래 제출 버튼
  // hintBottom: 위쪽 안내 글의 아래 끝 — 펼친 드롭다운이 안내 글을 가리지 않게 그 아래에서 시작한다.
  layoutHint(S, m, hintBottom) {
    const { W, H, dpr } = this;
    const btn = { x: W - m - S(124), y: m, w: S(124), h: S(76) };
    const submit = { x: W - m - S(SIDE_W), y: H - m - S(72), w: S(SIDE_W), h: S(72) };
    const stack = { ...submit, y: submit.y - S(72) - S(12) };
    this.addButton('hint:toggle', 'hintBtn', btn, { label: '힌트', icon: 'hint' });
    // 쌓기는 모양 단계에만. 아래 버튼은 다음 단계로 넘어가고, 마지막 단계에서는 완성한다(앞으로만 간다).
    const shaping = this.state.phase === 'shape';
    if (shaping) this.addButton('stack', 'stack', stack, { label: '쌓기', icon: 'stack' });
    const label = this.state.lastPhase ? '완성하기' : '다음 단계';
    this.addButton('next', 'submit', submit, { label, icon: this.state.lastPhase ? 'submit' : 'next', primary: true });
    this.panels.hintBtn.place(btn, dpr);
    this.panels.stack.place(shaping ? stack : null, dpr);
    this.panels.submit.place(submit, dpr);
    if (!this.state.hintOpen) {
      this.panels.goal.place(null, dpr);
      this.panels.chart.place(null, dpr);
      return;
    }
    const pad = S(16);
    const w = Math.min(S(320), W - 2 * m);
    const textW = w - 2 * pad - S(34);
    const chartH = S(190);
    setFont(measureCtx, S(20), 'display');
    const lines = this.state.checks.map((c) => wrapText(measureCtx, c.label, textW));
    const listH = lines.reduce((h, l) => h + l.length * S(27) + S(14), 0);
    const top = Math.max(btn.y + btn.h, hintBottom) + S(10);
    const r = { x: W - m - w, y: top, w, h: Math.min(pad + chartH + S(16) + listH + pad + S(LEDGE), stack.y - S(10) - top) };
    this.hintLayout = { pad, textW, lines, listY: pad + chartH + S(16) };
    this.panels.goal.place(r, dpr);
    this.panels.chart.place({ x: r.x + pad, y: r.y + pad, w: w - 2 * pad, h: chartH }, dpr);
  }

  // 결과창: 머리, 제목, 조건 체크리스트(넘치면 잘림), 아래에 재시작·다음 레벨 버튼
  layoutResult(r, S) {
    const pad = S(18);
    const bh = S(72);
    const by = r.y + r.h - pad - S(18) - bh;
    const bw = Math.round((r.w - 2 * pad - S(12)) / 2);
    this.addButton('result:restart', 'result', { x: r.x + pad, y: by, w: bw, h: bh }, { label: '처음부터 다시', primary: !this.result.pass });
    this.addButton('result:next', 'result', { x: r.x + r.w - pad - bw, y: by, w: bw, h: bh }, { label: this.state.goalIndex + 1 >= this.state.goalCount ? '마치기' : '다음 레벨', primary: true });
    const textW = r.w - 2 * pad;
    const titleY = r.y + pad + S(HEADER_H) + S(12);
    setFont(measureCtx, S(28), 'display');
    const title = wrapText(measureCtx, this.result.pass ? '성공! 멋진 토기예요' : '아쉬워요! 다시 만들어 볼까요?', textW);
    const listY = titleY + title.length * S(34) + S(12);
    this.resultLayout = { pad, textW, title, titleY, listY, listBottom: by - S(10) };
  }

  // 시작화면: 큰 제목 + 시작하기. 나머지: 작은 제목 + 대사 한 줄 + 오른쪽 아래 건너뛰기.
  layoutText(r, S, m) {
    const { title, line, button, skip, devLevels } = this.text;
    // 개발용 레벨 바로가기(시작화면 왼쪽 위)
    for (let i = 0; i < (devLevels ?? 0); i++) {
      this.addButton(`dev:level:${i}`, 'text', { x: r.x + m + i * S(132), y: r.y + m, w: S(120), h: S(64) }, { label: `레벨 ${i + 1}` });
    }
    const textW = Math.min(r.w - 2 * S(48), S(960));
    const t = { titleSize: S(button ? 64 : 26), titleLH: S(button ? 82 : 36), lineSize: S(40), lineLH: S(58) };
    setFont(measureCtx, t.titleSize, 'display');
    t.title = wrapText(measureCtx, title, textW);
    setFont(measureCtx, t.lineSize, 'display');
    t.line = line ? wrapText(measureCtx, line, textW) : [];
    const bh = S(104);
    const lineH = t.line.length ? S(24) + t.line.length * t.lineLH : 0;
    const blockH = t.title.length * t.titleLH + lineH + (button ? S(56) + bh : 0);
    t.titleY = Math.round(r.y + (r.h - blockH) / 2);
    t.lineY = t.titleY + t.title.length * t.titleLH + S(24);
    if (button) {
      const bw = S(340);
      const rect = { x: Math.round(r.x + (r.w - bw) / 2), y: t.titleY + blockH - bh, w: bw, h: bh };
      this.addButton('flow:start', 'text', rect, { label: button, primary: true, big: true });
    }
    const sh = S(72);
    t.hintY = r.y + r.h - m - sh / 2 - S(11);
    if (skip) {
      const bw = S(180);
      this.addButton('flow:skip', 'text', { x: r.x + r.w - m - bw, y: r.y + r.h - m - sh, w: bw, h: sh }, { label: '건너뛰기' });
    }
    this.textLayout = t;
  }

  placeToast() {
    if (!this.toastUntil || !this.toastAnchor) {
      this.panels.toast.place(null, this.dpr);
      return;
    }
    const S = (v) => Math.round(v * this.s);
    setFont(measureCtx, S(18), 'display');
    const maxW = Math.min(this.toastAnchor.maxW, S(560));
    this.toastLines = wrapText(measureCtx, this.toastText, maxW - S(40));
    const w = Math.min(maxW, Math.max(...this.toastLines.map((l) => measureCtx.measureText(l).width)) + S(40));
    const h = this.toastLines.length * S(24) + S(28);
    this.panels.toast.place(
      { x: Math.round(this.toastAnchor.cx - w / 2), y: this.toastAnchor.bottom - h, w: Math.round(w), h },
      this.dpr,
    );
    this.panels.toast.material.opacity = 1;
  }

  // ── 입력 ──────────────────────────────────────────────────────
  isEnabled(b) {
    if (b.id === 'undo') return this.state.canUndo;
    if (b.id === 'stack') return this.state.built < this.state.maxBuilt; // 끝까지 쌓으면 누를 수 없다.
    if (b.id === 'result:next') return this.result.pass; // 실패하면 보이되 누를 수 없다.
    return true;
  }

  isSelected(b) {
    const { tool, holeSize, patternKind, part } = this.state;
    if (b.id === 'hint:toggle') return this.state.hintOpen;
    return b.id === `tool:${tool}` || b.id === `size:${holeSize}` || b.id === `pattern:${patternKind}` || b.id === `part:${part}`;
  }

  buttonAt(x, y) {
    return this.buttons.find((b) => inside(b, x, y)) ?? null;
  }

  // UI 가 차지하는 곳인지(도자기 편집으로 넘기지 않을 곳). 결과창·글 화면에서는 화면 전체.
  covers(x, y) {
    if (this.text || this.result) return true;
    if (this.buttonAt(x, y)) return true;
    return ['toolbar', 'options', 'title', 'hint', 'hintBtn', 'goal', 'stack', 'submit', 'parts'].some((p) => this.panels[p].rect && inside(this.panels[p].rect, x, y));
  }

  pointerDown(x, y) {
    if (!this.covers(x, y)) return false;
    const b = this.buttonAt(x, y);
    this.setPressed(b && this.isEnabled(b) ? b : null);
    this.textTap = Boolean(this.text) && !b;
    if (this.pressed?.slider) this.dragSlider(y);
    return true;
  }

  pointerMove(x, y) {
    if (this.pressed?.slider) this.dragSlider(y); // 슬라이더는 누른 채 영역 밖으로 나가도 계속 따라간다.
    else if (this.pressed && !inside(this.pressed, x, y)) this.setPressed(null);
  }

  pointerUp(x, y) {
    const b = this.pressed;
    const tap = this.textTap;
    this.setPressed(null);
    this.textTap = false;
    if (b && !b.slider && inside(b, x, y)) this.onAction(b.id);
    else if (tap) this.onAction('flow:tap'); // 글 화면은 아무 곳이나 누르면 다음 대사
  }

  // 위쪽이 크게(ZOOM_MAX), 아래쪽이 작게(ZOOM_MIN)
  dragSlider(y) {
    const { top, bottom } = this.slider;
    const k = THREE.MathUtils.clamp((bottom - y) / (bottom - top), 0, 1);
    this.onAction('zoom:set', ZOOM_MIN + k * (ZOOM_MAX - ZOOM_MIN));
  }

  pointerCancel() {
    this.setPressed(null);
    this.textTap = false;
  }

  setPressed(b) {
    if (this.pressed) this.panels[this.pressed.panel].dirty = true;
    this.pressed = b;
    if (b) this.panels[b.panel].dirty = true;
  }

  frame(now) {
    if (this.toastUntil) {
      const left = this.toastUntil - now;
      if (left <= 0) {
        this.toastUntil = 0;
        this.panels.toast.place(null, this.dpr);
      } else {
        this.panels.toast.material.opacity = Math.min(1, left / 300);
      }
    }
    for (const p of Object.values(this.panels)) p.redraw();
  }

  // ── 그리기 ────────────────────────────────────────────────────
  drawButtons(ctx, r, panel) {
    for (const b of this.buttons) if (b.panel === panel && !b.slider) this.drawButton(ctx, b, r);
  }

  drawButton(ctx, b, origin) {
    const s = this.s;
    const x = b.x - origin.x;
    let y = b.y - origin.y;
    const enabled = this.isEnabled(b);
    const selected = this.isSelected(b);
    const pressed = this.pressed === b;
    ctx.save();
    const crafted = b.panel !== 'text';
    const filled = selected || b.primary;
    // 누르기 전에는 아래 턱이 보이고, 누르면 면이 턱만큼 내려가 눌린 느낌을 준다.
    const L = LEDGE * s;
    const faceH = b.h - L;
    const tall = b.h >= 90 * s;
    const down = pressed && enabled ? L : 0;
    if (crafted) {
      const material = filled && enabled ? 'terracotta' : 'sand';
      if (!enabled) ctx.filter = 'saturate(0.35) brightness(0.88)';
      drawSlab(ctx, this.art, material, x, y + down, b.w, b.h - down, s, Boolean(down) || !enabled);
      ctx.filter = 'none';
    } else {
      if (!down) {
        roundRect(ctx, x, y + L, b.w, faceH, 16 * s);
        ctx.fillStyle = filled ? COLOR.accentDark : COLOR.buttonEdge;
        ctx.fill();
      }
      roundRect(ctx, x, y + down, b.w, faceH, 16 * s);
      ctx.fillStyle = filled ? (down ? COLOR.accentDark : COLOR.accent) : pressed ? COLOR.pressed : COLOR.button;
      ctx.fill();
      ctx.lineWidth = 2.5 * s;
      ctx.strokeStyle = filled ? COLOR.accentDark : COLOR.line;
      ctx.stroke();
    }
    // 아래의 글자·아이콘 위치 계산은 면(faceH) 기준으로 한다.
    b = { ...b, h: faceH };
    y += down;

    const fg = !enabled ? '#68503b' : filled ? COLOR.onAccent : COLOR.ink;
    ctx.fillStyle = fg;
    ctx.strokeStyle = fg;
    ctx.lineWidth = 3 * s;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.textAlign = 'center';
    if (b.panel === 'submit' || b.panel === 'hintBtn' || b.panel === 'stack') {
      ICONS[b.icon](ctx, x + b.w * .23, y + b.h / 2, b.h * .57);
      setFont(ctx, (b.primary ? 27 : 23) * s, 'display');
      ctx.textBaseline = 'middle';
      ctx.fillText(b.label, x + b.w * .64, y + b.h / 2);
    } else if (b.icon && b.label && tall) {
      ICONS[b.icon](ctx, x + b.w / 2, y + b.h * 0.4, b.h * 0.5);
      setFont(ctx, 20 * s, 'display');
      ctx.fillText(b.label, x + b.w / 2, y + b.h * 0.7);
    } else if (b.icon && b.label) {
      ICONS[b.icon](ctx, x + b.w / 2, y + b.h * 0.36, b.h * 0.5);
      setFont(ctx, 17 * s, 'display');
      ctx.fillText(b.label, x + b.w / 2, y + b.h * 0.62);
    } else if (b.icon) {
      ICONS[b.icon](ctx, x + b.w / 2, y + b.h / 2, b.h * 0.8);
    } else if (b.dot || b.swatch) {
      if (b.swatch) SWATCHES[b.swatch](ctx, x + 26 * s, y + b.h / 2, s);
      else {
        ctx.beginPath();
        ctx.arc(x + 26 * s, y + b.h / 2, b.dot * 150 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      setFont(ctx, 19 * s, 'display');
      ctx.textAlign = 'left';
      ctx.fillText(b.label, x + 48 * s, y + b.h / 2 - 10 * s);
    } else {
      setFont(ctx, (b.big ? 38 : b.primary ? 25 : 20) * s, 'display');
      ctx.fillText(b.label, x + b.w / 2, y + b.h / 2 - (b.big ? 20 : b.primary ? 13 : 11) * s);
    }
    ctx.restore();
  }

  drawParts(ctx, r) {
    drawSlab(ctx, this.art, 'wood', 0, 0, r.w, r.h, this.s);
    this.drawButtons(ctx, r, 'parts');
  }

  drawToolbar(ctx, r) {
    const s = this.s;
    drawSlab(ctx, this.art, 'wood', 0, 0, r.w, r.h, s);
    this.drawButtons(ctx, r, 'toolbar');
  }

  drawOptions(ctx, r) {
    const s = this.s;
    drawSlab(ctx, this.art, 'sand', 0, 0, r.w, r.h, s);
    ctx.fillStyle = COLOR.sub;
    ctx.textAlign = 'center';
    setFont(ctx, 17 * s, 'display');
    ctx.fillText({ hole: '구멍 크기', pattern: '무늬 모양', zoom: '배율' }[this.state.tool], r.w / 2, 10 * s);
    if (this.slider) this.drawSlider(ctx, r);
    this.drawButtons(ctx, r, 'options');
  }

  drawSlider(ctx, r) {
    const s = this.s;
    const { top, bottom, cx } = this.slider;
    const x = cx - r.x;
    const t = top - r.y;
    const bt = bottom - r.y;
    const k = (this.state.zoom - ZOOM_MIN) / (ZOOM_MAX - ZOOM_MIN);
    const ty = bt - k * (bt - t);
    ctx.fillStyle = COLOR.ink;
    setFont(ctx, 26 * s, 'display');
    ctx.fillText(`${this.state.zoom.toFixed(1)}배`, r.w / 2, 30 * s);
    ctx.fillStyle = COLOR.sub;
    setFont(ctx, 15 * s, 700);
    ctx.fillText('크게', r.w / 2, t - 36 * s);
    ctx.fillText('작게', r.w / 2, bt + 19 * s);
    ctx.lineCap = 'round';
    ctx.lineWidth = 12 * s;
    ctx.strokeStyle = COLOR.line;
    ctx.beginPath();
    ctx.moveTo(x, t);
    ctx.lineTo(x, bt);
    ctx.stroke();
    ctx.strokeStyle = COLOR.accent;
    ctx.beginPath();
    ctx.moveTo(x, bt);
    ctx.lineTo(x, ty);
    ctx.stroke();
    drawSlab(ctx, this.art, 'terracotta', x - 22 * s, ty - 13 * s, 44 * s, 26 * s, s, Boolean(this.pressed?.slider));
    ctx.fillStyle = '#f8e6bf';
    for (const i of [-1, 0, 1]) ctx.fillRect(x + i * 5 * s - s, ty - 5 * s, 2 * s, 8 * s);
  }

  // 왼쪽 위 제목 카드: 레벨 번호, 토기 이름, 무엇을 만드는지
  drawTitle(ctx, r) {
    const s = this.s;
    const pad = 14 * s;
    const { goal, goalIndex, goalCount } = this.state;
    drawSlab(ctx, this.art, 'sand', 0, 0, r.w, r.h, s);
    ctx.textAlign = 'left';
    // 가장자리에 찍은 빗살과 안료 붓자국 위의 레벨 번호
    const tx = pad + 16 * s;
    ctx.save();
    ctx.beginPath();
    ctx.rect(7 * s, pad, 12 * s, r.h - 2 * pad - LEDGE * s);
    ctx.clip();
    ctx.strokeStyle = '#aa7348';
    ctx.lineWidth = 2.7 * s;
    ctx.beginPath();
    for (let y = pad - 8 * s; y < r.h - pad; y += 13 * s) {
      ctx.moveTo(7 * s, y);
      ctx.lineTo(19 * s, y + 10 * s);
      ctx.lineTo(7 * s, y + 20 * s);
    }
    ctx.stroke();
    ctx.restore();
    const badge = `레벨 ${goalIndex + 1} / ${goalCount}`;
    setFont(ctx, 15 * s, 'display');
    const bw = ctx.measureText(badge).width + 20 * s;
    ctx.fillStyle = '#9d4625';
    const tips = [4, 0, 5, 2, 1, 4];
    tips.forEach((tip, i) => ctx.fillRect(tx + tip * s, pad - 3 * s + i * 3.4 * s,
      bw - (tip + tips[tips.length - 1 - i]) * s, 3.8 * s));
    ctx.fillStyle = COLOR.onAccent;
    ctx.fillText(badge, tx + 10 * s, pad);
    const gx = r.w - pad - 32 * s;
    ctx.fillStyle = '#a77649';
    ctx.fillRect(gx - 38 * s, pad, 1.5 * s, 45 * s);
    drawGoalPot(ctx, goal, gx, pad + 20 * s, 45 * s);
    ctx.fillStyle = COLOR.ink;
    setFont(ctx, 26 * s, 'display');
    ctx.fillText(goal?.name ?? '', tx, pad + 22 * s);
    ctx.fillStyle = COLOR.ink;
    setFont(ctx, 16 * s, 500);
    drawLines(ctx, this.titleDesc, tx, pad + 52 * s, 23 * s);
  }

  drawHint(ctx, r) {
    const s = this.s;
    const pad = 14 * s;
    drawSlab(ctx, this.art, 'sand', 0, 0, r.w, r.h, s);
    // 다듬기·붙이기는 따로 삽화가 없어 손가락으로 겉면을 긋는 무늬 삽화를 쓴다.
    const picture = this.art[`gesture-${this.state.tool === 'smooth' || this.state.tool === 'join' ? 'pattern' : this.state.tool}`];
    const width = HINT_ART * s;
    if (picture) {
      const height = width * picture.height / picture.width;
      ctx.drawImage(picture, pad, (r.h - height) / 2, width, height);
    }
    const tx = pad + width + 12 * s;
    ctx.textAlign = 'left';
    ctx.fillStyle = COLOR.ink;
    setFont(ctx, 21 * s, 'display');
    ctx.fillText(this.state.hint.title, tx, pad);
    ctx.fillStyle = COLOR.ink;
    setFont(ctx, 17 * s, 500);
    let y = drawLines(ctx, this.hintLines, tx, pad + 26 * s, 24 * s);
    ctx.fillStyle = COLOR.sub;
    setFont(ctx, 15 * s, 500);
    drawLines(ctx, this.hintSubLines, tx, y, 20 * s);
  }

  // 결과 패널 머리: '레벨 n / 3 · 이름' (x, y 는 패널 기준)
  drawHeader(ctx, x, y) {
    const s = this.s;
    const { goal, goalIndex, goalCount } = this.state;
    ctx.fillStyle = COLOR.sub;
    ctx.textAlign = 'left';
    setFont(ctx, 17 * s, 'display');
    ctx.fillText(`레벨 ${goalIndex + 1} / ${goalCount} · ${goal?.name ?? ''}`, x, y + (HEADER_H * s) / 2 - 9 * s);
  }

  // 조건 한 줄: 상태 표시(✓ 통과, ✗ 실패, 빈 원 = 아직) + 요약 문장. 색만이 아니라 모양으로도 구분한다.
  // showHint 이면 실패한 줄 아래에 고칠 방향을 쓴다(결과창). 다음 줄의 y 를 돌려준다.
  drawCheck(ctx, c, res, x, y, w, showHint) {
    const s = this.s;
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

  // 힌트 드롭다운: 위에 단면 그림(chart 패널이 덮음), 아래에 조건 줄. 체크는 지금 모양 기준으로 바로 바뀐다.
  drawHintPanel(ctx, r) {
    const s = this.s;
    const L = this.hintLayout;
    const { checks, live } = this.state;
    drawSlab(ctx, this.art, 'sand', 0, 0, r.w, r.h, s);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.listY, r.w, r.h - L.listY);
    ctx.clip();
    let y = L.listY;
    checks.forEach((c, i) => {
      y = this.drawCheck(ctx, c, live?.results[i], L.pad, y, r.w - 2 * L.pad, false);
    });
    ctx.restore();
  }

  // 목표 모양(점선)과 지금 모양(색)을 옆에서 본 단면으로 비교한다.
  drawChart(ctx, r) {
    const s = this.s;
    const { radii, built, maxBuilt, guide, holes, goal } = this.state;
    drawSlab(ctx, this.art, 'sand', 0, 0, r.w, r.h, s * .7);
    if (!radii || !guide) return;

    const pad = 12 * s;
    const legend = 22 * s;
    const sc = Math.min((r.w - 2 * pad) / (2 * R_MAX), (r.h - 2 * pad - legend) / (HEIGHT + 0.08));
    const cx = r.w / 2;
    const bottom = r.h - pad - legend;
    const Y = (y) => bottom - y * sc;

    const band = goal?.holes?.band;
    if (band) {
      ctx.fillStyle = 'rgba(217, 129, 26, 0.13)';
      ctx.fillRect(pad / 2, Y(band.to * HEIGHT), r.w - pad, (band.to - band.from) * HEIGHT * sc);
      ctx.fillStyle = COLOR.example;
      setFont(ctx, 12 * s, 700);
      ctx.textAlign = 'left';
      ctx.fillText('구멍 자리', pad / 2 + 4 * s, Y(band.to * HEIGHT) + 3 * s);
    }

    const outline = (arr, n = RINGS) => {
      ctx.beginPath();
      for (let i = 0; i < n; i++) ctx.lineTo(cx + arr[i] * sc, Y(ringY(i)));
      for (let i = n - 1; i >= 0; i--) ctx.lineTo(cx - arr[i] * sc, Y(ringY(i)));
      ctx.closePath();
    };
    outline(radii, built); // 지금 모양은 쌓은 높이까지만
    ctx.fillStyle = 'rgba(192, 122, 80, 0.55)';
    ctx.fill();
    ctx.strokeStyle = COLOR.clay;
    ctx.lineWidth = 2 * s;
    ctx.stroke();
    outline(guide, maxBuilt);
    ctx.setLineDash([6 * s, 5 * s]);
    ctx.strokeStyle = COLOR.ink;
    ctx.lineWidth = 2 * s;
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = COLOR.ink;
    for (const h of holes) {
      ctx.beginPath();
      ctx.arc(cx + (radiusAt(radii, h.y) - h.rho - 0.02) * sc, Y(h.y), Math.max(h.rho * sc, 2.5 * s), 0, Math.PI * 2);
      ctx.fill();
    }

    setFont(ctx, 12 * s, 600);
    ctx.textAlign = 'left';
    const ly = r.h - pad - 13 * s;
    ctx.setLineDash([5 * s, 4 * s]);
    ctx.strokeStyle = COLOR.ink;
    ctx.beginPath();
    ctx.moveTo(pad, ly + 7 * s);
    ctx.lineTo(pad + 24 * s, ly + 7 * s);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = COLOR.sub;
    ctx.fillText('목표 모양', pad + 30 * s, ly);
    ctx.fillStyle = 'rgba(192, 122, 80, 0.75)';
    ctx.fillRect(cx + 6 * s, ly + 1 * s, 22 * s, 12 * s);
    ctx.fillStyle = COLOR.sub;
    ctx.fillText('지금 모양', cx + 34 * s, ly);
  }

  drawToast(ctx, r) {
    const s = this.s;
    drawSlab(ctx, this.art, 'terracotta', 0, 0, r.w, r.h, s);
    ctx.fillStyle = '#f8e6bf';
    ctx.textAlign = 'center';
    setFont(ctx, 18 * s, 'display');
    drawLines(ctx, this.toastLines, r.w / 2, 14 * s, 24 * s);
  }

  drawResult(ctx, r) {
    const s = this.s;
    const L = this.resultLayout;
    const { pass, checks, results } = this.result;
    drawSlab(ctx, this.art, 'sand', 0, 0, r.w, r.h, s);
    this.drawHeader(ctx, L.pad, L.pad);

    ctx.textAlign = 'left';
    ctx.fillStyle = pass ? COLOR.ok : COLOR.accent;
    setFont(ctx, 28 * s, 'display');
    drawLines(ctx, L.title, L.pad, L.titleY - r.y, 34 * s);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.listY - r.y, r.w, L.listBottom - L.listY);
    ctx.clip();
    let y = L.listY - r.y;
    checks.forEach((c, i) => {
      y = this.drawCheck(ctx, c, results[i], L.pad, y, L.textW, true);
    });
    ctx.restore();

    this.drawButtons(ctx, r, 'result');
  }

  // 글 화면: 뒤의 3D 장면이 흐리게 비치는 바탕 위에 큰 글씨
  drawText(ctx, r) {
    const s = this.s;
    const t = this.textLayout;
    ctx.fillStyle = 'rgba(250, 238, 216, 0.74)'; // 공방 배경이 비쳐 보이게
    ctx.fillRect(0, 0, r.w, r.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = this.text.button ? COLOR.ink : COLOR.accent;
    setFont(ctx, t.titleSize, 'display');
    drawLines(ctx, t.title, r.w / 2, t.titleY, t.titleLH);
    ctx.fillStyle = COLOR.ink;
    setFont(ctx, t.lineSize, 'display');
    drawLines(ctx, t.line, r.w / 2, t.lineY, t.lineLH);
    if (this.text.line) {
      ctx.fillStyle = COLOR.sub;
      setFont(ctx, 19 * s, 'display');
      ctx.fillText('화면을 누르면 다음으로 넘어가요', r.w / 2, t.hintY);
    }
    this.drawButtons(ctx, r, 'text');
  }

  drawCountdown(ctx, r) {
    const s = this.s;
    ctx.fillStyle = 'rgba(45, 30, 20, 0.5)';
    ctx.fillRect(0, 0, r.w, r.h);
    const w = Math.min(r.w - 32 * s, 600 * s);
    const h = 210 * s;
    ctx.save();
    ctx.translate((r.w - w) / 2, (r.h - h) / 2);
    drawSlab(ctx, this.art, 'sand', 0, 0, w, h, s);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLOR.ink;
    setFont(ctx, 40 * s, 'display');
    ctx.fillText('계속 만들까요?', w / 2, 36 * s);
    ctx.fillStyle = COLOR.accent;
    setFont(ctx, 26 * s, 'display');
    ctx.fillText(`${this.countdown}초 뒤 처음으로 돌아가요`, w / 2, 98 * s);
    ctx.fillStyle = COLOR.sub;
    setFont(ctx, 19 * s, 'display');
    ctx.fillText('화면을 누르면 계속해요', w / 2, 146 * s);
    ctx.restore();
  }
}
