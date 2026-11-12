// 제작 장면의 재질과 삽화. 글자·도구 기호·터치 영역은 UI에서 따로 배치한다.
export function loadWorkshopArt(redraw) {
  const art = {};
  const names = ['sand', 'terracotta', 'wood', 'gesture-shape', 'gesture-hole', 'gesture-pattern', 'gesture-zoom'];
  for (const name of names) {
    const image = new Image();
    image.onload = () => {
      art[name] = image;
      redraw();
    };
    image.src = `${import.meta.env.BASE_URL}images/workshop-ui/${name}.png`;
  }
  return art;
}

// 모서리와 아래 턱은 고정하고 가운데 면만 늘린다. 목판은 매듭까지 끝 조각에 둔다.
export function drawSlab(ctx, art, material, x, y, w, h, scale, shallow = false) {
  if (w <= 0 || h <= 0) return;
  const image = art[material];
  if (!image) {
    ctx.fillStyle = { sand: '#e4bc91', terracotta: '#9d4625', wood: '#693f25' }[material];
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, Math.min(9 * scale, h / 2, w / 2));
    ctx.fill();
    return;
  }
  const wood = material === 'wood';
  const { width, height } = image;
  const sx = [0, width * .14, width * .86, width];
  const sy = [0, height * (wood ? .29 : .13), height * (wood ? .70 : .83), height];
  const edge = Math.min((wood ? 18 : 13) * scale, w / 3, h / 3);
  const end = wood ? Math.min(28 * scale, h / 3) : edge;
  const dx = [x, x + edge, x + w - edge, x + w];
  const dy = [y, y + end, y + h - end * (shallow ? .35 : 1), y + h];
  // 같은 픽셀 경계를 공유해 소수 배율에서도 조각 사이에 틈이 생기지 않게 한다.
  const matrix = ctx.getTransform();
  const align = (v, factor, offset) => (Math.round(v * factor + offset) - offset) / factor;
  const px = dx.map(v => align(v, matrix.a, matrix.e));
  const py = dy.map(v => align(v, matrix.d, matrix.f));
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 3; i++) {
      ctx.drawImage(image, sx[i], sy[j], sx[i + 1] - sx[i], sy[j + 1] - sy[j],
        px[i], py[j], px[i + 1] - px[i], py[j + 1] - py[j]);
    }
  }
}

// 목표 기형은 판정에 쓰는 높이별 반지름을 그대로 사용한다.
// 부분(받침 기둥 + 접시)이 있으면 부분 높이(고리 수) 비율대로 아래부터 이어 그린다.
export function drawGoalPot(ctx, goal, x, y, size) {
  if (!goal) return;
  const parts = goal.parts ?? [{ guide: goal.guide, rings: 64 }];
  const total = parts.reduce((h, p) => h + p.rings - 1, 0);
  // 점: [반지름, 높이(0~2)]
  const profile = parts.flatMap((p, n) => {
    const below = parts.slice(0, n).reduce((h, q) => h + q.rings - 1, 0);
    return p.guide.map((r, i) => [r, 2 * (below + (p.rings - 1) * i / (p.guide.length - 1)) / total]);
  });
  const widest = Math.max(...profile.map(([r]) => r));
  const k = size / Math.max(2 * widest, 2) * .87;
  const top = y - k;
  ctx.fillStyle = '#87502e';
  ctx.beginPath();
  profile.forEach(([r, h]) => ctx.lineTo(x - k * r, y + k - k * h));
  for (let i = profile.length - 1; i >= 0; i--) ctx.lineTo(x + k * profile[i][0], y + k - k * profile[i][1]);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(x, top, k * profile.at(-1)[0], k * .14, 0, 0, 2 * Math.PI);
  ctx.fillStyle = '#442b17';
  ctx.fill();
  if (goal.holes) {
    ctx.fillStyle = '#f8e6bf';
    for (const offset of [-.75, -.38, 0, .38, .75]) {
      ctx.beginPath();
      ctx.arc(x + k * offset, top + k * .29, k * .09, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
}
