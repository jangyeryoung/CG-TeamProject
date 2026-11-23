// 텍스트 텍스처용 도우미: 2D 캔버스에 한글을 그리고 줄바꿈한다.

export const FONT_FAMILY = '"Gyun", "Pretendard", "Noto Sans KR", "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';

// 제목·버튼·말풍선(큰 글씨)용: 같은 균명조의 굵은 글씨(Bold)로 그린다.
const DISPLAY_FAMILY = FONT_FAMILY;

// weight 에 'display' 를 주면 둥근 제목 글꼴로 그린다.
export function setFont(ctx, size, weight = 500) {
  ctx.font = weight === 'display' ? `700 ${size}px ${DISPLAY_FAMILY}` : `${weight} ${size}px ${FONT_FAMILY}`;
}

// 둥근 글꼴을 불러온다. 실패해도 기본 글꼴로 계속 동작한다.
export function loadDisplayFont() {
  const base = import.meta.env.BASE_URL;
  const faces = [
    new FontFace('Gyun', `url(${base}fonts/GyunMyeongjo-Regular.otf)`, { weight: '400' }),
    new FontFace('Gyun', `url(${base}fonts/GyunMyeongjo-Bold.otf)`, { weight: '700' }),
  ];
  return Promise.all(
    faces.map((face) =>
      face
        .load()
        .then((f) => document.fonts.add(f))
        .catch(() => {})
    )
  );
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
