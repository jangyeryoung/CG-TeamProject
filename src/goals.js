// ──────────────────────────────────────────────────────────────────────────
// 레벨 데이터(조건·대사)
// 아래 조건은 모두 동작 확인용 예시이며 실제 유물을 근거로 한 정답 기준이 아니다.
// 박물관 자료가 정해지면 이 배열의 조건과 요약 문장만 고치면 된다. 레벨 순서는 고정(1 → 2 → 3).
//
// 화면(힌트 드롭다운·결과창)에는 조건 종류마다 요약 문장 한 줄만 보이고,
// 판정은 그 줄에 속한 세부 조건을 모두 본다. 세부 조건을 정할 때 요약 문장도 함께 적는다.
//
// name      : 토기 이름(제작 화면 왼쪽 위 제목, 결과창 머리)
// description: 무엇을 만들어야 하는지 한두 문장(제작 화면 왼쪽 위 설명)
// intro     : 레벨 설명 대사(한 줄씩 보여 줌)
// guide     : 높이 0%, 10%, …, 100% 지점의 바깥 반지름 11개 (월드 단위, 도자기 높이 = 2.0)
//             힌트의 점선 그림, '전체 윤곽' 비교, 고칠 부위를 고르는 기준으로 쓰인다.
// shapeText : 모양 조건 요약 문장(예: '몸통이 둥글어요')
// shape     : { feature, target, tolerance }  — feature 이름은 judge.js 의 FEATURES 참고
//             { outline: true, tolerance }     — guide 와 전체 윤곽 비교(높이 대비 RMS 오차)
// holes     : (생략 가능) text      구멍 조건 요약 문장(예: '토기의 입술 아래에 구멍이 있어요')
//             count     개수 또는 [최소, 최대] ('N개 이상'은 [N, Infinity])
//             size      'small' | 'medium' | 'large' 또는 그 배열 (생략하면 크기 무관)
//             band      { from, to, label, tolerance? } 구멍 중심이 있어야 할 높이 비율
//             level     구멍들의 높이 차 허용 범위(높이 비율, 생략 가능)
// patterns  : (생략 가능) { none: true } 무늬를 새기지 않아야 통과 — 화면 문장 '무늬가 없어요'
// foot      : (생략 가능) 처음부터 붙어 있는 굽다리 { height, topRadius, bottomRadius } (임시값)
//
// 허용 범위는 터치 조작을 고려해 넉넉하게 잡는다(모양은 처음 값의 1.5배, 구멍 위치는 2배).
// ──────────────────────────────────────────────────────────────────────────

// 모든 허용 오차에 곱하는 값. 터치 조작이 어렵다면 키워서 한꺼번에 느슨하게 한다.
export const TOLERANCE_SCALE = 1.0;

// 스토리·레벨 설명·엔딩 문구는 흐름 확인용 임시 문구다.
export const STORY = [
  '아주 먼 옛날, 사람들은 흙으로 그릇을 빚었어요.',
  '그릇이 있으면 곡식을 담고 음식을 끓일 수 있었지요.',
  '우리도 옛사람처럼 토기를 만들어 봐요!',
];

export const ENDING = [
  '토기 세 개를 모두 만들었어요!',
  '옛사람들도 이렇게 흙을 빚어 그릇을 만들었답니다.',
  '함께 만들어 줘서 고마워요.',
];

export const LEVELS = [
  {
    id: 'level-1-plain',
    name: '민무늬토기',
    intro: ['민무늬토기는 무늬가 없는 토기예요.', '겉면을 매끈하게 두고 모양만 빚어요.'],
    description: '몸통이 둥글고 목이 잘록한 토기를 만들어요. 무늬는 새기지 않아요.',
    guide: [0.5, 0.66, 0.78, 0.85, 0.86, 0.82, 0.72, 0.56, 0.45, 0.44, 0.52],
    shapeText: '몸통이 둥글고 목이 잘록해요',
    shape: [
      { feature: 'mouthRatio', target: 0.6, tolerance: 0.15 },
      { feature: 'neckRatio', target: 0.5, tolerance: 0.15 },
      { feature: 'bodyWidth', target: 0.86, tolerance: 0.18 },
    ],
    patterns: { none: true },
  },
  {
    id: 'level-2-holes',
    name: '공렬토기',
    intro: ['공렬토기는 입구 아래에 구멍이 줄지어 있어요.', '구멍을 한 줄로 나란히 뚫어 봐요.'],
    description: '위로 갈수록 넓게 벌어지는 토기를 만들고, 입구 아래에 구멍을 뚫어요.',
    guide: [0.55, 0.7, 0.82, 0.92, 1.0, 1.07, 1.13, 1.18, 1.22, 1.25, 1.27],
    shapeText: '위로 갈수록 넓게 벌어져요',
    shape: [{ outline: true, tolerance: 0.075 }],
    holes: {
      text: '토기의 입술 아래에 구멍이 있어요',
      count: [5, Infinity],
      band: { from: 0.78, to: 0.92, label: '입구 바로 아래', tolerance: 0.06 },
    },
  },
  {
    id: 'level-3-pedestal',
    name: '제기형 토기',
    intro: ['제기형 토기는 받침 위에 올린 그릇이에요.', '받침은 이미 붙어 있어요.', '그 위의 몸통을 빚어 봐요.'],
    description: '받침 위에 아래쪽이 볼록한 토기를 만들어요.',
    guide: [0.62, 0.8, 0.9, 0.92, 0.9, 0.84, 0.76, 0.68, 0.62, 0.6, 0.62],
    shapeText: '아래쪽이 볼록해요',
    shape: [
      { feature: 'bodyWidth', target: 0.9, tolerance: 0.18 },
      { feature: 'baseRatio', target: 0.67, tolerance: 0.18 },
      { feature: 'bellyHeight', target: 0.33, tolerance: 0.18 },
    ],
    foot: { height: 0.45, topRadius: 0.32, bottomRadius: 0.62 },
  },
];
