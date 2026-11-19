import { setFont } from './text.js';
import { COLOR } from './base.js';
import { HEAT_ZONE, FIRE_GOAL_S, heatLevel } from '../core/fire.js';

// 굽기 단계의 진행 표시(아래 가운데): 윗줄에 불 세기 막대(알맞은 칸 표시), 아랫줄에 다 굽기까지의 진행.
// 배치와 바탕은 make-screen.js 가 한다. CanvasUI 에 섞어 넣는 메서드 묶음이라 this 는 CanvasUI 다(canvas-ui.js 참고).
const HEAT_TEXT = { low: '약해요', ok: '알맞아요!', high: '너무 세요' };

export const firePanel = {
  // 색만으로 알리지 않도록 지금 상태를 글로도 쓴다. pad: 좌우 여백, x0~x1: 막대 자리
  drawFireGauge(ctx, r, pad, x0, x1) {
    const s = this.s;
    const { heat, baked } = this.state.fire ?? { heat: 0, baked: 0 };
    const level = heatLevel(heat);
    const rows = [46 * s, 92 * s];
    const text = (label, y, align, color) => {
      ctx.textAlign = align;
      ctx.fillStyle = color;
      setFont(ctx, 23 * s, 'display');
      ctx.fillText(label, align === 'left' ? pad : r.w - pad, y);
    };
    text('불 세기', rows[0], 'left', COLOR.ink);
    this.drawZoneBar(ctx, x0, x1, rows[0], heat, HEAT_ZONE, ['#f2b33d', '#c2361b']);
    text(HEAT_TEXT[level], rows[0], 'right', level === 'ok' ? COLOR.ok : COLOR.bad);
    text('굽기', rows[1], 'left', COLOR.ink);
    this.drawBar(ctx, x0, x1, rows[1], baked / FIRE_GOAL_S);
    text(`${Math.ceil(FIRE_GOAL_S - baked)}초`, rows[1], 'right', COLOR.ink);
  },
};
