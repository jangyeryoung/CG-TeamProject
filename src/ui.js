import * as THREE from 'three';
import { setFont, wrapText, drawLines } from './text.js';
import { ZOOM_MIN, ZOOM_MAX } from './scene.js';
import { HEIGHT, R_MAX, RINGS, HOLE_SIZES, ringY, radiusAt } from './pottery.js';
import { PATTERN_KINDS } from './patterns.js';

// 화면 UI 도 3D 와 같은 WebGL 캔버스 하나에 그린다.
// 패널마다 2D 캔버스에 그린 그림을 텍스처로 올리고, 픽셀 단위 직교 카메라로 3D 장면 위에 덮는다.
// 내용이 바뀐 패널만 다시 그린다. 버튼 판정도 같은 캔버스의 포인터 좌표로 한다.

const COLOR = {
  panel: 'rgba(255, 250, 243, 0.94)',
  line: '#dcc7a8',
  ink: '#3b2a1e',
  sub: '#7d6652',
  accent: '#b4562c',
  accentDark: '#8e3f1d',
  button: '#fff7ec',
  pressed: '#efd9bd',
  ok: '#2e8a4a',
  bad: '#c43d2f',
  example: '#d9811a',
  clay: '#c07a50',
  card: '#fffdf9',
};

// 상태 항목이 바뀌면 다시 그릴 패널
const DEPENDS = {
  tool: ['toolbar', 'options'],
  holeSize: ['options'],
  patternKind: ['options'],
  zoom: ['options'],
  canUndo: ['toolbar'],
  goal: ['goal', 'chart'],
  goalIndex: ['goal'],
  goalCount: ['goal'],
  checks: ['goal'],
  radii: ['chart'],
  holes: ['chart'],
  guide: ['chart'],
  hint: ['hint'],
};

const HEADER_H = 36; // 목표·결과 패널 머리(예시 배지 + 레벨) 높이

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
    ctx.stroke();
    const y = cy + size * 0.02;
    const x = size * 0.48;
    arrowHead(ctx, cx - x, y, Math.PI, size * 0.13);
    arrowHead(ctx, cx + x, y, 0, size * 0.13);
  },
  hole(ctx, cx, cy, size) {
    potPath(ctx, cx, cy, size);
    ctx.stroke();
    for (const dx of [-0.13, 0.13]) {
      ctx.beginPath();
      ctx.arc(cx + dx * size, cy - size * 0.02, size * 0.065, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  undo(ctx, cx, cy, size) {
    arcArrow(ctx, cx, cy, size * 0.3, 0.2 * Math.PI, -1.1 * Math.PI, size);
  },
  reset(ctx, cx, cy, size) {
    arcArrow(ctx, cx, cy, size * 0.3, -0.4 * Math.PI, 1.35 * Math.PI, size);
  },
  pattern(ctx, cx, cy, size) {
    potPath(ctx, cx, cy, size);
    ctx.stroke();
    ctx.beginPath();
    for (const dx of [-0.13, 0, 0.13]) {
      ctx.moveTo(cx + (dx - 0.045) * size, cy + size * 0.08);
      ctx.lineTo(cx + (dx + 0.045) * size, cy - size * 0.08);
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
      holeSize: 'medium',
      patternKind: 'free',
      zoom: 1,
      canUndo: false,
      goal: null,
      goalIndex: 0,
      goalCount: 1,
      checks: [],
      radii: null,
      guide: null,
      holes: [],
      hint: { title: '', text: '', sub: '' },
    };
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
      options: P(1, (c, r) => this.drawOptions(c, r)),
      goal: P(1, (c, r) => this.drawGoal(c, r)),
      chart: P(2, (c, r) => this.drawChart(c, r)),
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
    // 도구(구멍 크기 버튼 표시)와 목표(글 길이)는 배치를 바꾼다.
    if (this.W && ('tool' in patch || 'goal' in patch || 'hint' in patch)) this.layout(this.W, this.H, this.dpr);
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
      for (const p of ['toolbar', 'options', 'goal', 'chart', 'hint', 'nav', 'result']) this.panels[p].place(null, dpr);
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
    let goal;
    let area;
    if (portrait) {
      const gh = Math.round(H * 0.38);
      goal = { x: left, y: H - m - gh, w: W - left - m, h: gh };
      area = { x: left, y: m, w: W - left - m, h: goal.y - 2 * m };
    } else {
      goal = { x: W - m - S(340), y: m, w: S(340), h: H - 2 * m };
      area = { x: left, y: m, w: goal.x - left - m, h: H - 2 * m };
    }

    if (this.result) {
      for (const p of ['toolbar', 'options', 'goal', 'chart', 'hint', 'nav']) this.panels[p].place(null, dpr);
      this.layoutResult(goal, S);
      this.panels.result.place(goal, dpr);
      this.toastAnchor = { cx: area.x + area.w / 2, bottom: area.y + area.h, maxW: area.w };
      this.placeToast();
      this.free = area;
      return this.free;
    }
    this.panels.result.place(null, dpr);

    // 상단 안내
    const hintW = Math.min(area.w, S(640));
    const hintPad = S(14);
    setFont(measureCtx, S(17), 500);
    this.hintLines = wrapText(measureCtx, this.state.hint.text, hintW - 2 * hintPad);
    setFont(measureCtx, S(14), 500);
    this.hintSubLines = wrapText(measureCtx, this.state.hint.sub, hintW - 2 * hintPad);
    const hint = {
      x: Math.round(area.x + (area.w - hintW) / 2),
      y: area.y,
      w: hintW,
      h: hintPad * 2 + S(26) + this.hintLines.length * S(24) + this.hintSubLines.length * S(20),
    };

    // 하단 회전 버튼
    const nb = S(68);
    const gap = S(28);
    const nav = { x: Math.round(area.x + area.w / 2 - nb - gap / 2), y: area.y + area.h - nb, w: nb * 2 + gap, h: nb };
    this.addButton('rotate:left', 'nav', { x: nav.x, y: nav.y, w: nb, h: nb }, { icon: 'left', round: true });
    this.addButton('rotate:right', 'nav', { x: nav.x + nb + gap, y: nav.y, w: nb, h: nb }, { icon: 'right', round: true });
    this.toastAnchor = { cx: area.x + area.w / 2, bottom: nav.y - m, maxW: area.w };

    this.free = { x: area.x, y: hint.y + hint.h, w: area.w, h: nav.y - (hint.y + hint.h) };

    this.layoutToolbar(tool, S);
    const options = this.layoutOptions(tool, optW, S, m);
    this.layoutGoal(goal, S, portrait);
    this.panels.toolbar.place(tool, dpr);
    this.panels.options.place(options, dpr);
    this.panels.goal.place(goal, dpr);
    this.panels.chart.place(this.chartRect, dpr);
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
    let y = r.y + pad + S(30);
    this.toolY = {};
    for (const [id, label, icon] of [
      ['tool:shape', '모양', 'shape'],
      ['tool:hole', '구멍', 'hole'],
      ['tool:pattern', '무늬', 'pattern'],
      ['tool:zoom', '확대·축소', 'zoom'],
    ]) {
      this.addButton(id, 'toolbar', { x, y, w, h: S(96) }, { label, icon });
      this.toolY[id] = y;
      y += S(96) + S(12);
    }
    const bh = S(76);
    const by = r.y + r.h - pad - bh;
    this.addButton('reset', 'toolbar', { x, y: by, w, h: bh }, { label: '처음부터', icon: 'reset' });
    this.addButton('undo', 'toolbar', { x, y: by - bh - S(12), w, h: bh }, { label: '되돌리기', icon: 'undo' });
  }

  // 선택한 도구 오른쪽에 붙는 옵션 패널(하위 탭). 옵션이 없는 도구는 null.
  layoutOptions(tool, w, S, m) {
    const kind = this.state.tool;
    this.slider = null;
    if (kind !== 'hole' && kind !== 'pattern' && kind !== 'zoom') return null;
    const pad = S(12);
    const items = kind === 'hole' ? HOLE_SIZES : PATTERN_KINDS;
    const h = kind === 'zoom' ? S(340) : S(34) + Object.keys(items).length * S(66) + S(4);
    const y = Math.max(tool.y, Math.min(this.toolY[`tool:${kind}`], this.H - m - h));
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

  layoutGoal(r, S, portrait) {
    const { goal } = this.state;
    const pad = S(18);
    const hb = S(HEADER_H);
    const chartW = portrait ? Math.min(S(240), Math.round(r.w * 0.42)) : r.w - 2 * pad;
    const textX = r.x + pad;
    const textW = portrait ? r.w - 3 * pad - chartW : r.w - 2 * pad;

    const g = { pad, textX, textW, s: S };
    let y = r.y + pad + hb + S(12);
    g.titleY = y;
    setFont(measureCtx, S(24), 700);
    g.title = wrapText(measureCtx, goal?.title ?? '', textW);
    y += g.title.length * S(31) + S(4);
    g.noteY = y;
    setFont(measureCtx, S(14), 600);
    g.note = goal?.example ? wrapText(measureCtx, '※ 실제 유물 기준이 아닌 동작 확인용 예시 목표예요.', textW) : [];
    y += g.note.length * S(20) + S(8);
    g.descY = y;
    setFont(measureCtx, S(16), 400);
    g.desc = wrapText(measureCtx, goal?.description ?? '', textW);
    y += g.desc.length * S(23) + S(12);

    const sh = S(72);
    const submit = portrait
      ? { x: r.x + r.w - pad - chartW, y: r.y + r.h - pad - sh, w: chartW, h: sh }
      : { x: textX, y: r.y + r.h - pad - sh, w: textW, h: sh };
    this.addButton('submit', 'goal', submit, { label: '제출하기', primary: true });
    if (portrait) {
      const top = r.y + pad + hb + S(12);
      this.chartRect = { x: submit.x, y: top, w: chartW, h: submit.y - S(12) - top };
    } else {
      this.chartRect = { x: textX, y, w: chartW, h: S(170) };
      y += this.chartRect.h + S(14);
    }
    g.listY = y;
    g.listBottom = portrait ? r.y + r.h - pad : submit.y - S(10);
    this.goalLayout = g;
  }

  // 결과창: 머리, 제목, 조건 체크리스트(넘치면 잘림), 아래에 재시작·다음 레벨 버튼
  layoutResult(r, S) {
    const pad = S(18);
    const bh = S(72);
    const by = r.y + r.h - pad - bh;
    const bw = Math.round((r.w - 2 * pad - S(12)) / 2);
    this.addButton('result:restart', 'result', { x: r.x + pad, y: by, w: bw, h: bh }, { label: '처음부터 다시' });
    this.addButton('result:next', 'result', { x: r.x + r.w - pad - bw, y: by, w: bw, h: bh }, { label: this.state.goalIndex + 1 >= this.state.goalCount ? '마치기' : '다음 레벨', primary: true });
    const textW = r.w - 2 * pad;
    const titleY = r.y + pad + S(HEADER_H) + S(12);
    setFont(measureCtx, S(26), 800);
    const title = wrapText(measureCtx, this.result.pass ? '성공! 멋진 토기예요' : '아쉬워요! 다시 만들어 볼까요?', textW);
    const listY = titleY + title.length * S(34) + S(12);
    this.resultLayout = { pad, textW, title, titleY, listY, listBottom: by - S(10) };
  }

  // 시작화면: 큰 제목 + 시작하기. 나머지: 작은 제목 + 대사 한 줄 + 오른쪽 아래 건너뛰기.
  layoutText(r, S, m) {
    const { title, line, button, skip } = this.text;
    const textW = Math.min(r.w - 2 * S(48), S(960));
    const t = { titleSize: S(button ? 64 : 26), titleLH: S(button ? 82 : 36), lineSize: S(40), lineLH: S(58) };
    setFont(measureCtx, t.titleSize, 800);
    t.title = wrapText(measureCtx, title, textW);
    setFont(measureCtx, t.lineSize, 700);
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
    setFont(measureCtx, S(17), 600);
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
    if (b.id === 'result:next') return this.result.pass; // 실패하면 보이되 누를 수 없다.
    return true;
  }

  isSelected(b) {
    const { tool, holeSize, patternKind } = this.state;
    return b.id === `tool:${tool}` || b.id === `size:${holeSize}` || b.id === `pattern:${patternKind}`;
  }

  buttonAt(x, y) {
    return this.buttons.find((b) => inside(b, x, y)) ?? null;
  }

  // UI 가 차지하는 곳인지(도자기 편집으로 넘기지 않을 곳). 결과창·글 화면에서는 화면 전체.
  covers(x, y) {
    if (this.text || this.result) return true;
    if (this.buttonAt(x, y)) return true;
    return ['toolbar', 'options', 'goal', 'hint'].some((p) => this.panels[p].rect && inside(this.panels[p].rect, x, y));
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
  drawPanelBg(ctx, r, radius) {
    roundRect(ctx, 1, 1, r.w - 2, r.h - 2, radius);
    ctx.fillStyle = COLOR.panel;
    ctx.fill();
    ctx.strokeStyle = COLOR.line;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  drawButtons(ctx, r, panel) {
    for (const b of this.buttons) if (b.panel === panel && !b.slider) this.drawButton(ctx, b, r);
  }

  drawButton(ctx, b, origin) {
    const s = this.s;
    const x = b.x - origin.x;
    const y = b.y - origin.y;
    const enabled = this.isEnabled(b);
    const selected = this.isSelected(b);
    const pressed = this.pressed === b;
    ctx.save();
    if (!enabled) ctx.globalAlpha = 0.35;
    const filled = selected || b.primary;
    roundRect(ctx, x, y, b.w, b.h, b.round ? b.w / 2 : 14 * s);
    ctx.fillStyle = filled ? (pressed ? COLOR.accentDark : COLOR.accent) : pressed ? COLOR.pressed : COLOR.button;
    ctx.fill();
    ctx.lineWidth = selected ? 4 * s : 2 * s;
    ctx.strokeStyle = filled ? COLOR.accentDark : COLOR.line;
    ctx.stroke();

    const fg = filled ? '#ffffff' : COLOR.ink;
    ctx.fillStyle = fg;
    ctx.strokeStyle = fg;
    ctx.lineWidth = 3 * s;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.textAlign = 'center';
    const tall = b.h >= 90 * s;
    if (b.icon && b.label && tall) {
      ICONS[b.icon](ctx, x + b.w / 2, y + b.h * 0.4, b.h * 0.5);
      setFont(ctx, 19 * s, 700);
      ctx.fillText(b.label, x + b.w / 2, y + b.h * 0.72);
    } else if (b.icon && b.label) {
      ICONS[b.icon](ctx, x + b.w / 2, y + b.h * 0.36, b.h * 0.5);
      setFont(ctx, 15 * s, 700);
      ctx.fillText(b.label, x + b.w / 2, y + b.h * 0.64);
    } else if (b.icon) {
      ICONS[b.icon](ctx, x + b.w / 2, y + b.h / 2, b.h * 0.8);
    } else if (b.dot || b.swatch) {
      if (b.swatch) SWATCHES[b.swatch](ctx, x + 26 * s, y + b.h / 2, s);
      else {
        ctx.beginPath();
        ctx.arc(x + 26 * s, y + b.h / 2, b.dot * 150 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      setFont(ctx, 17 * s, 700);
      ctx.textAlign = 'left';
      ctx.fillText(b.label, x + 48 * s, y + b.h / 2 - 10 * s);
    } else {
      setFont(ctx, (b.big ? 36 : b.primary ? 22 : 19) * s, 800);
      ctx.fillText(b.label, x + b.w / 2, y + b.h / 2 - (b.big ? 21 : b.primary ? 13 : 11) * s);
    }
    ctx.restore();
  }

  drawToolbar(ctx, r) {
    const s = this.s;
    this.drawPanelBg(ctx, r, 20 * s);
    ctx.fillStyle = COLOR.sub;
    ctx.textAlign = 'center';
    setFont(ctx, 15 * s, 700);
    ctx.fillText('도구', r.w / 2, 14 * s);
    this.drawButtons(ctx, r, 'toolbar');
  }

  drawOptions(ctx, r) {
    const s = this.s;
    this.drawPanelBg(ctx, r, 20 * s);
    ctx.fillStyle = COLOR.sub;
    ctx.textAlign = 'center';
    setFont(ctx, 15 * s, 700);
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
    setFont(ctx, 26 * s, 800);
    ctx.fillText(`${this.state.zoom.toFixed(1)}배`, r.w / 2, 30 * s);
    ctx.fillStyle = COLOR.sub;
    setFont(ctx, 15 * s, 700);
    ctx.fillText('크게', r.w / 2, t - 36 * s);
    ctx.fillText('작게', r.w / 2, bt + 28 * s);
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
    ctx.beginPath();
    ctx.arc(x, ty, 20 * s, 0, Math.PI * 2);
    ctx.fillStyle = this.pressed?.slider ? COLOR.accentDark : COLOR.accent;
    ctx.fill();
    ctx.lineWidth = 4 * s;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }

  drawHint(ctx, r) {
    const s = this.s;
    const pad = 14 * s;
    this.drawPanelBg(ctx, r, 18 * s);
    ctx.textAlign = 'left';
    ctx.fillStyle = COLOR.accent;
    setFont(ctx, 19 * s, 800);
    ctx.fillText(this.state.hint.title, pad, pad);
    ctx.fillStyle = COLOR.ink;
    setFont(ctx, 17 * s, 500);
    let y = drawLines(ctx, this.hintLines, pad, pad + 26 * s, 24 * s);
    ctx.fillStyle = COLOR.sub;
    setFont(ctx, 14 * s, 500);
    drawLines(ctx, this.hintSubLines, pad, y, 20 * s);
  }

  // 패널 머리: 예시 배지 + '레벨 n / 3 · 이름' (x, y 는 패널 기준)
  drawHeader(ctx, x, y) {
    const s = this.s;
    const { goal, goalIndex, goalCount } = this.state;
    const cy = y + (HEADER_H * s) / 2;
    if (goal?.example) {
      setFont(ctx, 15 * s, 800);
      const label = '예시 목표';
      const w = ctx.measureText(label).width + 24 * s;
      roundRect(ctx, x, cy - 15 * s, w, 30 * s, 15 * s);
      ctx.fillStyle = COLOR.example;
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText(label, x + w / 2, cy - 9 * s);
      x += w + 10 * s;
    }
    ctx.fillStyle = COLOR.sub;
    ctx.textAlign = 'left';
    setFont(ctx, 16 * s, 700);
    ctx.fillText(`레벨 ${goalIndex + 1} / ${goalCount} · ${goal?.name ?? ''}`, x, cy - 9 * s);
  }

  // 조건 한 줄: 상태 표시(✓ 통과, ✗ 실패, 빈 원 = 아직/판단 안 함) + 이름·기준, 실패면 아래에 고칠 방향.
  // 다음 항목의 y 를 돌려준다.
  drawCheck(ctx, c, res, x, y, w) {
    const s = this.s;
    const status = res?.ok;
    const ix = x + 11 * s;
    const iy = y + 11 * s;
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.arc(ix, iy, 10 * s, 0, Math.PI * 2);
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
    // 이름과 기준을 한 줄에 쓰고, 넘치면 기준을 다음 줄로 내린다.
    const tx = x + 30 * s;
    const tw = w - 30 * s;
    ctx.textAlign = 'left';
    ctx.fillStyle = COLOR.ink;
    setFont(ctx, 16 * s, 700);
    ctx.fillText(c.label, tx, y + 1 * s);
    const labelW = ctx.measureText(c.label).width + 8 * s;
    ctx.fillStyle = COLOR.sub;
    setFont(ctx, 14 * s, 500);
    if (labelW + ctx.measureText(c.detail).width <= tw) {
      ctx.fillText(c.detail, tx + labelW, y + 3 * s);
      y += 32 * s;
    } else {
      y = drawLines(ctx, wrapText(ctx, c.detail, tw), tx, y + 22 * s, 18 * s) + 8 * s;
    }
    if (status === false) {
      ctx.fillStyle = COLOR.bad;
      setFont(ctx, 15 * s, 600);
      y = drawLines(ctx, wrapText(ctx, res.hint, tw), tx, y - 4 * s, 21 * s) + 10 * s;
    }
    return y;
  }

  drawGoal(ctx, r) {
    const s = this.s;
    const g = this.goalLayout;
    const { checks } = this.state;
    const ox = r.x;
    const oy = r.y;
    this.drawPanelBg(ctx, r, 20 * s);
    this.drawHeader(ctx, g.pad, g.pad);

    ctx.textAlign = 'left';
    ctx.fillStyle = COLOR.ink;
    setFont(ctx, 24 * s, 700);
    drawLines(ctx, g.title, g.textX - ox, g.titleY - oy, g.s(31));
    ctx.fillStyle = COLOR.example;
    setFont(ctx, 14 * s, 600);
    drawLines(ctx, g.note, g.textX - ox, g.noteY - oy, g.s(20));
    ctx.fillStyle = COLOR.ink;
    setFont(ctx, 16 * s, 400);
    drawLines(ctx, g.desc, g.textX - ox, g.descY - oy, g.s(23));

    // 조건 목록
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, g.listY - oy, r.w, g.listBottom - g.listY);
    ctx.clip();
    let y = g.listY - oy;
    ctx.fillStyle = COLOR.sub;
    setFont(ctx, 15 * s, 800);
    ctx.fillText('만들어야 할 조건', g.textX - ox, y);
    y += 26 * s;
    for (const c of checks) y = this.drawCheck(ctx, c, null, g.textX - ox, y, g.textW);
    ctx.restore();

    this.drawButtons(ctx, r, 'goal');
  }

  // 목표 모양(점선)과 지금 모양(색)을 옆에서 본 단면으로 비교한다.
  drawChart(ctx, r) {
    const s = this.s;
    const { radii, guide, holes, goal } = this.state;
    roundRect(ctx, 1, 1, r.w - 2, r.h - 2, 14 * s);
    ctx.fillStyle = COLOR.card;
    ctx.fill();
    ctx.strokeStyle = COLOR.line;
    ctx.lineWidth = 1.5;
    ctx.stroke();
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

    const outline = (arr) => {
      ctx.beginPath();
      for (let i = 0; i < RINGS; i++) ctx.lineTo(cx + arr[i] * sc, Y(ringY(i)));
      for (let i = RINGS - 1; i >= 0; i--) ctx.lineTo(cx - arr[i] * sc, Y(ringY(i)));
      ctx.closePath();
    };
    outline(radii);
    ctx.fillStyle = 'rgba(192, 122, 80, 0.55)';
    ctx.fill();
    ctx.strokeStyle = COLOR.clay;
    ctx.lineWidth = 2 * s;
    ctx.stroke();
    outline(guide);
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
    roundRect(ctx, 0, 0, r.w, r.h, r.h / 2 > 30 * s ? 18 * s : r.h / 2);
    ctx.fillStyle = 'rgba(45, 30, 20, 0.92)';
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    setFont(ctx, 17 * s, 600);
    drawLines(ctx, this.toastLines, r.w / 2, 14 * s, 24 * s);
  }

  drawResult(ctx, r) {
    const s = this.s;
    const L = this.resultLayout;
    const { pass, checks, results } = this.result;
    this.drawPanelBg(ctx, r, 20 * s);
    this.drawHeader(ctx, L.pad, L.pad);

    ctx.textAlign = 'left';
    ctx.fillStyle = pass ? COLOR.ok : COLOR.accent;
    setFont(ctx, 26 * s, 800);
    drawLines(ctx, L.title, L.pad, L.titleY - r.y, 34 * s);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.listY - r.y, r.w, L.listBottom - L.listY);
    ctx.clip();
    let y = L.listY - r.y;
    checks.forEach((c, i) => {
      y = this.drawCheck(ctx, c, results[i], L.pad, y, L.textW);
    });
    ctx.restore();

    this.drawButtons(ctx, r, 'result');
  }

  // 글 화면: 뒤의 3D 장면이 흐리게 비치는 바탕 위에 큰 글씨
  drawText(ctx, r) {
    const s = this.s;
    const t = this.textLayout;
    ctx.fillStyle = 'rgba(255, 250, 243, 0.9)';
    ctx.fillRect(0, 0, r.w, r.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = this.text.button ? COLOR.ink : COLOR.accent;
    setFont(ctx, t.titleSize, 800);
    drawLines(ctx, t.title, r.w / 2, t.titleY, t.titleLH);
    ctx.fillStyle = COLOR.ink;
    setFont(ctx, t.lineSize, 700);
    drawLines(ctx, t.line, r.w / 2, t.lineY, t.lineLH);
    if (this.text.line) {
      ctx.fillStyle = COLOR.sub;
      setFont(ctx, 18 * s, 600);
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
    this.drawPanelBg(ctx, { w, h }, 24 * s);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLOR.ink;
    setFont(ctx, 38 * s, 800);
    ctx.fillText('계속 만들까요?', w / 2, 36 * s);
    ctx.fillStyle = COLOR.accent;
    setFont(ctx, 24 * s, 700);
    ctx.fillText(`${this.countdown}초 뒤 처음으로 돌아가요`, w / 2, 98 * s);
    ctx.fillStyle = COLOR.sub;
    setFont(ctx, 18 * s, 600);
    ctx.fillText('화면을 누르면 계속해요', w / 2, 146 * s);
    ctx.restore();
  }
}
