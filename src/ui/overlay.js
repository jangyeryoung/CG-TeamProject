import { setFont, wrapText, drawLines } from './text.js';
import { drawSlab } from './workshop-art.js';
import { COLOR, measureCtx } from './base.js';

// 어느 화면 위에나 덮이는 것: 토스트(짧은 알림)와 무조작 카운트다운.
// CanvasUI 에 섞어 넣는 메서드 묶음이라 this 는 CanvasUI 다(canvas-ui.js 참고).

export const overlays = {
  toast(text) {
    this.toastText = text;
    this.toastUntil = performance.now() + 2800;
    this.placeToast();
  },

  // 무조작 경고: 모든 것 위에 덮는다. null 이면 숨긴다.
  showCountdown(seconds) {
    this.countdown = seconds;
    this.placeCountdown();
  },

  placeCountdown() {
    if (!this.W) return;
    this.panels.countdown.place(this.countdown === null ? null : { x: 0, y: 0, w: this.W, h: this.H }, this.dpr);
  },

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
  },

  // 토스트는 끝나기 0.3초 전부터 흐려지다 사라진다.
  fadeToast(now) {
    if (this.toastUntil) {
      const left = this.toastUntil - now;
      if (left <= 0) {
        this.toastUntil = 0;
        this.panels.toast.place(null, this.dpr);
      } else {
        this.panels.toast.material.opacity = Math.min(1, left / 300);
      }
    }
  },

  drawToast(ctx, r) {
    const s = this.s;
    drawSlab(ctx, this.art, 'terracotta', 0, 0, r.w, r.h, s);
    ctx.fillStyle = '#f8e6bf';
    ctx.textAlign = 'center';
    setFont(ctx, 18 * s, 'display');
    drawLines(ctx, this.toastLines, r.w / 2, 14 * s, 24 * s);
  },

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
  },
};
