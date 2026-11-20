import { setFont, wrapText, drawLines } from './text.js';
import { drawSlab } from './workshop-art.js';
import { COLOR, LEDGE, measureCtx } from './base.js';
import { PREP_STEPS, DIG_GOAL, SIFT_GOAL, WATER_ZONE, waterLevel } from '../core/prep.js';
import { PREP_TALK } from '../core/goals.js';
import { SPEAKERS, characterImage, drawCharacter } from './speech.js';

// 안내 카드(말풍선 카드) 크기: 재료 준비·제작 화면 공통(make-screen.js 도 쓴다)
// 말(본문)은 기본 글꼴 굵게(TALK_CARD.weight): 둥근 '주아' 글꼴은 이 크기에서 '흙'처럼 받침이 두 개인 글자가 뭉개진다.
// 이름·제목만 주아로 쓴다(flow.md 5.8: 제목·버튼은 주아, 긴 설명은 기본 글꼴).
export const TALK_CARD = { font: 26, lh: 38, faceW: 112, nameH: 34, weight: 700 };

// 재료 준비 화면(모양 잡기 전의 다섯 장면). 제작 화면의 툴바·힌트를 쓰지 않고 장면에 필요한 것만 둔다:
// 위 가운데 안내 카드(몇 번째 장면인지 + 할 일 한 문장), 아래 가운데 그 장면의 진행 표시,
// 할 일을 마치면 오른쪽 아래에 '다음' 버튼. CanvasUI 에 섞어 넣는 메서드 묶음이라 this 는 CanvasUI 다(canvas-ui.js 참고).

const NEXT_W = 200; // '다음' 버튼 너비
const LABEL = { dig: '모은 점토', sift: '골라낸 것', water: '물기', knead: '반죽', coil: '흙띠 길이' };
const WATER_TEXT = { dry: '퍽퍽해요', ok: '알맞아요!', wet: '질척해요' };
const TRACK = '#d9b48b'; // 진행 막대 바탕

function check(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x - r * 0.45, y);
  ctx.lineTo(x - r * 0.1, y + r * 0.36);
  ctx.lineTo(x + r * 0.48, y - r * 0.34);
  ctx.stroke();
}

export const prepScreen = {
  // prep: { step(장면 번호), key(장면 이름), title, text, doneText, done, value(진행 값), dev(개발용 건너뛰기 버튼) }
  // 부른 쪽에서 layout 과 3D 화면 크기를 다시 맞춘다.
  showPrep(prep) {
    // 장면이 바뀌면 안내 카드에서 캐릭터의 말(PREP_TALK)을 처음부터 시작한다(canvas-ui.js frame).
    if (prep.key !== this.prep?.key) {
      this.talkStart = performance.now();
      this.talkIndex = 0;
    }
    this.prep = prep;
    this.pressed = null;
  },

  // 대사의 'buddy' 를 이 게임의 길잡이 아이로 바꾼다(screens.js 가 레벨을 고를 때 this.buddy 를 정한다).
  castTalk(lines) {
    const buddy = this.buddy ?? this.state.goal?.buddy ?? 'ari';
    return (lines ?? []).map((l) => (l.who === 'buddy' ? { ...l, who: buddy } : l));
  },

  hidePrep() {
    this.prep = null;
    this.pressed = null;
  },

  // 진행 값이 바뀌면 진행 표시만 다시 그리고, 할 일을 마치면 안내 문장과 '다음' 버튼까지 다시 배치한다.
  updatePrep(patch) {
    if (!this.prep) return;
    const finished = Boolean(patch.done) && !this.prep.done;
    if (!finished && patch.value === this.prep.value) return;
    Object.assign(this.prep, patch);
    this.panels.prepGauge.dirty = true;
    if (finished) this.layout(this.W, this.H, this.dpr);
  },

  // 반환값 없이 this.free(3D 장면을 보여 줄 빈 영역)를 정한다.
  layoutPrep(S, m) {
    const { W, H, dpr } = this;
    const p = this.prep;
    const pad = S(16);
    const cw = Math.min(S(700), W - 2 * m);
    // 카드는 캐릭터 말풍선이다(drawTalkCard). 캐릭터의 말 → 할 일 안내 → 마쳤을 때 문장 중 어느 것이 나와도
    // 카드 높이가 달라지지 않게 가장 긴 쪽에 맞춘다.
    const textW = cw - 2 * pad - S(TALK_CARD.faceW) - S(14);
    setFont(measureCtx, S(TALK_CARD.font), TALK_CARD.weight);
    const wrap = (t) => wrapText(measureCtx, t, textW);
    this.cardTalk = this.castTalk(PREP_TALK[p.key]).map((line) => ({ ...line, lines: wrap(line.text) }));
    this.prepLines = { todo: wrap(p.text), done: wrap(p.doneText) };
    const rows = Math.max(this.prepLines.todo.length, this.prepLines.done.length, ...this.cardTalk.map((t) => t.lines.length));
    const card = { x: Math.round((W - cw) / 2), y: m, w: cw, h: pad + Math.max(S(TALK_CARD.faceW), S(TALK_CARD.nameH) + rows * S(TALK_CARD.lh)) + pad + S(LEDGE) };

    const next = { x: W - m - S(NEXT_W), y: H - m - S(72), w: S(NEXT_W), h: S(72) };
    // 진행 표시는 오른쪽 아래 버튼과 겹치지 않는 너비로 가운데에 둔다.
    const gw = Math.min(S(580), W - 2 * (m + next.w + m));
    const gh = S(88) + S(LEDGE);
    const gauge = { x: Math.round((W - gw) / 2), y: H - m - gh, w: gw, h: gh };

    if (p.done) this.addButton('prep:next', 'submit', next, { label: '다음', icon: 'next', primary: true });
    const dev = { x: m, y: m, w: S(128), h: S(56) };
    if (p.dev) this.addButton('flow:prepared', 'prepDev', dev, { label: '건너뛰기' });

    this.panels.prepCard.place(card, dpr);
    this.panels.prepGauge.place(gauge, dpr);
    this.panels.submit.place(p.done ? next : null, dpr);
    this.panels.prepDev.place(p.dev ? dev : null, dpr);
    this.toastAnchor = { cx: W / 2, bottom: gauge.y - m, maxW: W - 2 * m };
    this.free = { x: m, y: card.y + card.h, w: W - 2 * m, h: gauge.y - card.y - card.h };
  },

  // 캐릭터의 말이 나오는 동안은 그 말, 끝나면 할 일 안내, 마치면 마쳤을 때 문장(초록)
  drawPrepCard(ctx, r) {
    const p = this.prep;
    const talk = p.done ? null : this.cardTalk?.[this.talkIndex ?? Infinity];
    this.drawTalkCard(ctx, r, {
      talk,
      last: this.cardTalk?.[this.cardTalk.length - 1],
      title: p.title,
      lines: talk ? talk.lines : p.done ? this.prepLines.done : this.prepLines.todo,
      color: p.done ? COLOR.ok : COLOR.ink,
      count: PREP_STEPS.length,
      step: p.step,
      done: p.done,
    });
  },

  // 말풍선 안내 카드(재료 준비·제작 화면 공통): 왼쪽에 말하는 캐릭터 얼굴, 오른쪽 위에 이름(캐릭터가 말하는 중) 또는
  // 제목(할 일 안내)과 몇 번째 단계인지 점, 그 아래 말. 할 일 안내(game/texts.js)는 무진의 말투라 무진이 말한다.
  drawTalkCard(ctx, r, { talk, title, lines, color, count, step, done }) {
    const s = this.s;
    const pad = 16 * s;
    drawSlab(ctx, this.art, 'sand', 0, 0, r.w, r.h, s);
    const who = talk?.who ?? 'mujin';
    const faceW = TALK_CARD.faceW * s;
    drawCharacter(ctx, characterImage(who, talk?.face ?? 'explain'), { x: pad, y: pad, w: faceW, h: r.h - 2 * pad - LEDGE * s });
    const x = pad + faceW + 14 * s;
    const nameY = pad + 15 * s;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = COLOR.accent;
    setFont(ctx, 22 * s, 'display');
    ctx.fillText(talk ? SPEAKERS[who] : title, x, nameY);
    // 단계 점: 지난 단계는 초록, 지금 단계는 크게(색만이 아니라 크기로도 구분)
    for (let i = 0; i < count; i++) {
      const past = i < step || (i === step && done);
      const now = i === step && !done;
      ctx.beginPath();
      ctx.arc(r.w - pad - (count - 1 - i) * 22 * s - 8 * s, nameY, (now ? 8 : 6) * s, 0, Math.PI * 2);
      ctx.fillStyle = past ? COLOR.ok : now ? COLOR.accent : COLOR.line;
      ctx.globalAlpha = past || now ? 1 : 0.4;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = color ?? COLOR.ink;
    setFont(ctx, TALK_CARD.font * s, TALK_CARD.weight);
    lines.forEach((line, i) => ctx.fillText(line, x, pad + TALK_CARD.nameH * s + (i + 0.5) * TALK_CARD.lh * s));
  },

  // 안내 카드(재료 준비·제작 화면 공통): 몇 번째 단계인지(지난 단계 ✓, 지금 단계는 크게, 남은 단계는 빈 원), 제목, 할 일 한 문장.
  // 색만이 아니라 모양(✓·숫자·크기)으로도 구분한다.
  drawCard(ctx, r, { count, step, done, title, lines }) {
    const s = this.s;
    const pad = 16 * s;
    drawSlab(ctx, this.art, 'sand', 0, 0, r.w, r.h, s);
    const gap = 60 * s;
    const x0 = r.w / 2 - ((count - 1) * gap) / 2;
    const cy = pad + 20 * s;
    ctx.strokeStyle = COLOR.buttonEdge;
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(x0, cy);
    ctx.lineTo(x0 + (count - 1) * gap, cy);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < count; i++) {
      const x = x0 + i * gap;
      const past = i < step || (i === step && done);
      const now = i === step && !done;
      const radius = (now ? 20 : 15) * s;
      ctx.beginPath();
      ctx.arc(x, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = past ? COLOR.ok : now ? COLOR.accent : COLOR.button;
      ctx.fill();
      ctx.lineWidth = 2.5 * s;
      ctx.strokeStyle = past ? COLOR.ok : now ? COLOR.accentDark : COLOR.line;
      ctx.stroke();
      if (past) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3 * s;
        check(ctx, x, cy, radius);
      } else {
        ctx.fillStyle = now ? COLOR.onAccent : COLOR.sub;
        setFont(ctx, (now ? 24 : 18) * s, 'display');
        ctx.fillText(String(i + 1), x, cy + 1.5 * s);
      }
    }
    ctx.textBaseline = 'top';
    ctx.fillStyle = COLOR.ink;
    setFont(ctx, 32 * s, 'display');
    ctx.fillText(title, r.w / 2, pad + 48 * s);
    ctx.fillStyle = done ? COLOR.ok : COLOR.ink;
    setFont(ctx, 21 * s, done ? 700 : 500);
    drawLines(ctx, lines, r.w / 2, pad + 90 * s, 29 * s);
  },

  // 진행 표시: 왼쪽에 이름, 가운데에 장면마다 다른 그림(칸·물기 막대·진행 막대), 오른쪽에 숫자나 상태 글.
  drawPrepGauge(ctx, r) {
    const s = this.s;
    const { key, value } = this.prep;
    drawSlab(ctx, this.art, 'sand', 0, 0, r.w, r.h, s);
    const pad = 22 * s;
    const cy = (r.h - LEDGE * s) / 2;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.fillStyle = COLOR.ink;
    setFont(ctx, 23 * s, 'display');
    ctx.fillText(LABEL[key], pad, cy);
    const x0 = pad + ctx.measureText(LABEL[key]).width + 20 * s;
    const x1 = r.w - pad - 108 * s; // 오른쪽 글 자리를 뺀 끝
    let end;
    let endColor = COLOR.ink;
    if (key === 'dig' || key === 'sift') {
      const n = key === 'dig' ? DIG_GOAL : SIFT_GOAL;
      this.drawPrepSlots(ctx, x0, x1, cy, n, value, key === 'dig');
      end = `${value} / ${n}`;
      if (value === n) endColor = COLOR.ok;
    } else if (key === 'water') {
      const level = waterLevel(value);
      this.drawZoneBar(ctx, x0, x1 - 8 * s, cy, value, WATER_ZONE, ['#a9d6e6', '#3d86a8']);
      end = WATER_TEXT[level];
      endColor = { dry: COLOR.sub, ok: COLOR.ok, wet: COLOR.bad }[level];
    } else {
      this.drawBar(ctx, x0, x1 - 8 * s, cy, value);
      end = `${Math.round(value * 100)}%`;
      if (value >= 1) endColor = COLOR.ok;
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = endColor;
    setFont(ctx, 23 * s, 'display');
    ctx.fillText(end, r.w - pad, cy);
  },

  // 칸 n 개 중 filled 개가 찼다. 점토 캐기는 흙덩이로, 불순물 골라내기는 ✓ 로 채운다. 빈칸은 점선 원.
  drawPrepSlots(ctx, x0, x1, cy, n, filled, clay) {
    const s = this.s;
    const gap = (x1 - x0) / n;
    const radius = Math.min(19 * s, gap * 0.4);
    for (let i = 0; i < n; i++) {
      const x = x0 + gap * (i + 0.5);
      ctx.beginPath();
      ctx.ellipse(x, cy, radius, radius * (clay ? 0.86 : 1), 0, 0, Math.PI * 2);
      ctx.lineWidth = 2.5 * s;
      if (i >= filled) {
        ctx.setLineDash([5 * s, 5 * s]);
        ctx.strokeStyle = COLOR.line;
        ctx.stroke();
        ctx.setLineDash([]);
        continue;
      }
      ctx.fillStyle = clay ? COLOR.clay : COLOR.ok;
      ctx.fill();
      ctx.strokeStyle = clay ? COLOR.accentDark : COLOR.ok;
      ctx.stroke();
      if (!clay) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 3 * s;
        check(ctx, x, cy, radius);
      }
    }
  },

  // 진행 막대(0~1). 다 차면 초록.
  drawBar(ctx, x0, x1, cy, value) {
    const s = this.s;
    const bar = (width, color) => {
      ctx.beginPath();
      ctx.roundRect(x0, cy - 13 * s, width, 26 * s, 13 * s);
      ctx.fillStyle = color;
      ctx.fill();
    };
    bar(x1 - x0, TRACK);
    if (value > 0) bar(Math.max((x1 - x0) * value, 26 * s), value >= 1 ? COLOR.ok : COLOR.accent);
  },

  // 알맞은 칸이 있는 막대(물기·불 세기): 지금 값(0~1)까지 colors 로 채우고, 알맞은 칸(zone)을 초록 테두리와 글로 표시한다.
  drawZoneBar(ctx, x0, x1, cy, level, zone, colors) {
    const s = this.s;
    const w = x1 - x0;
    const track = () => {
      ctx.beginPath();
      ctx.roundRect(x0, cy - 13 * s, w, 26 * s, 13 * s);
    };
    track();
    ctx.fillStyle = TRACK;
    ctx.fill();
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, colors[0]);
    g.addColorStop(1, colors[1]);
    ctx.save();
    track();
    ctx.clip();
    ctx.fillStyle = g;
    ctx.fillRect(x0, cy - 13 * s, w * level, 26 * s);
    ctx.restore();
    const zx = x0 + w * zone.from;
    const zw = w * (zone.to - zone.from);
    ctx.fillStyle = 'rgba(77, 87, 48, 0.22)';
    ctx.fillRect(zx, cy - 19 * s, zw, 38 * s);
    ctx.strokeStyle = COLOR.ok;
    ctx.lineWidth = 3 * s;
    ctx.strokeRect(zx, cy - 19 * s, zw, 38 * s);
    ctx.fillStyle = COLOR.ok;
    ctx.textAlign = 'center';
    setFont(ctx, 15 * s, 'display');
    ctx.fillText('알맞아요', zx + zw / 2, cy - 31 * s);
    ctx.fillStyle = COLOR.ink;
    ctx.fillRect(x0 + w * level - 2 * s, cy - 22 * s, 4 * s, 44 * s);
  },
};