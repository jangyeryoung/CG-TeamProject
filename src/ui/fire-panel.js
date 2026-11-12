import { setFont } from './text.js';
import { drawSlab } from './workshop-art.js';
import { COLOR } from './base.js';
import { HEAT_ZONE, FIRE_GOAL_S, heatLevel } from '../core/fire.js';

// 굽기 단계의 오른쪽 열: 불 세기 막대. 배치는 make-screen.js layoutHint 가 한다.
// CanvasUI 에 섞어 넣는 메서드 묶음이라 this 는 CanvasUI 다(canvas-ui.js 참고).
export const firePanel = {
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
};
