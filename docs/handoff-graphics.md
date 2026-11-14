# 인수인계: 그래픽스·셰이더

- 작성일: 2026-11-12
- 대상: 라이팅·셰이더·재질을 맡을 팀원
- 기준 코드: `main` 브랜치 `2501362` (쌓기 낙하 애니메이션까지 반영)
- 관련 문서: [flow.md](flow.md)(게임 흐름·단계 결정), [performance.md](performance.md)(성능 측정·기기 확인)

## 0. 할 일 요약

| # | 할 일 | 상태 | 주로 고칠 파일 |
|---|---|---|---|
| 1 | 단계(장면)마다 알맞은 라이팅·셰이더로 완성도 높이기: 재료 준비(추가 예정), 모양 잡기, 다듬기, 구멍(·무늬), 굽기, 결과창 | 시작 전 | `render/lighting.js`, `render/clay-material.js`, `game/phases.js`(`setPhase`) |
| 2 | 굽기 진행도에 따라 토기 색이 단계적으로 바뀌게 | 단순 선형 보간만 있음 | `render/campfire.js`(`Campfire.update`), `render/clay-material.js` |
| 3 | 결과창에서 구운 토기의 텍스처·셰이더 입히기 | 시작 전 | `render/clay-material.js`, `game/stages/result.js`(`finish`), `render/props.js`(선반) |
| 4 | 토기 메시 세 개(빚는 토기, 레벨 3 받침 기둥, 쌓기 때 떨어지는 고리)의 겉모습 맞추기 | 떨어지는 고리만 다른 재질 | `render/clay-material.js`, `render/drop-ring.js`, `game/world.js`(`standView`) |

자세한 완료 기준은 3장, 건드릴 때 지켜야 할 것은 4장에 있다.

## 1. 실행

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # node --test tests/ (판정·흐름·단면 계산 테스트, 렌더링은 테스트하지 않음)
```

- 개발 서버에서는 시작화면 왼쪽 위에 **레벨 1·2·3 바로가기** 버튼이 있다(배포 빌드에는 없음). 레벨 설명 화면에서 오른쪽 아래 '건너뛰기'를 누르면 바로 제작 장면이다.
- 굽기·결과창을 빨리 보려면: 모양 단계에서 '쌓기'를 끝까지 누른 뒤 '다음 단계'를 연달아 누르면 굽기 단계로 간다. 모닥불을 누르고 있다가 불 세기를 '알맞아요' 칸에 10초 맞추면 결과창이 뜬다.

## 2. 지금 렌더링 구조

### 2.1 파일 지도

`src/` 는 역할별 폴더로 나뉘어 있다. **그래픽스 작업은 거의 `render/` 안에서 끝난다.**

| 폴더 | 내용 | 주로 고치는 사람 |
|---|---|---|
| `core/` | 순수 계산: 단면 모양·구멍 판정(`pottery.js`), 판정(`judge.js`), 레벨 데이터(`goals.js`), 굽기 수치(`fire.js`) 등. Node 테스트 대상, 화면과 무관 | 게임 규칙 |
| `render/` | 3D 그래픽스(아래 표) | **그래픽스·셰이더** |
| `ui/` | 2D 캔버스 UI. 3D 장면 위에 **따로 된 씬(`ui.scene`)으로 겹쳐** 그린다 | UI |
| `game/` | 게임 진행. 단계별 동작은 `game/stages/`(모양 `shape`·쌓기 `stack`·다듬기 `smooth`·구멍 `hole`·무늬 `pattern`·붙이기 `join`·굽기 `fire`·결과 `result`) | 게임 진행 |

`render/` 파일:

| 파일 | 내용 |
|---|---|
| `scene.js` `Stage` | 렌더러(ACES 톤 매핑, 그림자 켬, MSAA), 카메라(궤도), 배경 그림 |
| `lighting.js` | **장면 조명 3개**. `Stage` 에서 `this.lights`(`hemi`·`key`·`rim`)로 꺼내 바꿀 수 있다 |
| `props.js` | 물레 받침, 결과창 완성품 선반 |
| `clay-material.js` | **토기 셰이더**(`createClayMaterial`) |
| `pottery-view.js` `PotteryView` | 토기 메시(회전체, 매번 정점 재계산), 정점 속성 `shade`, 구멍 절단면 메시 |
| `drop-ring.js` `DropRing` | 쌓기 때 위에서 떨어지는 흙 고리 |
| `marks.js` `SurfaceMarks` | 편집 표시(잡은 영역·구멍 미리보기·구멍 자리). 조명 영향 없음(`MeshBasicMaterial`, `toneMapped: false`) |
| `pattern-texture.js` `PatternTexture` | 무늬 홈 깊이 텍스처(캔버스 1024×512, 펼친 바깥 벽) |
| `campfire.js` `Campfire` | 노천 소성 불 자리(얕은 구덩이·바닥에 깐 땔감·둘레에 기댄 짚단과 잔가지·불꽃·점광원), 굽기 장면의 바깥 공터 배경, **굽기 중 토기 색 변화** |
| `geometry.js` | 회전체 메시가 함께 쓰는 격자 인덱스·둘레 분할 |
| `prep-clay.js` | 재료 준비 장면의 흙: 눌리고 파이는 흙덩이(`ClayBlob`), 굴려 늘이는 흙띠(`ClayCoil`). 정점 색으로 물기·얼룩 표현 |
| `prep-outdoor.js` `Riverbank` | 재료 준비 1(점토 캐기): 하늘·땅·강·나무와 점토 둔덕, 돌괭이, 바구니 |
| `prep-workshop.js` `Workbench` | 재료 준비 2~5: 흙바닥·나무 작업판, 불순물, 물바가지·물줄기, 흙띠 |

3D 객체는 `game/world.js` 에서 한 번 만들어 게임 모듈이 함께 쓴다.

### 2.2 조명 (`render/lighting.js`)

모든 단계가 같은 조명을 쓴다. 단계별로 바꾸는 코드는 아직 없다.

| 조명 | 값 | 역할 |
|---|---|---|
| `HemisphereLight` | 하늘 `0xfff4e6` / 땅 `0x6b4a35`, 1.1 | 전체 밝기 |
| `DirectionalLight` key | 흰색 2.4, 위치 (3, 6, 4), **그림자 1024²** | 주광. 그림자 카메라 범위 ±2.6 |
| `DirectionalLight` rim | `0xffe2c4` 0.8, 위치 (−4, 3, −3) | 뒤쪽 윤곽광 |
| `PointLight` (`render/campfire.js`) | `0xff7a2a`, 세기 = 불 세기 × 10 | 굽기 단계에만 |

배경은 2D 그림(`public/images/workshop-bg.png`)을 흐리고 어둡게 해서 `scene.background` 로 쓴다. 환경맵(`scene.environment`)은 없다.

### 2.3 토기 셰이더 (`render/clay-material.js` `createClayMaterial`)

`MeshStandardMaterial`(색 `0xb8714a`, roughness 0.88)에 `onBeforeCompile` 로 코드를 끼워 넣은 형태다.

- **정점 속성 `shade`**: 안쪽 벽이 깊을수록 어둡게 미리 구운 값(바깥 벽 1, 안쪽 0.3~0.72). 셰이더에서 `vShade` 로 받는다. 바깥 벽 판별(`step(0.99, vShade)`)에도 쓴다.
- **`vLocal`**: 로컬 좌표. 각도 `atan(z, x)` 와 높이 `y` 로 표면 좌표를 만든다(UV 없음).
- **구멍**: `uHoles[16]`(높이, 각도, 반지름, 그 높이의 바깥 반지름)로 픽셀마다 구멍 안이면 `discard`, 경계는 `alphaToCoverage` 로 부드럽게.
- **무늬**: `uPattern` 텍스처의 홈 깊이로 색을 어둡게 하고 법선을 기울인다(범프 매핑).
- **물레 결**: `sin(vLocal.y * 150 + ...)` 로 가는 가로 줄무늬.

토기를 그리는 메시는 셋이다. 셋 모두 같은 겉모습이 되게 바꿔야 한다.

| 메시 | 재질 |
|---|---|
| `pottery.mesh` (지금 빚는 토기) | `createClayMaterial` |
| `standView.mesh` (레벨 3 붙이기 단계의 받침 기둥) | `createClayMaterial`(별도 인스턴스). 굽기 색 변화는 적용되지 않지만, 다듬기 단계부터는 숨기고 합친 토기를 `pottery.mesh` 하나로 그리므로 굽기 때는 보이지 않는다 |
| `dropRing` (`render/drop-ring.js`, 쌓기 때 위에서 떨어지는 흙 고리) | 평범한 `MeshStandardMaterial`(같은 색·거칠기). 물레 결·그늘 없음 |

### 2.4 단계 흐름과 끼어들 곳

단계 목록은 `game/phases.js` `phases()` 가 정하고, 단계마다 하는 일은 `game/stages/` 의 같은 이름 파일에 있다.

| 레벨 | 단계 |
|---|---|
| 1 민무늬토기 | `shape` → `smooth` → `fire` |
| 2 공렬토기 | `shape` → `smooth` → `decorate`(구멍) → `fire` |
| 3 제기형 토기 | `shape`(두 부분) → `join`(붙이기) → `smooth` → `fire` |

- **모든 단계 전환은 `game/phases.js` `setPhase(i)` 하나를 지난다.** 단계별 조명·재질을 바꾸는 호출은 여기에 넣으면 된다(예: `stage.setLighting(phase)`).
- 굽기 시작: `game/stages/fire.js` `startFire()` — 모닥불을 켜고 물레를 숨긴다.
- 매 프레임: `game/stages/fire.js` `updateFire(now, dt, held)` → `campfire.update(now, state.fire, pottery.mesh.material)`.
- 결과창: `game/stages/result.js` `finish()` — 모닥불을 숨기고 `emissive` 를 0 으로, 선반을 켠다. 이때 **토기 색(`material.color`)은 구운 색 그대로 남는다.**
- 레벨 재시작: `game/phases.js` `startLevel()` → `campfire.reset(material)` 이 색과 `emissive` 를 처음대로 돌린다. 재질에 새 상태(유니폼 등)를 더하면 **여기서도 초기화**해야 한다.
- 시작화면·스토리·레벨 설명 화면에도 뒤에서 3D 토기가 천천히 돈다(`game/screens.js` `showFlowText`).

## 3. 할 일 상세

### 3.1 단계별 라이팅·셰이더

목표: 단계마다 아이가 **지금 할 일에 필요한 정보가 가장 잘 보이게** 하는 것. 꾸밈보다 이것이 먼저다.

| 단계 | 보여야 할 것 | 제안 방향 |
|---|---|---|
| 재료 준비 (2026-11-13 추가) | 흙 덩어리의 질감 | 제작 단계(`phases()`)가 아니라 그 앞의 따로 된 장면 다섯 개다(flow.md 5.10). 장면 전환은 `game/stages/prep.js` `setStep()` 하나를 지나므로 장면별 조명은 여기에 넣는다. 지금은 제작 장면과 같은 조명을 쓴다 |
| 모양 잡기 (`shape`) | **옆모습 윤곽**(목표 모양과 비교), 잡을 수 있는 높이 | 윤곽이 배경과 잘 떨어지게 림 라이트 강화. 젖은 흙 느낌. 아래쪽 굳은 층은 마른 색으로(4.3 참고) |
| 붙이기 (`join`, 레벨 3) | 접시와 기둥 사이 간격 | 이음매 높이가 잘 보이는 측면광 |
| 다듬기 (`smooth`) | **울퉁불퉁한 곳** | 낮은 각도의 측면광(그레이징 라이트)으로 요철 강조 |
| 구멍·무늬 (`decorate`) | 구멍 자리·뚫린 구멍의 단면, **무늬 홈** | 구멍 도구는 카메라가 1.5배 확대된다(`render/scene.js` `VIEWS.hole`). 홈이 보이도록 측면광, 구멍 안쪽이 너무 어둡지 않게 |
| 굽기 (`fire`) | 불 세기, 구워지는 정도 | 주변을 어둡게, 모닥불 빛이 주광. 3.2 |
| 결과창 | 완성된 토기 자체 | 전시용 조명(부드러운 주광 + 윤곽광). 3.3 |

완료 기준:
- [ ] 단계를 바꿀 때 조명이 툭 바뀌지 않고 0.3~0.5초 안에 부드럽게 넘어간다(카메라 이동 `TWEEN_MS = 450` 과 맞추면 자연스럽다).
- [ ] 편집 표시(잡은 영역 노랑, 굳은 곳 붉은색, 구멍 미리보기 초록/빨강)가 어느 조명에서도 잘 보인다.
- [ ] 레벨 재시작·처음 화면으로 돌아가면 조명과 재질이 처음 상태로 돌아온다.
- [ ] 4.2 의 성능 기준을 지킨다.

### 3.2 굽기 진행도에 따른 색 변화

지금은 `render/campfire.js` `Campfire.update` 에서 `baked / FIRE_GOAL_S`(0~1)로 `CLAY 0xb8714a → BAKED 0x94502f` 를 선형 보간하고, 불 세기만큼 주황 `emissive` 를 더하는 것이 전부다.

- 진행도: `state.fire.baked / FIRE_GOAL_S` (0~1). 알맞은 불 세기에 있을 때만 오르고 내려가지 않는다.
- 불 세기: `state.fire.heat` (0~1), 알맞은 구간은 `HEAT_ZONE` 0.55~0.8.

제안:
- 여러 단계 색: 젖은 회갈색 → 마르며 밝아짐 → 주황 → 붉은 갈색. `color.lerpColors` 한 번 대신 색 정류장 여러 개.
- 겉면에 고르지 않게 번지기: 불에 가까운 아래쪽부터 구워지게(`vLocal.y` 기준), 노이즈로 얼룩. 이때는 색 대신 **유니폼(예: `uBake`)** 을 셰이더에 넘기는 편이 낫다.
- 불이 셀 때 달아오르는 빛(`emissive`)은 지금처럼 불 세기를 따른다.

완료 기준:
- [ ] 진행도 0, 0.5, 1 에서 색이 눈에 띄게 다르다(같은 조명에서 스크린샷 비교).
- [ ] 결과창에 넘어가도 다 구운 색이 그대로 이어진다.
- [ ] 레벨 재시작 시 처음 흙 색으로 돌아온다(`campfire.reset`).

### 3.3 결과창의 구운 토기 텍스처·셰이더

지금 결과창은 굽기 단계의 마지막 색 그대로에 `emissive` 만 끈 상태로 선반 위에서 돈다.

제안:
- 구운 토기 질감: 거친 표면(노멀/러프니스 변화), 그을음 얼룩(흑반), 미세한 색 차. 텍스처 이미지를 쓰면 `public/images/` 에 두고, 토기에는 UV 가 없으므로 **`vLocal` 의 각도·높이로 좌표를 만든다**(무늬 텍스처와 같은 방식: `(theta + PI) / PI2`, `y / HEIGHT`).
- 구멍·무늬는 결과창에서도 그대로 보여야 한다(셰이더의 구멍·무늬 코드를 지우지 말 것).
- 선반·배경과 어울리는 전시 조명.

완료 기준:
- [ ] 세 레벨 결과창에서 구멍(레벨 2)·붙인 이음매(레벨 3)·모양이 모두 자연스럽다.
- [ ] 결과창에서 '처음부터 다시'·'다음 레벨' 을 누르면 다음 토기는 다시 젖은 흙 색으로 시작한다.

### 3.4 토기 메시 세 개의 겉모습 맞추기

토기를 그리는 메시는 셋이고(2.3 표), 각자 다른 재질 인스턴스를 쓴다. 1~3번 작업으로 셰이더를 바꾸면 셋 모두에 똑같이 적용해야 한다.

- `pottery.mesh` 와 `standView.mesh` 는 둘 다 `createClayMaterial` 로 만들지만 인스턴스가 따로다. 단계별로 바꾸는 유니폼·색은 두 재질에 모두 넘겨야 한다.
- `dropRing`(`render/drop-ring.js`)은 평범한 `MeshStandardMaterial` 이라 **물레 결과 안쪽 그늘이 없다.** 고리가 떨어지는 동안 토기와 겉모습이 달라 보이고, 내려앉는 순간 겉모습이 바뀐다.
  - 그대로 `createClayMaterial` 을 쓰면 정점 속성 `shade` 가 없어 0 으로 읽혀 검게 나온다. `LatheGeometry` 에 `shade` 속성(바깥 벽 1, 안쪽 벽은 토기 안쪽과 비슷한 값)을 더하거나, 셰이더가 속성 없이도 동작하게 해야 한다.
  - 구멍 유니폼은 비워 두면 된다(쌓는 중에는 구멍이 없다).

완료 기준:
- [ ] 쌓기 때 떨어지는 고리가 토기 윗부분과 같은 색·결·그늘로 보이고, 내려앉을 때 겉모습이 바뀌지 않는다.
- [ ] 레벨 3 붙이기 단계에서 받침 기둥과 접시의 겉모습이 같다.

## 4. 지켜야 할 것

### 4.1 코드 구조
- 토기 모양·구멍·무늬 데이터와 판정(`core/judge.js`)은 렌더링과 무관하다. **셰이더에서 모양을 바꾸지 말 것**(정점 변위 등). 판정과 누른 곳 찾기(레이캐스트)는 CPU 쪽 메시를 기준으로 한다.
- `onBeforeCompile` 로 끼워 넣는 방식이라 three.js 의 `#include` 이름에 기대고 있다. three 버전(`^0.187.0`)을 올리면 셰이더 치환이 깨지지 않는지 확인한다.
- UI 는 3D 장면 위에 `renderer.clearDepth()` 뒤 따로 그린다(`Stage.render`). 후처리(블룸 등)를 넣으면 **3D 장면에만** 적용하고 UI 에는 걸리지 않게 한다.
- 그림자 카메라 범위가 ±2.6 이다. 조명 위치를 바꾸면 토기·선반 그림자가 잘리지 않는지 본다.

### 4.2 성능
- 전시용 키오스크(터치 화면)에서 돈다. **60fps 유지**가 기준이다. 개발 PC(Intel Iris Xe)에서 지금 60fps.
- 후처리, 그림자 해상도 증가, 조명 추가는 비용이 크다. 넣기 전후로 Chrome 개발자 도구 Performance 탭으로 프레임을 잰다. ([performance.md](performance.md) 2장의 `?perf` 측정 기능은 문서에만 있고 코드에는 아직 없다.)
- 토기 메시는 변형 중 매 프레임 정점을 다시 계산한다. 셰이더를 무겁게 하면 변형 드래그 반응이 늦어진다.

### 4.3 게임과 맞물린 부분
- **굳기**: 모양 단계에서 최근 쌓은 세 층만 잡을 수 있고 아래는 굳어 잡을 수 없다(`core/pottery.js` `grabMinY`, `softness`). 아래쪽을 마른 색으로 보이게 하면 아이가 "왜 안 잡히지?"를 바로 알 수 있다. `softness(built)` 가 고리마다 0~1 값을 주므로 정점 속성이나 유니폼으로 넘기면 된다.
- 아이용 화면이라 **토기·지금 할 일·도구가 가장 잘 보여야 한다.** 배경이나 효과가 토기보다 눈에 띄면 안 된다.

## 5. 참고: 바로 써먹을 위치

| 하고 싶은 것 | 위치 |
|---|---|
| 단계별 조명 바꾸기 | `game/phases.js` `setPhase()` 에서 `Stage` 에 새 메서드 호출 |
| 조명 객체 접근 | `render/lighting.js` 가 만들고, `stage.lights.hemi` / `.key` / `.rim` 으로 꺼낸다 |
| 토기 셰이더 고치기 | `render/clay-material.js` `createClayMaterial` |
| 굽기 색 | `render/campfire.js` `Campfire.update` / `reset` |
| 결과창 진입·종료 | `game/stages/result.js` `finish()` / `game/phases.js` `startLevel()` |
| 선반 모양·재질 | `render/props.js` `createShelf()` |
| 쌓기 때 떨어지는 고리 재질 | `render/drop-ring.js` `DropRing` |
