# 사용한 자료와 출처

가톨릭대학교 컴퓨터그래픽스 5팀이 고강선사유적체험관 연계 교육 게임(선사시대 3D 토기 공방)을 만들면서 사용한 이미지, 글꼴, 소리, 라이브러리와 참고 자료의 출처를 정리한 문서이다. 비영리 교육 목적으로만 사용한다.

## 1. 이미지

| 파일 | 내용 | 출처·라이선스 |
|---|---|---|
| `public/images/workshop-bg.png` | 토기 제작 장면 배경(청동기 시대 움집 안의 토기 공방 그림) | AI 생성 이미지 — OpenAI Codex CLI 이미지 생성 기능으로 2026-11-04 생성. 사람·글자 없음. 체험관 담당자 회신([날짜]): 직접 제작한 캐릭터·삽화의 저작권은 체험관에 없음. AI 생성 표기를 유지함 |
| `public/images/characters/*.png` | 안내 캐릭터 무진·아리·다래의 전신·표정 그림 | AI 생성 이미지 — ChatGPT(OpenAI 이미지 생성 기능)로 팀원 [제작자 이름]이 2026-11-20에 제작. 설정과 프롬프트는 `public/images/characters/characters.md` 참고. 박물관 활동지 캐릭터와 무관한 창작 캐릭터 |
| `public/images/workshop-ui/*.png` | 제스처 안내 아이콘(gesture-*)과 버튼 질감(sand, terracotta, wood) | [제작 방식(AI 생성/직접 제작), 도구, 제작자, 날짜] |
| `assets/character_sheet.png` | 캐릭터 설정 시트(문서용, 게임에는 사용하지 않음) | [제작 방식, 제작자, 날짜] |
| `assets/research/*.jpg` | 현장조사 사진 6장(전시, 움집, 체험 공간). 게임에는 사용하지 않고 `docs/research/장예령.md`에만 사용 | 직접 촬영: 장예령, 고강선사유적체험관, 2026-10-30. 전시 사진은 출처를 표시하는 조건으로 비영리 목적에 사용(체험관 회신) |

## 2. 글꼴

| 파일 | 내용 | 출처·라이선스 |
|---|---|---|
| `public/fonts/GyunMyeongjo-Regular.otf`, `public/fonts/GyunMyeongjo-Bold.otf` | 제목·본문용 한글 글꼴 '균명조' | Copyright © 2026 이윤재. Gyun Font License 1.0 (`public/fonts/GYUN-LICENSE.txt`). 출처: https://ssayuz.github.io/gyun-fonts/ (noonnu.cc/font_page/2005), 받은 날짜 2026-11-23 |

## 3. 소리

| 파일 | 내용 | 출처·라이선스 |
|---|---|---|
| `public/sounds/bgm.mp3` | 전체 배경음악 | Pixabay Content License. 제작자 HarumachiMusic, 곡명 'Road Trip', 받은 날짜 2026-11-23. 출처: [페이지 주소] |
| `public/sounds/click.mp3` | 모든 버튼 클릭 효과음 | Pixabay Content License. 제작자 Universfield, 'Bubble Popping', 받은 날짜 2026-11-23. 출처: [페이지 주소] |
| `public/sounds/water.mp3` | 물 붓기 효과음 | Pixabay Content License. 제작자 freesound_community, 'Tap Water', 받은 날짜 2026-11-23. 출처: [페이지 주소] |
| `public/sounds/stone.mp3` | 불순물 집기 효과음 | Pixabay Content License. 제작자 freesound_community, 'Stone Dropping', 받은 날짜 2026-11-23. 출처: [페이지 주소] |
| `public/sounds/fire.mp3` | 토기 굽기 효과음 | Pixabay Content License. 제작자 SoundReality, 'Fire Sound', 받은 날짜 2026-11-23. 출처: [페이지 주소] |
| `public/sounds/dig.mp3` | 점토 캐기 효과음 | Pixabay Content License. 제작자 freesound_community, 'Digging V1'[곡명 확인], 받은 날짜 2026-11-25. 원본(digging-v1-27585)에서 한 부분을 잘라 음량을 조정함. 출처: [페이지 주소] |
| `public/sounds/knead.mp3` | 흙 반죽 효과음 | Pixabay Content License. 제작자 freesound_community, 'Muddy Footsteps'[곡명 확인], 받은 날짜 2026-11-25. 원본(muddy-footsteps-63214)에서 3초를 잘라 반복용으로 편집함. 출처: [페이지 주소] |
| `public/sounds/coil.mp3` | 흙띠 굴리기 효과음 | Pixabay Content License. 제작자 freesound_community, 'Handling Mud'[곡명 확인], 받은 날짜 2026-11-25. 원본(handling-mud-20418)에서 3초를 잘라 반복용으로 편집함. 출처: [페이지 주소] |

## 4. 라이브러리

| 이름 | 용도 | 라이선스 |
|---|---|---|
| Three.js | 3D 렌더링 | MIT License (https://threejs.org/) |
| Vite | 개발 서버와 빌드 | MIT License (https://vite.dev/) |

## 5. 참고한 자료

- 한국민족문화대백과사전 '부천 고강동 유적', '구멍무늬토기', '민무늬토기' 항목: 게임 속 역사 설명의 근거(`src/core/goals.js` 주석에 기재)
- 고강선사유적체험관 전시 설명(현장 방문 2026-10-30): 토기 종류와 특징 조사. 출처를 표시하는 조건으로 비영리 목적에 사용

## 6. 체험관 담당자 검토

체험관 담당자에게 두 차례 회신을 받았다. 

- 1차 회신(2026-11-16): 직접 제작한 캐릭터·삽화의 저작권은 체험관에 있지 않다. 게임 문구와 소품의 역사적 적절성은 내용을 보내면 검토해 준다. 전시 사진·문구는 출처를 명확히 표시하면 비영리 목적으로 활용할 수 있다. QR 코드로 본인 기기에 접속하는 방식이 좋겠다. 체험관 전용 Wi-Fi를 사용할 수 있다. 체험 시간은 4~5분이면 충분하다. 태블릿 제공 여부는 확인 중이다.
- 2차 회신(2026-11-25): 게임 문구와 소품의 역사 검토 결과.

| 검토 항목 | 회신 요지 | 게임 반영 |
|---|---|---|
| 제기형토기(두형) 설명 | 설명 적절 | 유지 |
| 제기형토기의 쓰임과 음식 | 정확한 쓰임은 확정하기 어려움 | "정확히 어떻게 썼는지는 아직 확실하지 않대"로 수정 |
| 공렬토기의 쓰임 | 적절 | 유지 |
| 재료 준비 순서 | 적절 | 유지 |
| 모닥불 굽기 | 적절하나 토기 위에 땔감을 덮어 굽는 설명 필요 | 굽기 대사에 "땔감을 덮고 불을 붙여 구우면" 추가 |
| 소품·배경 | 적절 | 유지 |
| 인물 호칭 | '도공'·'장인'은 맞지 않고 토기를 만드는 사람이 적절 | 무진 소개와 엔딩 대사에서 해당 표현을 뺌 |

(회신 요지는 담당자 회신 문서를 팀이 요약한 것이다.)

## 7. AI 도구 사용 내역

- 이미지: ChatGPT(OpenAI)와 OpenAI Codex CLI의 이미지 생성 기능으로 캐릭터와 배경 그림을 만들었다.
- 코드·문서: AI 코딩 도구(Claude)의 도움을 받아 설계 문서 초안, 코드 구현 보조, 대사 검토, 문서 정리 등 사용 범위 작업을 했다. 모든 결과물은 팀원이 검토·수정했다.