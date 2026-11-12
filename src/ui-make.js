import { setFont, wrapText, drawLines } from './text.js';
import { ZOOM_MIN, ZOOM_MAX } from './scene.js';
import { HEIGHT, R_MAX, RINGS, HOLE_SIZES, ringY, radiusAt } from './pottery.js';
import { drawGoalPot, drawSlab } from './workshop-art.js';
import { PATTERN_KINDS } from './patterns.js';
import { COLOR, LEDGE, measureCtx, drawCheck } from './ui-base.js';
import { HEAT_ZONE, FIRE_GOAL_S, heatLevel } from './fire.js';

// 제작 화면: 왼쪽 툴바·옵션 패널, 위쪽 제목 카드·도구 안내·부분 고르기, 오른쪽 힌트 드롭다운·쌓기·다음 단계,
// 아래 회전 버튼. CanvasUI 에 섞어 넣는 메서드 묶음이라 this 는 CanvasUI 다(ui.js 참고).

const HINT_ART = 80; // 동작 삽화 너비

// 도구 버튼의 이름과 아이콘. 어떤 도구가 보일지는 제작 단계가 정한다(state.tools).
const TOOL_INFO = {
  shape: ['모양', 'shape'],
  smooth: ['다듬기', 'smooth'],
  join: ['붙이기', 'join'],
  fire: ['굽기', 'fire'],
  hole: ['구멍', 'hole'],
  pattern: ['무늬', 'pattern'],
  zoom: ['확대·축소', 'zoom'],
};

const SIDE_W = 200; // 제작 화면 오른쪽 열(힌트·제출 버튼) 너비

export const makeScreen = {
  // 반환값 없이 this.free(도자기를 보여 줄 빈 영역)를 정한다.
  layoutMake(S, m) {
    const { W, H, dpr } = this;
    const tool = { x: m, y: m, w: S(128), h: H - 2 * m };
    const optW = S(150);
    // 옵션 패널 자리는 항상 비워 둬 도자기 위치가 흔들리지 않게 한다.
    const left = tool.x + tool.w + S(8) + optW + m;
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
  },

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
    if (this.state.phase === 'fire') return; // 굽기는 되돌릴 작업이 없다.
    this.addButton('undo', 'toolbar', { x, y: shaping ? by - bh - S(12) : by, w, h: bh }, { label: '되돌리기', icon: 'undo' });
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
    // 굽기 단계에는 완성 버튼 대신 불 세기 막대를 둔다(다 구워지면 저절로 완성된다).
    const firing = this.state.phase === 'fire';
    const fireH = Math.min(S(430), H - 2 * m - btn.h - S(12));
    const fire = firing ? { x: submit.x, y: H - m - fireH, w: submit.w, h: fireH } : null;
    const label = this.state.lastPhase ? '완성하기' : '다음 단계';
    if (!firing) this.addButton('next', 'submit', submit, { label, icon: this.state.lastPhase ? 'submit' : 'next', primary: true });
    this.panels.hintBtn.place(btn, dpr);
    this.panels.stack.place(shaping ? stack : null, dpr);
    this.panels.submit.place(firing ? null : submit, dpr);
    this.panels.fire.place(fire, dpr);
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
    const r = { x: W - m - w, y: top, w, h: Math.min(pad + chartH + S(16) + listH + pad + S(LEDGE), (fire?.y ?? stack.y) - S(10) - top) };
    this.hintLayout = { pad, textW, lines, listY: pad + chartH + S(16) };
    this.panels.goal.place(r, dpr);
    this.panels.chart.place({ x: r.x + pad, y: r.y + pad, w: w - 2 * pad, h: chartH }, dpr);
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
  },

  drawHint(ctx, r) {
    const s = this.s;
    const pad = 14 * s;
    drawSlab(ctx, this.art, 'sand', 0, 0, r.w, r.h, s);
    // 다듬기·붙이기는 따로 삽화가 없어 손가락으로 겉면을 긋는 무늬 삽화를, 굽기는 누르는 구멍 삽화를 쓴다.
    const art = { smooth: 'pattern', join: 'pattern', fire: 'hole' }[this.state.tool] ?? this.state.tool;
    const picture = this.art[`gesture-${art}`];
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
  },

  // 굽기: 세로 불 세기 막대(알맞은 칸 표시)와 그 아래 다 굽기까지 남은 정도.
  // 색만으로 알리지 않도록 지금 상태를 글로도 쓴다(약해요/알맞아요/너무 세요).
  drawFire(ctx, r) {
    const s = this.s;
    const { heat, baked } = this.state.fire ?? { heat: 0, baked: 0 };
    const level = heatLevel(heat);
    drawSlab(ctx, this.art, 'sand', 0, 0, r.w, r.h, s);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = COLOR.ink;
    setFont(ctx, 22 * s, 'display');
    ctx.fillText('불 세기', r.w / 2, 14 * s);

    const top = 52 * s;
    const bottom = r.h - 110 * s; // 아래는 상태 글·진행 막대 자리
    const bw = 46 * s;
    const bx = 26 * s;
    const Y = (v) => bottom - v * (bottom - top);
    const track = () => {
      ctx.beginPath();
      ctx.roundRect(bx, top, bw, bottom - top, 10 * s);
    };
    track();
    ctx.fillStyle = '#d9b48b';
    ctx.fill();
    // 지금 불 세기: 아래에서 차오르는 불빛 막대
    const fy = Y(heat);
    const g = ctx.createLinearGradient(0, bottom, 0, top);
    g.addColorStop(0, '#f2b33d');
    g.addColorStop(1, '#c2361b');
    ctx.save();
    track();
    ctx.clip();
    ctx.fillStyle = g;
    ctx.fillRect(bx, fy, bw, bottom - fy);
    ctx.restore();
    // 알맞은 칸: 초록 테두리 + 오른쪽 이름표
    const zt = Y(HEAT_ZONE.to);
    const zb = Y(HEAT_ZONE.from);
    ctx.fillStyle = 'rgba(77, 87, 48, 0.25)';
    ctx.fillRect(bx - 6 * s, zt, bw + 12 * s, zb - zt);
    ctx.strokeStyle = COLOR.ok;
    ctx.lineWidth = 3 * s;
    ctx.strokeRect(bx - 6 * s, zt, bw + 12 * s, zb - zt);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = COLOR.ok;
    setFont(ctx, 17 * s, 'display');
    const lx = bx + bw + 16 * s;
    ctx.fillText('알맞아요', lx, (zt + zb) / 2);
    ctx.fillStyle = COLOR.sub;
    setFont(ctx, 15 * s, 700);
    ctx.fillText('세게', lx, top + 8 * s);
    ctx.fillText('약하게', lx, bottom - 8 * s);
    ctx.fillStyle = COLOR.ink;
    ctx.fillRect(bx - 10 * s, fy - 2 * s, bw + 20 * s, 4 * s);

    // 상태 글과 다 굽기까지의 진행 막대
    const sy = bottom + 26 * s;
    ctx.textAlign = 'center';
    ctx.fillStyle = level === 'ok' ? COLOR.ok : COLOR.bad;
    setFont(ctx, 21 * s, 'display');
    ctx.fillText({ low: '불이 약해요', ok: '알맞아요!', high: '너무 세요' }[level], r.w / 2, sy);
    const px = 16 * s;
    const pw = r.w - 2 * px;
    const py = sy + 22 * s;
    ctx.fillStyle = '#d9b48b';
    ctx.beginPath();
    ctx.roundRect(px, py, pw, 16 * s, 8 * s);
    ctx.fill();
    ctx.fillStyle = COLOR.accent;
    ctx.beginPath();
    ctx.roundRect(px, py, Math.max(pw * (baked / FIRE_GOAL_S), 16 * s), 16 * s, 8 * s);
    ctx.fill();
    ctx.fillStyle = COLOR.sub;
    setFont(ctx, 15 * s, 700);
    ctx.fillText(`다 굽기까지 ${Math.ceil(FIRE_GOAL_S - baked)}초`, r.w / 2, py + 34 * s);
  },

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
      y = drawCheck(ctx, s, c, live?.results[i], L.pad, y, r.w - 2 * L.pad, false);
    });
    ctx.restore();
  },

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
  },
};
