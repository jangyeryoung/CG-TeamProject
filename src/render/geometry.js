// 회전체 메시에 함께 쓰는 격자 인덱스와 둘레 분할.

export const SEGMENTS = 96; // 둘레 분할 수

// rows × (cols + 1) 격자 정점(행마다 cols + 1 개)을 잇는 삼각형 인덱스
export function gridIndex(rows, cols) {
  const index = [];
  for (let k = 0; k < rows - 1; k++) {
    for (let j = 0; j < cols; j++) {
      const a = k * (cols + 1) + j;
      const b = a + cols + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return index;
}

export const COS = new Float32Array(SEGMENTS + 1);
export const SIN = new Float32Array(SEGMENTS + 1);
for (let j = 0; j <= SEGMENTS; j++) {
  COS[j] = Math.cos((j / SEGMENTS) * Math.PI * 2);
  SIN[j] = Math.sin((j / SEGMENTS) * Math.PI * 2);
}
