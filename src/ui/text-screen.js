import { setFont, wrapText, drawLines } from './text.js';
import { COLOR, measureCtx } from './base.js';
import { speechOf, measureBubble, drawBubble, drawCharacter, characterImage } from './speech.js';
import { drawPotFigure } from './pot-figure.js';

// 글 화면(시작화면·스토리·레벨 설명·엔딩). CanvasUI 에 섞어 넣는 메서드 묶음이라 this 는 CanvasUI 다(canvas-ui.js 참고).
// 대사에 말하는 사람(who)이 있으면 왼쪽에 캐릭터, 오른쪽에 말풍선을 둔다(flow.md 4). 없으면 예전처럼 글만 보인다.
// 레벨 설명(pot 이 있을 때)에는 말풍선 아래에 만들 토기 그림을 함께 보여 준다.

// 시작 화면 현판 안의 부제(제목 위에 작게 들어가는 글). 바꾸고 싶으면 이 글만 고치면 된다.
const SUBTITLE = '옛사람처럼 빚어 보아요';

// 둥근 모서리 사각형 경로(현판용).
function slabPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export const textScreen = {
  // 시작화면: 큰 제목 + 시작하기. 나머지: 작은 제목 + 대사(말풍선 또는 글 한 줄) + 오른쪽 아래 건너뛰기.
  layoutText(r, S, m) {
    const { title, line, button, skip, devLevels, pot } = this.text;
    // 개발용 레벨 바로가기(시작화면 왼쪽 위)
    (devLevels ?? []).forEach((name, i) => {
      this.addButton(`dev:level:${i}`, 'text', { x: r.x + m + i * S(182), y: r.y + m, w: S(170), h: S(64) }, { label: name });
    });
    const sh = S(72);
    if (skip) {
      const bw = S(180);
      this.addButton('flow:skip', 'text', { x: r.x + r.w - m - bw, y: r.y + r.h - m - sh, w: bw, h: sh }, { label: '건너뛰기' });
    }
    const hintY = r.y + r.h - m - sh / 2 - S(11);
    const speech = speechOf(line);
    if (speech?.who) {
      this.textLayout = this.layoutSpeech(r, S, m, title, speech, sh, pot);
      return;
    }
    if (button) {
      this.textLayout = this.layoutStart(r, S, title, button);
      return;
    }

    const textW = Math.min(r.w - 2 * S(48), S(960));
    const t = { titleSize: S(button ? 64 : 26), titleLH: S(button ? 82 : 36), lineSize: S(40), lineLH: S(58), hintY };
    setFont(measureCtx, t.titleSize, 'display');
    t.title = wrapText(measureCtx, title, textW);
    setFont(measureCtx, t.lineSize, 'display');
    t.line = speech ? wrapText(measureCtx, speech.text, textW) : [];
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
    this.textLayout = t;
  },

  // 시작화면: 위쪽에 점토판 현판(부제 + 큰 제목), 그 아래에 시작하기 버튼. 버튼 아래 빈 자리는 나중에 3D 진열을 둘 자리다.
  layoutStart(r, S, title, button) {
    const w = Math.min(r.w - 2 * S(120), S(1000));
    const h = S(280);
    const x = Math.round(r.x + (r.w - w) / 2);
    const y = Math.round(r.y + r.h * 0.1);
    // 제목이 현판 밖으로 나가지 않게 글자 크기를 맞춘다.
    const innerW = w - 2 * S(56);
    let titleSize = S(96);
    setFont(measureCtx, titleSize, 'display');
    const natural = measureCtx.measureText(title).width;
    if (natural > innerW) titleSize = Math.floor((titleSize * innerW) / natural);
    const bw = S(340);
    const bh = S(104);
    this.addButton('flow:start', 'text', { x: Math.round(r.x + (r.w - bw) / 2), y: y + h + S(48), w: bw, h: bh }, { label: button, primary: true, big: true });
    return {
      slab: { x, y, w, h },
      subSize: S(24),
      subY: y + S(60),
      title: [title],
      titleSize,
      titleLH: Math.round(titleSize * 1.2),
      titleY: y + S(100),
    };
  },

  // 캐릭터 + 말풍선 배치. 위 가운데에 작은 제목, 왼쪽에 캐릭터, 오른쪽에 말풍선(과 만들 토기 그림).
  // 캐릭터 그림은 상반신이라 아랫단이 잘려 있으므로 화면 아래 끝에 붙여 잘린 곳이 보이지 않게 한다.
  layoutSpeech(r, S, m, title, speech, sh, pot) {
    const titleSize = S(26);
    const titleLH = S(36);
    setFont(measureCtx, titleSize, 'display');
    const titleLines = wrapText(measureCtx, title, r.w - 2 * S(48));
    const titleY = r.y + S(32);
    const top = titleY + titleLines.length * titleLH + S(16);
    const bottomRow = r.y + r.h - m - sh - S(12); // 건너뛰기 버튼 줄 위
    const gap = S(28);
    const ch = Math.max(S(240), Math.min(S(620), r.y + r.h - top));
    const cw = Math.round(ch * 0.9);
    const bw = Math.max(S(320), Math.min(S(700), r.w - cw - gap - 2 * S(48)));
    const x0 = Math.round(r.x + (r.w - (cw + gap + bw)) / 2);
    const charBox = { x: x0, y: r.y + r.h - ch, w: cw, h: ch }; // 아래 끝이 화면 아래 끝
    const bubble = measureBubble(speech, bw, S, { size: S(36), lh: S(52), nameSize: S(24) });
    bubble.x = x0 + cw + gap;
    let potBox = null;
    if (pot) {
      // 말풍선은 위에 붙이고, 그 아래 남는 자리에 토기 그림
      bubble.y = top + S(8);
      const py = bubble.y + bubble.h + S(16);
      potBox = { x: bubble.x, y: py, w: bubble.w, h: Math.max(S(160), bottomRow - py) };
    } else {
      // 말풍선은 캐릭터 얼굴 높이쯤에 둔다(화면 안에서).
      const by = Math.round(charBox.y + ch * 0.3 - bubble.h / 2);
      bubble.y = Math.max(top, Math.min(by, bottomRow - bubble.h - S(48)));
    }
    const tipY = Math.max(bubble.y + S(28), Math.min(charBox.y + ch * 0.33, bubble.y + bubble.h - S(28)));
    const tip = { x: bubble.x - gap - S(6), y: tipY };
    // '화면을 누르면…' 안내: 토기 그림이 있으면 아래 버튼 줄(건너뛰기와 겹치지 않게), 없으면 말풍선 바로 아래
    setFont(measureCtx, S(19), 'display');
    const hintW = measureCtx.measureText('화면을 누르면 다음으로 넘어가요').width;
    const skipX = r.x + r.w - m - S(180);
    const hint = pot
      ? { x: Math.min(bubble.x + bubble.w / 2, skipX - S(16) - hintW / 2), y: r.y + r.h - m - sh / 2 - S(11) }
      : { x: bubble.x + bubble.w / 2, y: bubble.y + bubble.h + S(40) };
    return { speech, titleSize, titleLH, title: titleLines, titleY, charBox, bubble, tip, pot, potBox, hint };
  },

  // 시작화면 그리기: 어두운 바탕, 점토판 현판, 구멍 줄, 부제, 큰 제목
  drawStart(ctx, r, t) {
    const s = this.s;
    ctx.save();
    ctx.fillStyle = 'rgba(40, 22, 10, 0.30)'; // 공방 배경이 어둡게 비쳐 보이게
    ctx.fillRect(0, 0, r.w, r.h);

    const x = t.slab.x - r.x;
    const y = t.slab.y - r.y;
    const { w, h } = t.slab;
    // 현판: 그림자 → 판 → 테두리
    slabPath(ctx, x, y + 14 * s, w, h, 34 * s);
    ctx.fillStyle = '#5e3d24';
    ctx.fill();
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#ecd2ab');
    g.addColorStop(1, '#d9b48b');
    slabPath(ctx, x, y, w, h, 34 * s);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 5 * s;
    ctx.strokeStyle = '#7a5232';
    ctx.stroke();

    // 위아래 구멍 줄(공렬토기의 구멍 줄을 닮은 장식)
    const n = 22;
    const x0 = x + 44 * s;
    const step = (w - 88 * s) / (n - 1);
    ctx.fillStyle = '#4a2d1a';
    for (let i = 0; i < n; i++) {
      for (const cy of [y + 26 * s, y + h - 26 * s]) {
        ctx.beginPath();
        ctx.arc(x0 + i * step, cy, 7 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 부제와 양옆 줄
    const cx = x + w / 2;
    const sy = t.subY - r.y;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    setFont(ctx, t.subSize, 'display');
    ctx.fillStyle = COLOR.ink;
    ctx.fillText(SUBTITLE, cx, sy);
    const tw = ctx.measureText(SUBTITLE).width;
    ctx.strokeStyle = 'rgba(59, 38, 22, 0.55)';
    ctx.lineWidth = 3 * s;
    for (const dir of [-1, 1]) {
      const x1 = cx + dir * (tw / 2 + 20 * s);
      ctx.beginPath();
      ctx.moveTo(x1, sy + t.subSize / 2);
      ctx.lineTo(x1 + dir * 80 * s, sy + t.subSize / 2);
      ctx.stroke();
    }

    // 큰 제목: 아래에 연한 그림자를 한 번 더 그려 새긴 듯 보이게 한다.
    setFont(ctx, t.titleSize, 'display');
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    drawLines(ctx, t.title, cx, t.titleY - r.y + 2 * s, t.titleLH);
    ctx.fillStyle = COLOR.ink;
    drawLines(ctx, t.title, cx, t.titleY - r.y, t.titleLH);
    ctx.restore();
  },

  // 글 화면: 뒤의 3D 장면이 흐리게 비치는 바탕 위에 큰 글씨(또는 캐릭터와 말풍선)
  drawText(ctx, r) {
    const s = this.s;
    const t = this.textLayout;
    if (t.slab) {
      this.drawStart(ctx, r, t);
      this.drawButtons(ctx, r, 'text');
      return;
    }
    ctx.fillStyle = 'rgba(250, 238, 216, 0.74)'; // 공방 배경이 비쳐 보이게
    ctx.fillRect(0, 0, r.w, r.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = this.text.button ? COLOR.ink : COLOR.accent;
    setFont(ctx, t.titleSize, 'display');
    drawLines(ctx, t.title, r.w / 2, t.titleY - r.y, t.titleLH);
    if (t.speech) {
      const off = (p) => ({ ...p, x: p.x - r.x, y: p.y - r.y });
      drawCharacter(ctx, characterImage(t.speech.who, t.speech.face), off(t.charBox));
      drawBubble(ctx, s, t.speech, off(t.bubble), off(t.tip), 'left');
      if (t.pot) {
        const box = off(t.potBox);
        const { bottom } = drawPotFigure(ctx, t.pot, { ...box, h: box.h - 34 * s });
        ctx.fillStyle = COLOR.sub;
        ctx.textAlign = 'center';
        setFont(ctx, 20 * s, 'display');
        ctx.fillText(`이렇게 생긴 ${t.pot.name}를 만들어요`, box.x + box.w / 2, Math.min(bottom + 30 * s, box.y + box.h));
      }
    } else {
      ctx.fillStyle = COLOR.ink;
      setFont(ctx, t.lineSize, 'display');
      drawLines(ctx, t.line, r.w / 2, t.lineY - r.y, t.lineLH);
    }
    if (this.text.line) {
      ctx.fillStyle = COLOR.sub;
      ctx.textAlign = 'center';
      setFont(ctx, 19 * s, 'display');
      const hint = t.hint ?? { x: r.w / 2, y: t.hintY };
      ctx.fillText('화면을 누르면 다음으로 넘어가요', hint.x - r.x, hint.y - r.y);
    }
    this.drawButtons(ctx, r, 'text');
  },
};
