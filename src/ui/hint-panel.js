import { setFont } from './text.js';
import { HEIGHT, R_MAX, RINGS, ringY, radiusAt } from '../core/pottery.js';
import { drawSlab } from './workshop-art.js';
import { COLOR, drawCheck } from './base.js';

// 힌트 드롭다운(모든 제작 단계 공통): 목표·지금 모양 단면 그림과 조건 줄. 배치는 make-screen.js layoutHint 가 한다.
// CanvasUI 에 섞어 넣는 메서드 묶음이라 this 는 CanvasUI 다(canvas-ui.js 참고).
export const hintPanel = {
  // 힌트 드롭다운: 위에 단면 그림(chart 패널이 덮음), 아래에 조건 줄. 체크는 지금 모양 기준으로 바로 바뀐다.
  drawHintPanel(ctx, r) {
    const s = this.s;
    const L = this.hintLayout;
    const { checks, live } = this.state;
    drawSlab(ctx, this.art, 'sand', 0, 0, r.w, r.h, s);
    // 머리: 무엇을 만드는지(토기 이름)
    ctx.textAlign = 'left';
    ctx.fillStyle = COLOR.ink;
    setFont(ctx, 23 * s, 'display');
    ctx.fillText(this.state.goal?.name ?? '', L.pad, L.pad);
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
