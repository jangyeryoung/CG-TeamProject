import { setFont, wrapText, drawLines } from './text.js';
import { drawSlab } from './workshop-art.js';
import { COLOR, measureCtx, drawCheck } from './base.js';

// 결과창(완성하기 뒤). CanvasUI 에 섞어 넣는 메서드 묶음이라 this 는 CanvasUI 다(canvas-ui.js 참고).

const HEADER_H = 36; // 결과 패널 머리('레벨 n / 3 · 이름') 높이

export const resultScreen = {
  // 결과창: 가로 화면은 오른쪽 세로 패널, 세로 화면은 아래쪽 패널.
  // 패널에는 머리, 제목, 조건 체크리스트(넘치면 잘림), 아래에 재시작·다음 레벨 버튼. 반환값 없이 this.free 를 정한다.
  layoutResult(S, m) {
    const { W, H, dpr } = this;
    const portrait = W / H < 1.15;
    const left = m; // 결과창에서는 툴바가 없으므로 옵션 패널 자리를 비우지 않는다.
    let r;
    let area;
    if (portrait) {
      const ph = Math.round(H * 0.38);
      r = { x: left, y: H - m - ph, w: W - left - m, h: ph };
      area = { x: left, y: m, w: W - left - m, h: r.y - 2 * m };
    } else {
      r = { x: W - m - S(340), y: m, w: S(340), h: H - 2 * m };
      area = { x: left, y: m, w: r.x - left - m, h: H - 2 * m };
    }
    const pad = S(18);
    const bh = S(72);
    const by = r.y + r.h - pad - S(18) - bh;
    const bw = Math.round((r.w - 2 * pad - S(12)) / 2);
    this.addButton('result:restart', 'result', { x: r.x + pad, y: by, w: bw, h: bh }, { label: '처음부터 다시', primary: !this.result.pass });
    this.addButton('result:next', 'result', { x: r.x + r.w - pad - bw, y: by, w: bw, h: bh }, { label: this.state.goalIndex + 1 >= this.state.goalCount ? '마치기' : '다음 레벨', primary: true });
    const textW = r.w - 2 * pad;
    const titleY = r.y + pad + S(HEADER_H) + S(12);
    setFont(measureCtx, S(28), 'display');
    const title = wrapText(measureCtx, this.result.pass ? '성공! 멋진 토기예요' : '아쉬워요! 다시 만들어 볼까요?', textW);
    const listY = titleY + title.length * S(34) + S(12);
    this.resultLayout = { pad, textW, title, titleY, listY, listBottom: by - S(10) };
    this.panels.result.place(r, dpr);
    this.toastAnchor = { cx: area.x + area.w / 2, bottom: area.y + area.h, maxW: area.w };
    this.free = area;
  },

  // 결과 패널 머리: '레벨 n / 3 · 이름' (x, y 는 패널 기준)
  drawHeader(ctx, x, y) {
    const s = this.s;
    const { goal, goalIndex, goalCount } = this.state;
    ctx.fillStyle = COLOR.sub;
    ctx.textAlign = 'left';
    setFont(ctx, 17 * s, 'display');
    ctx.fillText(`레벨 ${goalIndex + 1} / ${goalCount} · ${goal?.name ?? ''}`, x, y + (HEADER_H * s) / 2 - 9 * s);
  },

  drawResult(ctx, r) {
    const s = this.s;
    const L = this.resultLayout;
    const { pass, checks, results } = this.result;
    drawSlab(ctx, this.art, 'sand', 0, 0, r.w, r.h, s);
    this.drawHeader(ctx, L.pad, L.pad);

    ctx.textAlign = 'left';
    ctx.fillStyle = pass ? COLOR.ok : COLOR.accent;
    setFont(ctx, 28 * s, 'display');
    drawLines(ctx, L.title, L.pad, L.titleY - r.y, 34 * s);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.listY - r.y, r.w, L.listBottom - L.listY);
    ctx.clip();
    let y = L.listY - r.y;
    checks.forEach((c, i) => {
      y = drawCheck(ctx, s, c, results[i], L.pad, y, L.textW, true);
    });
    ctx.restore();

    this.drawButtons(ctx, r, 'result');
  },
};
