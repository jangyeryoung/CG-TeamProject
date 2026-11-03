// 텍스트 텍스처용 도우미: 2D 캔버스에 한글을 그리고 줄바꿈한다.

export const FONT_FAMILY = '"Pretendard", "Noto Sans KR", "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';

export function setFont(ctx, size, weight = 500) {
  ctx.font = `${weight} ${size}px ${FONT_FAMILY}`;
}

// 너비에 맞춰 줄을 나눈다. 띄어쓰기 단위로 나누고, 한 단어가 너무 길면 글자 단위로 자른다.
export function wrapText(ctx, text, maxWidth) {
  const lines = [];
  for (const paragraph of String(text).split('\n')) {
    let line = '';
    for (const word of paragraph.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= maxWidth) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      for (const ch of word) {
        if (line && ctx.measureText(line + ch).width > maxWidth) {
          lines.push(line);
          line = '';
        }
        line += ch;
      }
    }
    lines.push(line);
  }
  return lines;
}

// 줄 목록을 그리고 다음 줄의 y 를 돌려준다. (textBaseline = 'top' 기준)
export function drawLines(ctx, lines, x, y, lineHeight) {
  lines.forEach((line, i) => ctx.fillText(line, x, y + i * lineHeight));
  return y + lines.length * lineHeight;
}
