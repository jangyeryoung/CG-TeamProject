import { setFont, wrapText, drawLines } from './text.js';
import { COLOR, measureCtx } from './base.js';

// 글 화면(시작화면·스토리·레벨 설명·엔딩). CanvasUI 에 섞어 넣는 메서드 묶음이라 this 는 CanvasUI 다(canvas-ui.js 참고).

export const textScreen = {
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
  },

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
  },
};
