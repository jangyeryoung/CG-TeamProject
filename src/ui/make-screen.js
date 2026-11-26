import { setFont, wrapText } from './text.js';
import { ZOOM_MIN, ZOOM_MAX } from '../render/scene.js';
import { HOLE_SIZES, BASE_RINGS } from '../core/pottery.js';
import { drawSlab } from './workshop-art.js';
import { PATTERN_KINDS } from '../core/patterns.js';
import { COLOR, LEDGE, measureCtx } from './base.js';
import { MAKE_TALK, MAKE_TALK_PARTS } from '../core/goals.js';
import { TALK_CARD } from './prep-screen.js';

// 제작 화면. 재료 준비 화면(prep-screen.js)과 같은 짜임이다: 위 가운데 안내 카드(몇 번째 단계인지 + 할 일 한 문장),
// 아래 가운데 그 단계의 진행 표시(양옆에 돌려 보기 버튼), 오른쪽 아래 다음 단계.
// 제작에만 있는 것: 왼쪽 위 도구 고르기(+옵션), 왼쪽 아래 되돌리기, 오른쪽 위 힌트(목표 모양·조건), 모양 단계의 쌓기.
// CanvasUI 에 섞어 넣는 메서드 묶음이라 this 는 CanvasUI 다(canvas-ui.js 참고).

// 도구 버튼의 이름과 아이콘. 어떤 도구가 보일지는 제작 단계가 정한다(state.tools).
const TOOL_INFO = {
  shape: ['모양', 'shape'],
  smooth: ['다듬기', 'smooth'],
  join: ['붙이기', 'join'],
  fire: ['굽기', 'fire'],
  hole: ['구멍', 'hole'],
  pattern: ['무늬', 'pattern'],
  zoom: ['크게 보기', 'zoom'],
};

const SIDE_W = 200; // 오른쪽 아래 버튼(쌓기·다음 단계) 너비

export const makeScreen = {
  // 반환값 없이 this.free(도자기를 보여 줄 빈 영역)를 정한다.
  layoutMake(S, m) {
    const { W, H, dpr } = this;
    const { phase, hint, partNames, tools } = this.state;
    const shaping = phase === 'shape';
    const firing = phase === 'fire';

    // 위 가운데: 안내 카드. 양옆에 도구 고르기(+옵션)와 힌트 버튼 자리를 남긴다.
    const pad = S(16);
    const tp = S(10);
    const tw = S(104);
    const optW = S(150);
    const cw = Math.min(S(700), W - 2 * (m + tw + 2 * tp + S(8) + optW + m));
    // 카드는 캐릭터 말풍선이다: 왼쪽에 말하는 캐릭터 얼굴, 오른쪽에 이름(또는 도구 이름)과 말.
    // 단계 처음에는 캐릭터의 말(MAKE_TALK)이 차례로 나오고, 다 말하면 조작 방법(hint)이 남는다.
    // 바뀌어도 도자기가 흔들리지 않게 카드 높이는 둘 중 긴 쪽에 맞춘다.
    const textW = cw - 2 * pad - S(TALK_CARD.faceW) - S(14);
    setFont(measureCtx, S(TALK_CARD.font), TALK_CARD.weight);
    const wrap = (text) => wrapText(measureCtx, text, textW);
    const talkSet = partNames ? { ...MAKE_TALK, ...MAKE_TALK_PARTS } : MAKE_TALK; // 부분이 있는 레벨은 전용 대사로 덮어쓴다
    this.cardTalk = this.castTalk(talkSet[phase]).map((line) => ({ ...line, lines: wrap(line.text) }));
    this.cardLines = wrap(hint.text);
    const maxLines = Math.max(this.cardLines.length, ...this.cardTalk.map((t) => t.lines.length));
    const textH = S(TALK_CARD.nameH) + maxLines * S(TALK_CARD.lh);
    const card = { x: Math.round((W - cw) / 2), y: m, w: cw, h: pad + Math.max(S(TALK_CARD.faceW), textH) + pad + S(LEDGE) };
    let top = card.y + card.h;

    // 부분 고르기(제기형 토기): 카드 아래 가운데에 받침 기둥/접시 버튼. 버튼은 모양 단계에만 보이지만,
    // 자리는 레벨 내내 비워 두어 단계가 바뀌어도 도자기 위치가 흔들리지 않게 한다.
    if (partNames) {
      const bw = S(150);
      const bh = S(64);
      const gap = S(10);
      const p = S(8);
      const w = partNames.length * bw + (partNames.length - 1) * gap + 2 * p;
      const r = { x: Math.round((W - w) / 2), y: top + S(10), w, h: bh + 2 * p + S(LEDGE) };
      if (shaping) partNames.forEach((label, i) => this.addButton(`part:${i}`, 'parts', { x: r.x + p + i * (bw + gap), y: r.y + p, w: bw, h: bh }, { label }));
      this.panels.parts.place(shaping ? r : null, dpr);
      top = r.y + r.h;
    } else this.panels.parts.place(null, dpr);

    // 오른쪽 아래: 다음 단계(마지막 단계면 완성하기), 모양 단계에는 그 위에 쌓기.
    // 굽기 단계에는 버튼이 없다(다 구워지면 저절로 완성된다).
    const bh = S(72);
    const next = { x: W - m - S(SIDE_W), y: H - m - bh, w: S(SIDE_W), h: bh };
    const stack = { ...next, y: next.y - bh - S(12) };
    if (shaping) this.addButton('stack', 'stack', stack, { label: '쌓기', icon: 'stack' });
    const filling = this.state.tool === 'hole'; // 구멍 뚫기: 쌓기 자리에 '구멍 채우기' 버튼
    if (filling) this.addButton('hole:fill', 'stack', stack, { label: '구멍 채우기' });
    if (!firing) this.addButton('next', 'submit', next, { label: this.state.lastPhase ? '완성하기' : '다음 단계', icon: this.state.lastPhase ? 'submit' : 'next', primary: true });
    this.panels.stack.place(shaping || filling ? stack : null, dpr);
    this.panels.submit.place(firing ? null : next, dpr);

    // 왼쪽 아래: 되돌리기, 모양 단계에는 처음부터(빚은 것을 모두 버림)도. 굽기는 되돌릴 작업이 없다.
    const ew = S(96);
    const edit = { x: m, y: next.y, w: shaping ? 2 * ew + S(8) : ew, h: bh };
    if (!firing) this.addButton('undo', 'edit', { ...edit, w: ew }, { label: '되돌리기', icon: 'undo' });
    if (shaping) this.addButton('reset', 'edit', { ...edit, x: edit.x + ew + S(8), w: ew }, { label: '처음부터', icon: 'reset' });
    this.panels.edit.place(firing ? null : edit, dpr);

    // 아래 가운데: 진행 표시(모양 단계는 쌓은 높이, 굽기 단계는 불 세기)와 그 양옆의 돌려 보기 버튼.
    // 진행 표시가 없는 단계에는 돌려 보기 버튼 둘만 가운데에 둔다. 굽기 단계는 카메라가 고정이라 돌려 보기 버튼이 없다.
    const nb = S(68);
    const gap = S(12);
    const gauged = shaping || firing;
    const gh = (firing ? S(118) : S(72)) + S(LEDGE);
    const gw = gauged ? Math.min(S(firing ? 520 : 440), W - 2 * (m + next.w + m + nb + gap)) : S(4);
    const gauge = { x: Math.round((W - gw) / 2), y: H - m - gh, w: gw, h: gh };
    const nav = { x: gauge.x - gap - nb, y: H - m - nb, w: gw + 2 * (gap + nb), h: nb };
    if (!firing) {
      this.addButton('rotate:left', 'nav', { x: nav.x, y: nav.y, w: nb, h: nb }, { icon: 'left' });
      this.addButton('rotate:right', 'nav', { x: nav.x + nav.w - nb, y: nav.y, w: nb, h: nb }, { icon: 'right' });
    }
    this.panels.nav.place(firing ? null : nav, dpr);
    this.panels.gauge.place(gauged ? gauge : null, dpr);
    const bottom = gauged ? gauge.y : nav.y;
    this.toastAnchor = { cx: W / 2, bottom: bottom - m, maxW: W - 2 * m };
    this.free = { x: m, y: top, w: W - 2 * m, h: bottom - top };

    // 왼쪽 위: 도구 고르기와 맨 아래 힌트 버튼, 고른 도구의 옵션.
    // 크게 보기는 쓰지 않는다(state.tools 에는 남아 있어도 여기서 뺀다). 굽기 단계는 힌트 버튼만 둔다.
    const th = S(92);
    const listed = firing ? [] : tools.filter((t) => t !== 'zoom');
    const dock = { x: m, y: m, w: tw + 2 * tp, h: tp + (listed.length + 1) * (th + tp) + S(LEDGE) };
    this.toolY = {};
    listed.forEach((tool, i) => {
      const [label, icon] = TOOL_INFO[tool];
      const y = dock.y + tp + i * (th + tp);
      this.addButton(`tool:${tool}`, 'toolbar', { x: dock.x + tp, y, w: tw, h: th }, { label, icon });
      this.toolY[`tool:${tool}`] = y;
    });
    const hintY = dock.y + tp + listed.length * (th + tp);
    if (!firing) this.addButton('hint:toggle', 'toolbar', { x: dock.x + tp, y: hintY, w: tw, h: th }, { label: '힌트', icon: 'hint' });
    this.panels.toolbar.place(firing ? null : dock, dpr);
    this.panels.options.place(this.layoutOptions(dock, optW, S, m, m), dpr);
    this.panels.title.place(card, dpr);
    this.layoutHint(S, m, next.y, dock);
  },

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
  },

  // 오른쪽 위 힌트 버튼(누르면 펼치고 접음)과 그 아래 드롭다운(토기 이름 + 목표 모양 단면 그림 + 조건 줄).
  // bottom: 드롭다운이 내려올 수 있는 아래 끝(오른쪽 아래 버튼 위)
  layoutHint(S, m, bottom, dock) {
    const { W, dpr } = this;
    this.panels.hintBtn.place(null, dpr); // 힌트 버튼은 왼쪽 도구 상자 안으로 옮겼다.
    if (!this.state.hintOpen || this.state.phase === 'fire') {
      this.panels.goal.place(null, dpr);
      this.panels.chart.place(null, dpr);
      return;
    }
    const pad = S(16);
    const w = Math.min(S(320), W - 2 * m);
    const textW = w - 2 * pad - S(34);
    const headH = S(34);
    const chartH = S(190);
    setFont(measureCtx, S(20), 'display');
    const lines = this.state.checks.map((c) => wrapText(measureCtx, c.label, textW));
    const listH = lines.reduce((h, l) => h + l.length * S(27) + S(14), 0);
    const top = dock.y + dock.h + S(10);
    const listY = pad + headH + chartH + S(16);
    const r = { x: dock.x, y: top, w, h: Math.min(listY + listH + pad + S(LEDGE), bottom - S(10) - top) };
    this.hintLayout = { pad, textW, lines, listY };
    this.panels.goal.place(r, dpr);
    this.panels.chart.place({ x: r.x + pad, y: r.y + pad + headH, w: w - 2 * pad, h: chartH }, dpr);
  },

  drawParts(ctx, r) {
    drawSlab(ctx, this.art, 'wood', 0, 0, r.w, r.h, this.s);
    this.drawButtons(ctx, r, 'parts');
  },

  drawToolbar(ctx, r) {
    const s = this.s;
    drawSlab(ctx, this.art, 'wood', 0, 0, r.w, r.h, s);
    this.drawButtons(ctx, r, 'toolbar');
  },

  drawOptions(ctx, r) {
    const s = this.s;
    drawSlab(ctx, this.art, 'sand', 0, 0, r.w, r.h, s);
    ctx.fillStyle = COLOR.sub;
    ctx.textAlign = 'center';
    setFont(ctx, 17 * s, 'display');
    ctx.fillText({ hole: '구멍 크기', pattern: '무늬 모양', zoom: '배율' }[this.state.tool], r.w / 2, 10 * s);
    if (this.slider) this.drawSlider(ctx, r);
    this.drawButtons(ctx, r, 'options');
  },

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
  },

  // 안내 카드(말풍선 카드, prep-screen.js drawTalkCard): 단계 처음에는 캐릭터의 말, 다 말하면 지금 도구의 조작 안내
  drawMakeCard(ctx, r) {
    const { stepIndex, stepCount, hint } = this.state;
    const talk = this.cardTalk?.[this.talkIndex ?? Infinity];
    this.drawTalkCard(ctx, r, {
      talk,
      last: this.cardTalk?.[this.cardTalk.length - 1],
      title: hint.title,
      lines: talk ? talk.lines : this.cardLines,
      count: stepCount,
      step: stepIndex,
      done: false,
    });
  },

  // 진행 표시: 모양 단계는 끝까지 쌓아야 넘어가므로 쌓은 높이를, 굽기 단계는 불 세기와 구운 정도를 보여 준다.
  drawGauge(ctx, r) {
    const s = this.s;
    const pad = 22 * s;
    drawSlab(ctx, this.art, 'sand', 0, 0, r.w, r.h, s);
    ctx.textBaseline = 'middle';
    const x1 = r.w - pad - 112 * s; // 오른쪽 글 자리를 뺀 막대 끝
    if (this.state.phase === 'fire') {
      this.drawFireGauge(ctx, r, pad, pad + 92 * s, x1);
      return;
    }
    const { built, maxBuilt } = this.state;
    const value = (built - BASE_RINGS) / (maxBuilt - BASE_RINGS);
    const cy = (r.h - LEDGE * s) / 2;
    ctx.textAlign = 'left';
    ctx.fillStyle = COLOR.ink;
    setFont(ctx, 23 * s, 'display');
    ctx.fillText('쌓은 높이', pad, cy);
    this.drawBar(ctx, pad + 108 * s, x1 + 36 * s, cy, value);
    ctx.textAlign = 'right';
    ctx.fillStyle = value >= 1 ? COLOR.ok : COLOR.ink;
    ctx.fillText(`${Math.round(value * 100)}%`, r.w - pad, cy);
  },
};