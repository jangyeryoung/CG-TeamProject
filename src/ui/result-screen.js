import { setFont, wrapText, drawLines } from './text.js';
import { COLOR, measureCtx } from './base.js';
import { SPEAKERS, drawBubble, drawCharacter, characterImage } from './speech.js';

// 결과창(완성하기 뒤). CanvasUI 에 섞어 넣는 메서드 묶음이라 this 는 CanvasUI 다(canvas-ui.js 참고).
// 글 패널 없이 무진이 말한다(docs/scenario.md 7-1). 완성한 토기가 주인공이라 화면 높이를 다 쓰게 크게 두고,
// 무진과 말풍선은 왼쪽에 세로로 쌓는다(위 말풍선, 아래 무진). 오른쪽 아래 '처음부터 다시'·'마치기' 버튼.
// 말풍선: 첫 말 → 조건마다 한 줄(✓ 잘한 점 먼저, ✗ 고칠 점 다음) → 끝 말. 내용은 game/stages/result.js 의 talk.

const BTN_W = 210;
const BTN_H = 76;
const COL_W = 380; // 왼쪽 무진·말풍선 기둥 너비
const COL_INSET = 96; // 기둥을 화면 왼쪽 끝에서 띄우는 거리(너무 왼쪽에 붙어 보이지 않게)
const FONT = 25;
const LH = 35;
const ICON = 28; // 조건 줄 앞의 ✓/✗ 원 지름

export const resultScreen = {
  // 반환값 없이 this.free(토기를 보여 줄 빈 영역)를 정한다.
  layoutResult(S, m) {
    const { W, H, dpr } = this;
    const bw = S(BTN_W);
    const bh = S(BTN_H);
    const gap = S(12);

    // 오른쪽 아래 버튼 두 개(result 패널은 버튼 줄만 덮는다)
    const r = { x: W - m - 2 * bw - gap, y: H - m - bh, w: 2 * bw + gap, h: bh };
    this.addButton('result:restart', 'result', { x: r.x, y: r.y, w: bw, h: bh }, { label: '처음부터 다시', primary: !this.result.pass });
    this.addButton('result:next', 'result', { x: r.x + bw + gap, y: r.y, w: bw, h: bh }, { label: '마치기', primary: true });
    this.panels.result.place(r, dpr);

    this.resultTalk = null;
    let area = { x: m, y: m, w: W - 2 * m, h: H - 2 * m };
    const { talk } = this.result;
    if (talk) {
      // 왼쪽 기둥: 아래에 무진(상반신 그림의 잘린 아랫단은 화면 아래 끝에 붙인다), 그 위에 말풍선(꼬리는 아래로)
      const cw = Math.min(S(COL_W), Math.round(W * 0.34));
      const ch = Math.min(S(300), Math.round(H * 0.38));
      const x0 = S(COL_INSET);
      const charBox = { x: x0, y: H - ch, w: cw, h: ch };
      const bubble = this.measureResultBubble(talk, cw, S);
      bubble.x = x0;
      bubble.y = Math.max(m, charBox.y - S(28) - bubble.h);
      const tip = { x: charBox.x + cw * 0.5, y: charBox.y + S(4) };
      const col = { x: 0, y: 0, w: x0 + cw, h: H };
      this.resultTalk = { speech: talk, col, charBox, bubble, tip };
      this.panels.resultTalk.place(col, dpr);
      this.panels.resultTalk.dirty = true;
      // 토기: 기둥 오른쪽, 화면 높이 전체
      area = { x: col.w + m, y: m, w: W - col.w - 2 * m, h: H - 2 * m };
    }
    this.toastAnchor = { cx: area.x + area.w / 2, bottom: area.y + area.h, maxW: area.w };
    this.free = area;
  },

  // 말풍선 크기: 이름, 첫 말, 조건 줄(✓/✗ 자리만큼 들여 씀), 끝 말
  measureResultBubble(talk, w, S) {
    const pad = S(20);
    const textW = w - 2 * pad;
    setFont(measureCtx, S(FONT), 700);
    const wrap = (t, width) => (t ? wrapText(measureCtx, t, width) : []);
    const first = wrap(talk.text, textW);
    const items = (talk.items ?? []).map((it) => ({ ok: it.ok, lines: wrap(it.text, textW - S(ICON) - S(12)) }));
    const last = wrap(talk.after, textW);
    const nameH = S(34);
    const gapH = S(8);
    const rows = first.length + items.reduce((n, it) => n + it.lines.length, 0) + last.length;
    const blocks = [first.length, items.length, last.length].filter(Boolean).length;
    const h = 2 * pad + nameH + rows * S(LH) + Math.max(0, blocks - 1) * gapH;
    return { pad, w, h, nameH, gapH, first, items, last };
  },

  // 결과 패널: 버튼 줄만
  drawResult(ctx, r) {
    this.drawButtons(ctx, r, 'result');
  },

  // 왼쪽 기둥: 무진과 말풍선(꼬리는 아래로, 무진 머리 쪽)
  drawResultTalk(ctx, r) {
    const t = this.resultTalk;
    if (!t) return;
    const s = this.s;
    const off = (p) => ({ ...p, x: p.x - r.x, y: p.y - r.y });
    drawCharacter(ctx, characterImage(t.speech.who, t.speech.face), off(t.charBox));
    const b = off(t.bubble);
    // 풍선과 꼬리만 그린다(글은 아래에서 직접): 빈 글로 drawBubble 을 부른다.
    drawBubble(ctx, s, { text: '' }, { ...b, lines: [], nameH: 0, font: { size: 1, lh: 0, nameSize: 1 } }, off(t.tip), 'bottom');

    const x = b.x + b.pad;
    let y = b.y + b.pad;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = COLOR.accent;
    setFont(ctx, 22 * s, 'display');
    ctx.fillText(SPEAKERS[t.speech.who] ?? '', x, y + b.nameH / 2 - 2 * s);
    y += b.nameH;
    const lh = LH * s;
    setFont(ctx, FONT * s, 700);
    ctx.fillStyle = COLOR.ink;
    if (b.first.length) {
      b.first.forEach((line, i) => ctx.fillText(line, x, y + (i + 0.5) * lh));
      y += b.first.length * lh + b.gapH;
    }
    for (const it of b.items) {
      this.drawResultIcon(ctx, x + (ICON * s) / 2, y + lh / 2, it.ok);
      ctx.fillStyle = it.ok ? COLOR.ok : COLOR.ink;
      setFont(ctx, FONT * s, 700);
      it.lines.forEach((line, i) => ctx.fillText(line, x + (ICON + 12) * s, y + (i + 0.5) * lh));
      y += it.lines.length * lh;
    }
    if (b.items.length) y += b.gapH;
    ctx.fillStyle = COLOR.ink;
    b.last.forEach((line, i) => ctx.fillText(line, x, y + (i + 0.5) * lh));
  },

  // 조건 줄 앞의 표시: 통과는 초록 원에 ✓, 아니면 붉은 원에 ✗(색만이 아니라 모양으로도 구분)
  drawResultIcon(ctx, cx, cy, ok) {
    const s = this.s;
    const rad = (ICON / 2) * s;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fillStyle = ok ? COLOR.ok : COLOR.accent;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3.2 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (ok) {
      ctx.moveTo(cx - rad * 0.45, cy);
      ctx.lineTo(cx - rad * 0.1, cy + rad * 0.36);
      ctx.lineTo(cx + rad * 0.48, cy - rad * 0.34);
    } else {
      const k = rad * 0.38;
      ctx.moveTo(cx - k, cy - k);
      ctx.lineTo(cx + k, cy + k);
      ctx.moveTo(cx + k, cy - k);
      ctx.lineTo(cx - k, cy + k);
    }
    ctx.stroke();
    ctx.restore();
  },
};
