import { setFont, wrapText, drawLines } from './text.js';
import { COLOR, measureCtx, roundRect } from './base.js';

// 캐릭터 말풍선(스토리·레벨 설명·엔딩·결과창). 대사는 core/goals.js 에 { who, face, text } 로 적는다.
// 캐릭터 그림은 public/images/characters/{who}-{face}.png (배경 투명). 그림이 오기 전에는 말풍선만 보인다.

// 말하는 사람 이름(말풍선 위에 작게)
export const SPEAKERS = { mujin: '무진', ari: '아리', darae: '다래' };
// 캐릭터마다 있는 표정 그림. talk 는 상반신 설명 자세, full 은 전신.
const FACES = {
  mujin: ['smile', 'explain', 'cheer', 'think', 'talk', 'full'],
  ari: ['laugh', 'surprised', 'think', 'explain', 'talk', 'full'],
  darae: ['laugh', 'surprised', 'think', 'explain', 'talk', 'full'],
};

const images = new Map();
const listeners = new Set();

function load(who, face) {
  const key = `${who}-${face}`;
  if (!images.has(key) && typeof Image !== 'undefined') {
    const img = new Image();
    img.onload = () => listeners.forEach((fn) => fn());
    img.src = `${import.meta.env.BASE_URL}images/characters/${key}.png`;
    images.set(key, img);
  }
  return images.get(key) ?? null;
}

// 대사를 넘길 때 그림이 늦게 뜨지 않도록 처음에 모두 불러 둔다.
for (const [who, faces] of Object.entries(FACES)) faces.forEach((face) => load(who, face));

// 그림이 하나 다 불러와질 때마다 부른다(패널을 다시 그리게).
export function onCharacterLoad(fn) {
  listeners.add(fn);
}

// 다 불러온 그림만 돌려준다(아직이면 null).
export function characterImage(who, face) {
  const img = load(who, FACES[who]?.includes(face) ? face : 'talk');
  return img && img.complete && img.naturalWidth ? img : null;
}

// 예전처럼 글자만 적은 대사도 받는다(말하는 사람 없이 글만 보인다).
export function speechOf(line) {
  if (!line) return null;
  return typeof line === 'string' ? { text: line } : line;
}

// 말풍선 배치: 너비 w 안에서 줄바꿈한 결과와 높이. font: { size, lh, nameSize }
export function measureBubble(speech, w, S, font) {
  const pad = S(24);
  setFont(measureCtx, font.size, 'display');
  const lines = wrapText(measureCtx, speech.text, w - 2 * pad);
  const nameH = SPEAKERS[speech.who] ? Math.round(font.nameSize * 1.5) : 0;
  return { pad, lines, nameH, w, h: 2 * pad + nameH + lines.length * font.lh, font };
}

// 그림을 상자(box) 안에 비율을 지켜 넣는다. 아래쪽 가운데에 붙인다(바닥에 서 있는 것처럼).
export function drawCharacter(ctx, img, box) {
  if (!img) return;
  const k = Math.min(box.w / img.naturalWidth, box.h / img.naturalHeight);
  const w = img.naturalWidth * k;
  const h = img.naturalHeight * k;
  ctx.drawImage(img, box.x + (box.w - w) / 2, box.y + box.h - h, w, h);
}

// 말풍선 그리기. b: { x, y } + measureBubble 결과, tip: 꼬리 끝 { x, y }, side: 꼬리가 나오는 변 'left' | 'bottom'
export function drawBubble(ctx, s, speech, b, tip, side) {
  const half = 16 * s;
  const base = side === 'left'
    ? [{ x: b.x + 3 * s, y: tip.y - half }, { x: b.x + 3 * s, y: tip.y + half }]
    : [{ x: tip.x - half, y: b.y + b.h - 3 * s }, { x: tip.x + half, y: b.y + b.h - 3 * s }];
  const tail = () => {
    ctx.beginPath();
    ctx.moveTo(base[0].x, base[0].y);
    ctx.lineTo(tip.x, tip.y);
    ctx.lineTo(base[1].x, base[1].y);
    ctx.closePath();
  };
  ctx.save();
  ctx.fillStyle = '#fffaf0';
  ctx.strokeStyle = COLOR.line;
  ctx.lineWidth = 3 * s;
  ctx.lineJoin = 'round';
  // 꼬리(테두리 포함) → 풍선 → 꼬리 안쪽을 한 번 더 칠해 풍선 테두리가 꼬리 밑동에서 끊겨 보이게 한다.
  tail();
  ctx.fill();
  ctx.stroke();
  ctx.shadowColor = 'rgba(70, 40, 20, 0.18)';
  ctx.shadowBlur = 12 * s;
  ctx.shadowOffsetY = 4 * s;
  roundRect(ctx, b.x, b.y, b.w, b.h, 22 * s);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.stroke();
  tail();
  ctx.fill();

  ctx.textAlign = 'left';
  let y = b.y + b.pad;
  const name = SPEAKERS[speech.who];
  if (name) {
    ctx.fillStyle = COLOR.accent;
    setFont(ctx, b.font.nameSize, 'display');
    drawLines(ctx, [name], b.x + b.pad, y, b.nameH);
    y += b.nameH;
  }
  ctx.fillStyle = COLOR.ink;
  setFont(ctx, b.font.size, 'display');
  drawLines(ctx, b.lines, b.x + b.pad, y, b.font.lh);
  ctx.restore();
}
