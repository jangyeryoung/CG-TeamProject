import * as THREE from 'three';
import { setFont } from './text.js';
import { ZOOM_MIN, ZOOM_MAX } from '../render/scene.js';
import { RINGS } from '../core/pottery.js';
import { drawSlab, loadWorkshopArt } from './workshop-art.js';
import { COLOR, LEDGE, Panel, ICONS, SWATCHES, inside, roundRect } from './base.js';
import { makeScreen } from './make-screen.js';
import { hintPanel } from './hint-panel.js';
import { firePanel } from './fire-panel.js';
import { resultScreen } from './result-screen.js';
import { textScreen } from './text-screen.js';
import { prepScreen } from './prep-screen.js';
import { overlays } from './overlay.js';
import { onCharacterLoad } from './speech.js';
import { MAKE_TALK_MS } from '../core/goals.js';

// 화면 UI 도 3D 와 같은 WebGL 캔버스 하나에 그린다.
// 패널마다 2D 캔버스에 그린 그림을 텍스처로 올리고, 픽셀 단위 직교 카메라로 3D 장면 위에 덮는다.
// 내용이 바뀐 패널만 다시 그린다. 버튼 판정도 같은 캔버스의 포인터 좌표로 한다.
// 이 파일은 상태·배치 순서·입력·버튼 그리기를 맡고, 화면마다의 배치와 그림은 화면별 모듈에 있다.
// 화면별 모듈(make-screen·hint-panel·fire-panel·result-screen·text-screen·prep-screen·overlay)은 메서드 묶음을 내보내고, 맨 아래에서 CanvasUI 에 섞어 넣는다.

// 상태 항목이 바뀌면 다시 그릴 패널
const DEPENDS = {
  muted: ['mute'],
  tool: ['toolbar', 'options'],
  stepIndex: ['title'],
  stepCount: ['title'],
  holeSize: ['options'],
  part: ['parts'],
  patternKind: ['options'],
  zoom: ['options'],
  canUndo: ['edit'],
  goal: ['goal', 'chart'],
  checks: ['goal'],
  live: ['goal'],
  radii: ['chart'],
  built: ['chart', 'stack', 'gauge'],
  maxBuilt: ['chart', 'stack', 'gauge'],
  holes: ['chart'],
  fillReady: ['options'],
  guide: ['chart'],
  hint: ['title'],
  phase: ['toolbar', 'stack', 'submit', 'gauge', 'edit'],
  tools: ['toolbar'],
  lastPhase: ['submit'],
  fire: ['gauge'],
};

// 제작 화면에만 있는 패널(결과창·글 화면에서는 숨긴다)
const MAKE_PANELS = ['toolbar', 'options', 'title', 'edit', 'nav', 'gauge', 'hintBtn', 'goal', 'chart', 'stack', 'submit', 'parts'];
// 재료 준비 화면에만 있는 패널('다음' 버튼은 제작 화면의 submit 패널을 함께 쓴다)
const PREP_PANELS = ['prepCard', 'prepGauge', 'prepDev'];

export class CanvasUI {
  constructor(onAction) {
    this.onAction = onAction;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(0, 1, 0, -1, -10, 10);
    this.state = {
      tool: 'shape',
      phase: 'shape', // 제작 단계 'shape' | 'smooth' | 'decorate' | 'join' | 'fire'
      tools: ['shape', 'zoom'], // 지금 단계에서 보이는 도구
      lastPhase: false, // 마지막 단계면 오른쪽 아래 버튼이 '완성하기'
      stepIndex: 0, // 지금 단계가 몇 번째인지(안내 카드의 단계 표시)
      stepCount: 1,
      holeSize: 'medium',
      patternKind: 'free',
      part: 0, // 레벨 3 모양 단계에서 빚는 부분
      partNames: null, // 부분 이름들(부분이 있는 레벨만). 모양 단계에 위쪽 가운데 부분 고르기 버튼이 생긴다.
      zoom: 1,
      fillReady: false, // 구멍 채우기 버튼이 깜빡이는 중인지
      canUndo: false,
      goal: null,
      checks: [],
      live: null, // 지금 모양으로 계산한 판정 { pass, results } — 힌트의 체크 표시
      hintOpen: false,
      muted: false,
      radii: null,
      built: RINGS, // 쌓은 고리 수
      maxBuilt: RINGS, // 쌓을 수 있는 고리 수(레벨 3 의 부분은 더 적다)
      guide: null,
      holes: [],
      hint: { title: '', text: '' }, // 안내 카드의 제목과 할 일 한 문장
      fire: null, // 굽기 단계의 { heat, baked } — 아래 가운데 불 세기 막대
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
    this.prep = null; // 재료 준비 화면 { step, key, title, text, doneText, done, value, dev } (prep-screen.js)
    this.fade = null; // 장면 전환 가림막 { start, change } (overlay.js)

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
      gauge: P(2, (c, r) => this.drawGauge(c, r)),
      edit: P(1, (c, r) => this.drawButtons(c, r, 'edit')),
      title: P(1, (c, r) => this.drawMakeCard(c, r)),
      nav: P(1, (c, r) => this.drawButtons(c, r, 'nav')),
      result: P(1, (c, r) => this.drawResult(c, r)),
      resultTalk: P(2, (c, r) => this.drawResultTalk(c, r)), // 결과창 왼쪽의 무진과 말풍선(result-screen.js)
      toast: P(3, (c, r) => this.drawToast(c, r)),
      text: P(4, (c, r) => this.drawText(c, r)),
      countdown: P(5, (c, r) => this.drawCountdown(c, r)),
      mute: P(5, (c, r) => this.drawButtons(c, r, 'mute')),
      prepCard: P(1, (c, r) => this.drawPrepCard(c, r)),
      prepGauge: P(1, (c, r) => this.drawPrepGauge(c, r)),
      prepDev: P(1, (c, r) => this.drawButtons(c, r, 'prepDev')),
      fade: P(6, (c, r) => this.drawFade(c, r)),
    };
    // 캐릭터 그림(speech.js)이 늦게 불러와지면 말풍선 화면을 다시 그린다.
    onCharacterLoad(() => {
      this.panels.text.dirty = true;
      this.panels.resultTalk.dirty = true;
    });
  }

  // ── 상태 반영 ─────────────────────────────────────────────────
  update(patch) {
    // 제작 단계가 바뀌면 안내 카드에서 캐릭터의 말(goals.js MAKE_TALK)을 처음부터 시작한다(재료 준비는 prep-screen.js showPrep).
    // 같은 단계 안에서 손님이 직접 도구를 바꾸면 말을 끝내고 그 도구의 조작 안내를 바로 보여 준다.
    const now = performance.now();
    if ('phase' in patch) {
      this.talkStart = now;
      this.talkIndex = 0;
    } else if ('tool' in patch && patch.tool !== this.state.tool && now - (this.talkStart ?? 0) > 300) {
      this.talkStart = null;
      this.talkIndex = Infinity;
    }
    Object.assign(this.state, patch);
    for (const key of Object.keys(patch)) for (const p of DEPENDS[key] ?? []) this.panels[p].dirty = true;
    // 도구(옵션 패널), 목표·조건(힌트 드롭다운 높이), 힌트 펼침은 배치를 바꾼다.
    if (this.W && ['tool', 'phase', 'tools', 'lastPhase', 'goal', 'checks', 'hint', 'hintOpen', 'partNames', 'muted'].some((k) => k in patch)) this.layout(this.W, this.H, this.dpr);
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
  // 대사에 말하는 사람이 있으면 캐릭터와 말풍선으로 보여 준다(text-screen.js). 부른 쪽에서 layout 을 다시 맞춘다.
  showText(text) {
    this.text = text;
    this.pressed = null;
  }

  hideText() {
    this.text = null;
    this.pressed = null;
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
    this.placeFade();
    this.panels.resultTalk.place(null, dpr); // 결과창에서만 layoutResult 가 다시 놓는다
    // 오른쪽 위 음소거 버튼(모든 화면 공통)
    const mute = { x: W - m - S(76), y: m, w: S(76), h: S(76) };
    this.addButton('sound:toggle', 'mute', mute, { icon: this.state.muted ? 'mute' : 'sound' });
    this.panels.mute.place(mute, dpr);

    if (this.text) {
      for (const p of [...MAKE_PANELS, ...PREP_PANELS, 'result']) this.panels[p].place(null, dpr);
      this.toastAnchor = null;
      this.placeToast();
      this.free = { x: 0, y: 0, w: W, h: H };
      this.layoutText(this.free, S, m);
      this.panels.text.place(this.free, dpr);
      return this.free;
    }
    this.panels.text.place(null, dpr);
    if (this.prep) {
      for (const p of [...MAKE_PANELS, 'result']) this.panels[p].place(null, dpr);
      this.layoutPrep(S, m);
      this.placeToast();
      return this.free;
    }
    for (const p of PREP_PANELS) this.panels[p].place(null, dpr);
    if (this.result) {
      for (const p of MAKE_PANELS) this.panels[p].place(null, dpr);
      this.layoutResult(S, m);
    } else {
      this.panels.result.place(null, dpr);
      this.layoutMake(S, m);
    }
    this.placeToast();
    return this.free;
  }

  addButton(id, panel, rect, opts = {}) {
    this.buttons.push({ id, panel, ...rect, ...opts });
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
    if (this.text || this.result || this.fade) return true;
    if (this.buttonAt(x, y)) return true;
    return ['toolbar', 'options', 'title', 'gauge', 'hintBtn', 'goal', 'stack', 'submit', 'parts', 'prepCard', 'prepGauge'].some((p) => this.panels[p].rect && inside(this.panels[p].rect, x, y));
  }

  pointerDown(x, y) {
    if (!this.covers(x, y)) return false;
    if (this.fade) return true; // 장면이 바뀌는 동안에는 아무것도 누르지 않는다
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
    if (this.talkStart != null) {
      const i = Math.floor((now - this.talkStart) / MAKE_TALK_MS);
      if (i !== this.talkIndex) {
        this.talkIndex = i;
        this.panels.title.dirty = true;
        this.panels.prepCard.dirty = true;
      }
      if (i >= (this.cardTalk?.length ?? 0)) this.talkStart = null; // 다 말했으면 조작 안내로 둔다
    }
    this.fadeToast(now);
    this.stepFade(now);
    if (this.state.fillReady) this.panels.options.dirty = true; // 깜빡임을 위해 매 프레임 다시 그린다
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
    
    // 구멍을 3개 이상 뚫었을 때 '채우기' 버튼 가장자리가 주황색으로 깜빡인다(채울 자리가 남아 있는 동안).
    if (b.id === 'hole:fill' && this.state.fillReady && enabled) {
      const t = (Math.sin(performance.now() / 200) + 1) / 2; // 0~1을 오가는 값
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.65 * t;
      ctx.strokeStyle = COLOR.accent;
      ctx.lineWidth = (3 + 3 * t) * s;
      roundRect(ctx, x + 2 * s, y + 2 * s, b.w - 4 * s, b.h - 4 * s, 14 * s);
      ctx.stroke();
      ctx.restore();
    }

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
}

Object.assign(CanvasUI.prototype, makeScreen, hintPanel, firePanel, resultScreen, textScreen, prepScreen, overlays);
