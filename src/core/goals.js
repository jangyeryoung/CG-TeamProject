// ──────────────────────────────────────────────────────────────────────────
// 레벨 데이터(조건·대사)
// 아래 조건은 모두 동작 확인용 예시이며 실제 유물을 근거로 한 정답 기준이 아니다.
// 박물관 자료가 정해지면 이 배열의 조건과 요약 문장만 고치면 된다. 게임마다 이 중 한 레벨을 무작위로 골라 그 레벨만 한다.
//
// 화면(힌트 드롭다운·결과창)에는 조건 종류마다 요약 문장 한 줄만 보이고,
// 판정은 그 줄에 속한 세부 조건을 모두 본다. 세부 조건을 정할 때 요약 문장도 함께 적는다.
//
// name      : 토기 이름(제작 화면 왼쪽 위 제목, 결과창 머리)
// description: 무엇을 만들어야 하는지 한두 문장(제작 화면 왼쪽 위 설명)
// intro     : 레벨 설명 대사(한 줄씩 보여 줌). 대사 형식은 아래 '대사' 참고
// praise    : 성공한 결과창에서 무진이 말풍선으로 하는 칭찬 대사 하나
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
//             ring      { cover } 구멍 자리(둘레를 따라 고르게 나눈 칸) 중 cover 비율 이상을 뚫어야 통과(예: 0.8 = 80%)
// patterns  : (생략 가능) { none: true } 무늬를 새기지 않아야 통과 — 화면 문장 '무늬가 없어요'
// parts     : (생략 가능) 따로 빚어 이어 붙이는 두 부분(아래, 위). 있으면 레벨의 guide·shape 대신 부분마다
//             { name, description, rings, guide, shapeText, shape } 를 둔다. rings 는 그 부분을 쌓을 수 있는 고리 수
//             (BASE_RINGS + STACK_RINGS × n, 높이 = 2.0 × (rings - 1) / 63). guide 는 그 부분 높이의 0~100% 기준.
//             제작은 모양(두 부분을 오가며 빚기) → 붙이기(위 부분을 끌어 내려 아래 부분에 붙임) → 다듬기 단계다.
//             shape 의 outline 규칙에 regions(4개)를 주면 고칠 부위 이름을 바꾼다(높이 0~30·30~60·60~80·80~100%).
//
// 허용 범위는 터치 조작을 고려해 넉넉하게 잡는다(모양은 처음 값의 1.5배, 구멍 위치는 2배).
// ──────────────────────────────────────────────────────────────────────────

// 모든 허용 오차에 곱하는 값. 터치 조작이 어렵다면 키워서 한꺼번에 느슨하게 한다.
export const TOLERANCE_SCALE = 1.0;

// ── 대사(스토리·레벨 설명·결과창 칭찬·엔딩) ─────────────────────
// 대사 하나 = { who, face, text }. 화면을 누를 때마다 다음 대사로 넘어간다.
//   who  : 말하는 캐릭터 'mujin'(안내하는 어른 무진) | 'ari'(어린 탐험가 아리) | 'darae'(마을 소녀 다래)
//          | 'buddy'(그 레벨의 길잡이 아이: 레벨 데이터 buddy. 공렬토기는 다래, 제기형 토기는 아리)
//   face : 표정 그림(public/images/characters/{who}-{face}.png)
//          무진 smile·explain·cheer·think·talk, 아리·다래 laugh·surprised·think·explain·talk
//   text : 말풍선 글. 초등학생이 읽기 쉽게 짧게(한두 문장)
// who 없이 글자만 적어도 된다(그러면 예전처럼 글만 보인다).
// 역사 내용 근거: 한국민족문화대백과사전 '부천 고강동 유적'·'구멍무늬토기'·'민무늬토기' 항목.

// 레벨마다 길잡이 아이(buddy) 한 명만 나온다: 공렬토기는 다래, 제기형 토기는 아리. 스토리·엔딩의 'buddy' 가 그 아이로 바뀐다.
// 스토리(시작하기 뒤): 길잡이 아이가 마을과 시대, 토기 이야기를 들려주고 무진이 제작을 부탁한다.
export const STORY = [
  { who: 'buddy', face: 'surprised', text: '어? 처음 보는 친구네! 고리울 마을에 온 걸 환영해!' },
  { who: 'buddy', face: 'explain', text: '여기는 지금부터 약 3,000년 전, 청동기 시대 마을이야. 언덕 위에 움집을 짓고 모여 살아.' },
  { who: 'buddy', face: 'talk', text: '반달 모양 돌칼로 곡식을 거두고, 돌도끼로 나무를 베지.' },
  { who: 'buddy', face: 'think', text: '그런데 거둔 곡식은 어디에 담고, 음식은 어디에 끓일까?' },
  { who: 'buddy', face: 'explain', text: '그래서 우리 마을 사람들은 흙을 빚어 불에 구운 토기를 써.' },
  { who: 'mujin', face: 'smile', text: '허허, 새 친구가 왔구나. 나는 무진이라고 한단다. 이 마을에서 토기를 만들고 있지.' },
  { who: 'mujin', face: 'explain', text: '오늘은 나랑 같이 토기를 빚어 보자꾸나!' },
];

// 제작 단계 말풍선(docs/scenario.md 5장). 단계가 시작되면 위 가운데 안내 카드 자리에서 캐릭터가 차례로 말하고
// (한 말풍선에 MAKE_TALK_MS 씩), 다 말하면 같은 자리에 그 도구의 조작 방법(game/texts.js HINTS)이 남는다.
// 'buddy' 는 그 레벨의 길잡이 아이(공렬토기 다래, 제기형 토기 아리)로 바뀐다.
export const MAKE_TALK_MS = 4000;
// 재료 준비 장면 말풍선(docs/scenario.md 5장 '흙 반죽 시작'·'반죽 중'). 이름은 core/prep.js 의 PREP_STEPS 와 같다.
// 대사가 없는 장면(점토 캐기·물 넣기·흙띠)은 처음부터 할 일 안내(game/texts.js PREP)만 보인다.
export const PREP_TALK = {
  sift: [{ who: 'mujin', face: 'explain', text: '먼저 흙 속의 큰 돌이나 불순물을 골라내고, 잘 섞어 반죽해 보렴.' }],
  knead: [{ who: 'buddy', face: 'laugh', text: '만져 보니 흙이 점점 한 덩어리로 뭉쳐 가네!' }],
};
export const MAKE_TALK = {
  shape: [
    { who: 'mujin', face: 'explain', text: '흙을 길게 늘여 만든 띠를 하나씩 이어 쌓아 보자꾸나.' },
    { who: 'mujin', face: 'smile', text: '띠와 띠 사이가 벌어지지 않게 이어 붙이는 게 중요하단다.' },
  ],
  join: [
    { who: 'mujin', face: 'explain', text: '접시를 아래로 끌어 내려 받침 기둥 위에 붙여 보렴.' },
    { who: 'mujin', face: 'smile', text: '받침이 한쪽으로 기울지 않는지도 확인해 보렴.' },
  ],
  smooth: [{ who: 'buddy', face: 'think', text: '겉면을 만져 보니 울퉁불퉁한 부분이 보여! 어디부터 다듬을까?' }],
  decorate: [{ who: 'mujin', face: 'explain', text: '작은 자국은 입구 바로 아래에 내 보렴. 간격도 살펴보자.' }],
  fire: [
    { who: 'mujin', face: 'explain', text: '잘 마른 그릇 위에 땔감을 덮고 불을 붙여 구우면 단단한 토기로 변해 가지.' },
    { who: 'buddy', face: 'laugh', text: '우와! 우리가 만든 그릇이 어떤 모습일지 궁금해!' },
  ],
};

// 부분이 있는 레벨(제기형 토기)의 모양·다듬기 단계 말풍선. MAKE_TALK 의 같은 이름 대사 대신 쓰인다(ui/make-screen.js).
export const MAKE_TALK_PARTS = {
  shape: [
    { who: 'mujin', face: 'explain', text: '제기형 토기는 받침 기둥과 접시, 두 부분을 따로 만든단다.' },
    { who: 'mujin', face: 'explain', text: '먼저 받침 기둥부터 쌓기를 눌러 쌓고, 옆면을 당겨 모양을 잡아 보렴.' },
    { who: 'buddy', face: 'talk', text: '기둥을 끝까지 쌓으면 접시 만들기로 넘어가! 그때 접시도 만들자!' },
    { who: 'mujin', face: 'smile', text: "두 부분을 다 만들면 '다음 단계'를 눌러 하나로 붙이자꾸나." },
  ],
  smooth: [{ who: 'buddy', face: 'think', text: '이제 한 덩어리가 됐어! 붙인 자리를 문질러 매끈하게 다듬자.' }],
};

// 결과창에서 실패했을 때 무진의 말: 첫 문장 + 고칠 곳(판정 코드 judge.js 가 만든 안내, 최대 2개) + 끝 문장.
// 고칠 곳 안내는 '…해 주세요' 말투라 무진의 말투('…해 주렴')로 바꿔 넣는다(game/stages/result.js).
export const RETRY = {
  who: 'mujin',
  face: 'think',
  first: '음, 조금 아쉽구나!',
  last: "'처음부터 다시'를 눌러 한 번 더 해 보자꾸나!",
};

// 엔딩(결과창의 마치기 뒤)
export const ENDING = [
  { who: 'mujin', face: 'cheer', text: '정말 잘 해냈구나! 이제 토기가 어떻게 만들어지는지 알게 되었어.' },
  { who: 'mujin', face: 'explain', text: '흙을 캐고, 반죽하고, 쌓아 올리고, 불에 굽고. 옛사람들도 이렇게 토기를 만들었단다.' },
  { who: 'buddy', face: 'laugh', text: '네가 만든 토기는 마을 사람들이 소중히 쓸 거야! 또 놀러 와, 기다릴게!' },
];

export const LEVELS = [
  {
    id: 'level-2-holes',
    name: '공렬토기',
    buddy: 'darae', // 이 레벨의 길잡이 아이(스토리·레벨 설명·엔딩)
    intro: [
      { who: 'darae', face: 'explain', text: '이건 공렬토기야. 입구 바로 아래에 동그란 구멍이 한 줄로 나 있지?' },
      { who: 'darae', face: 'talk', text: '구멍무늬토기라고도 해. 이 무렵 한반도 곳곳에서 쓰는 토기야.' },
      { who: 'darae', face: 'think', text: '이 토기는 어디에 쓸까? 불에 올려 곡식이나 음식을 끓이고, 곡식을 담아 두기도 해.' },
      { who: 'mujin', face: 'explain', text: '위로 갈수록 넓게 벌어지게 빚고, 입구 아래 둘레를 따라 구멍을 쭉 뚫어 주렴.' },
    ],
    praise: { who: 'mujin', face: 'cheer', text: '훌륭하구나! 입구 아래 구멍이 가지런해. 곡식을 담아 보관하거나 맛있는 음식을 끓이기 딱 좋겠어!' },
    description: '위로 갈수록 넓게 벌어지는 토기를 만들고, 입구 아래 둘레를 따라 구멍을 쭉 뚫어요.',
    guide: [0.55, 0.7, 0.82, 0.92, 1.0, 1.07, 1.13, 1.18, 1.22, 1.25, 1.27],
    shapeText: '위로 갈수록 넓게 벌어져요',
    shape: [{ outline: true, tolerance: 0.075 }],
    holes: {
      text: '토기의 입구 아래 둘레를 따라 구멍이 쭉 있어요',
      count: [1, Infinity],
      ring: { cover: 0.8 },
      band: { from: 0.80, to: 0.94, label: '입구 바로 아래', tolerance: 0.06 },
    },
  },
  {
    id: 'level-3-pedestal',
    name: '제기형 토기',
    buddy: 'ari', // 이 레벨의 길잡이 아이(스토리·레벨 설명·엔딩)
    intro: [
      { who: 'ari', face: 'explain', text: '이건 제기형 토기야. 굽이 달린 접시 모양 그릇이지.' },
      { who: 'ari', face: 'talk', text: '굽 위에 둥근 접시가 얹힌 모양이라 기둥 위에 그릇이 올라간 것 같아.' },
      { who: 'ari', face: 'think', text: '어디에 썼냐고? 정확히 어떻게 썼는지는 아직 확실하지 않대.' },
      { who: 'ari', face: 'explain', text: '그래도 남아 있는 모양을 보며 우리도 직접 만들어 보자!' },
      { who: 'mujin', face: 'explain', text: '받침 기둥과 접시를 따로 빚은 다음 이어 붙이자꾸나.' },
      { who: 'mujin', face: 'smile', text: '다 붙이면 이음매를 매끈하게 다듬어 주렴.' },
    ],
    praise: { who: 'mujin', face: 'cheer', text: '훌륭하구나! 접시와 기둥이 단단히 붙었어. 모양이 아주 반듯하구나!' },
    description: '받침 기둥과 접시를 따로 빚고, 이어 붙여 다듬어요.',
    parts: [
      {
        name: '받침 기둥',
        description: '받침 기둥을 빚어요. 바닥에서 완만하게 좁아지며 위로 곧게 올라가요.',
        rings: 40,
        guide: [0.7, 0.62, 0.54, 0.48, 0.44, 0.41, 0.39, 0.38, 0.38, 0.39, 0.4],
        shapeText: '받침 기둥: 바닥은 넓고 기둥은 좁아요',
        shape: [{ outline: true, tolerance: 0.075, regions: ['바닥 쪽을', '기둥 아래쪽을', '기둥 위쪽을', '기둥 끝을'] }],
      },
      {
        name: '접시',
        description: '접시를 빚어요. 위로 갈수록 넓게 벌어지는 얕은 접시예요.',
        rings: 24,
        guide: [0.4, 0.48, 0.58, 0.7, 0.82, 0.94, 1.05, 1.14, 1.21, 1.26, 1.28],
        shapeText: '접시: 위로 갈수록 넓게 벌어져요',
        shape: [{ outline: true, tolerance: 0.075, regions: ['접시 바닥을', '접시 아래쪽을', '접시 위쪽을', '접시 입구를'] }],
      },
    ],
  },
];