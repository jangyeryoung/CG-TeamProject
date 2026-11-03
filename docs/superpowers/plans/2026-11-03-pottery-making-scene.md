# 토기 제작 장면 완성 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 토기 제작 장면을 설계대로 완성하고(설치 기기에서 느릴 때만 성능 최적화, 모양 도구 수정, 확대·축소·무늬 도구, 레벨 결과창, 레벨 3 굽다리), 그 앞뒤는 텍스트 화면으로 흐름만 잇는다.

**Architecture:** 기존 1차 구현(반지름 배열 + 구멍 목록 모델, 셰이더 구멍, 단일 캔버스 UI 패널)을 확장한다. 도자기 상태에 무늬 획 목록(표면 좌표)을 더하고, 순수 로직(변형·판정·무늬 데이터·흐름·무조작 타이머)은 DOM 없이 Node 에서 테스트한다. UI·렌더링은 브라우저 미리보기로 확인한다.

**Tech Stack:** Three.js 0.187, Vite 8, 바닐라 JS(ESM), 테스트는 Node 내장 `node:test`(새 의존성 없음).

**Spec:** [docs/flow.md](../../flow.md)

## 시작 전

- 현재 제작 장면 1차 구현은 **커밋되지 않은 상태**다. 실행 전에 사용자 승인을 받아 새 브랜치(`feature/pottery-making-scene`)에 1차 구현을 먼저 커밋한다. 각 태스크의 커밋 단계도 사용자 승인 후 실행한다.
- Codex 리뷰는 선택 사항이다(사용자 전역 지침). 위험도가 높은 태스크(Task 3 변형 제한, Task 5 다중 포인터 입력, Task 7 무늬 셰이더)에서는 `codex exec -s read-only` 교차 리뷰를 권장하고, 썼다면 지적을 반영/보류/기각으로 정리한다.

## Global Constraints

- 화면과 UI 는 WebGL 캔버스 하나에 그린다(HTML UI 금지).
- 주 사용 환경은 터치스크린, 모든 조작은 마우스로도 시험 가능해야 한다.
- 화면 문구는 한국어, 초등학생이 읽기 쉬운 짧은 문장.
- 버튼은 손가락으로 누르기 편한 크기(기준 화면 1280×800 에서 높이 56px 이상).
- 점수·별점 없음. 판정은 조건 체크리스트의 성공/실패만.
- 레벨 판정 조건 수치는 아직 정해지지 않았다 → `src/goals.js` 의 모든 레벨 조건에 `example: true` 와 "예시" 표시를 유지한다.
- 새 파일보다 기존 파일 수정을 우선한다. 새 파일은 아래 '파일 구조'에 적은 것만 만든다.

## Review Focus

1. **핀치 중 한 손가락만 떼기** — 배율이 튀지 않고 그 자리에서 멈추며, 남은 손가락은 모두 뗄 때까지 아무 동작도 하지 않는다. (Task 5 테스트)
2. **무늬를 긋다가 도자기 밖으로 나갔다 다시 들어오기** — 밖에 있던 구간은 끊기고 배경을 가로지르는 선이 생기지 않는다. (Task 6 테스트)
3. **손가락을 화면에 올려 둔 채 2분 지남** — 누르고 있는 동안은 무조작으로 보지 않는다. (Task 10 테스트)
4. **실행 취소 기록이 있는 상태에서 재시작** — 토기가 레벨 시작 모양으로 돌아가고 되돌리기가 비활성이 된다(이전 레벨 작업으로 되돌아가지 않음). (Task 8 확인)
5. **결과창·텍스트 화면에서 창 크기 변경** — 배치가 다시 계산되고 회전하는 토기와 버튼이 화면 안에 남는다. (Task 8 확인)

---

## 파일 구조

| 파일 | 책임 | 변경 |
|---|---|---|
| `src/pottery.js` | 반지름·구멍 모델, 변형, 본체·절단면 메시, 편집 표시 | 수정: 고리별 한계, 윤곽 끝 판정, 무늬 셰이더 연결, 굽다리 |
| `src/patterns.js` | 무늬 획 데이터(표면 좌표)와 무늬 텍스처 그리기 | **신규** — pottery.js 가 이미 400줄이 넘고, 무늬는 독립된 데이터·그리기 책임 |
| `src/judge.js` | 조건 목록·판정 | 수정: 무늬 조건, 구멍 조건 생략 허용 |
| `src/goals.js` | 레벨 데이터(조건·대사) | 수정: `GOALS` → `LEVELS`, 스토리·엔딩 문구 |
| `src/flow.js` | 화면 흐름 상태 전이, 무조작 타이머(순수 로직) | **신규** — main.js 의 입력 처리와 분리해야 Node 에서 테스트 가능 |
| `src/scene.js` | 렌더러·카메라 | 수정: 사용자 배율, 핀치 계산, 자동 회전, 받침 높이 |
| `src/ui.js` | 캔버스 UI 패널 | 수정: 도구 4개 + 옵션 패널, 슬라이더, 결과창, 텍스트 화면, 카운트다운 |
| `src/main.js` | 상태·입력·연결 | 수정 |
| `tests/*.test.js` | Node 테스트 | **신규** |
| `package.json` | `"test": "node --test tests/"` 추가 | 수정 |

---

### Task 1: 테스트 실행 환경과 기존 검증 이전

**Files:**
- Modify: `package.json` (scripts 에 `"test": "node --test tests/"`)
- Create: `tests/pottery.test.js`, `tests/judge.test.js`

**Interfaces:**
- Consumes: 현재 `src/pottery.js`, `src/judge.js`, `src/goals.js` 의 export(변경 없음)
- Produces: `npm test` — 이후 모든 태스크가 여기에 테스트를 더한다.

- [ ] **Step 1: 1차 구현 때 쓴 검증 항목을 `node:test` 로 옮긴다.** 항목: 변형량 0 이면 형태 그대로 / 잡은 높이가 0.2 이동 / 최소·최대 반지름 유지 / 같은 곳 다시 누르면 `'inside'` / 겹치면 `'overlap'` / 반대편(θ+π)은 별개 / θ=±π 경계 겹침 감지 / 바닥·입구 근처 `'edge'` / 구멍 있을 때 좁히면 `'holes'` / 목표마다 guide+예시 구멍이면 통과 / 처음 형태는 실패 / 입구 비율 0.69 통과, 0.72 는 "좁혀" 안내.
- [ ] **Step 2: `npm test` 실행** — Expected: 전부 PASS (현재 코드 그대로이므로).
- [ ] **Step 3: 커밋** — `test: add node test runner and model/judge tests`

---

### Task 2: 프레임 속도와 조작 반응 최적화 ([performance.md](../../performance.md))

**조건부 태스크.** 개발 PC 의 느림은 소프트웨어 렌더러가 원인이었고 드라이버 조치 후 60fps 가 나온다(performance.md 0장). 그래서 이 태스크는 **키오스크 등 실제 설치 기기에서 Step 1 을 측정해 60fps 가 나오지 않을 때만** Step 2 이후를 진행한다. 진행한다면 원인 후보는 performance.md 3장, **측정 → 적용 → 재측정** 순서를 지키고 효과가 없는 방안은 되돌린다. 설치 기기를 아직 쓸 수 없으면 이 태스크는 미루고 Task 3 부터 진행한다.

**Files:**
- Modify: `src/main.js`, `src/scene.js`, `src/pottery.js`, `src/ui.js`, `docs/performance.md`(4장 기록)
- Test: `tests/pottery.test.js`

**Interfaces:**
- Produces:
  - main.js: 주소에 `?perf` 가 있으면 1초마다 콘솔에 `{ frameMs, cpuMs, renderMs, gpuMs?, pixels }` 평균 출력(없으면 아무것도 하지 않음).
  - `Stage.requestRender()` — 다음 프레임에 한 번 그리기 요청. 루프는 요청·카메라 이동·자동 회전·안내 문구 표시 중일 때만 그린다. 상태를 바꾸는 모든 경로(`changed`, 변형·구멍·무늬 미리보기, UI 패널 dirty, 리사이즈)가 이것을 부른다.
  - `Stage.setInteracting(on)` — 조작 중 적응형 해상도: 픽셀 비율 상한 1.5, 직전 1초 평균 프레임이 20ms 를 넘으면 조작 중에만 1.0 으로 낮추고 손을 떼면 되돌린다. UI 직교 카메라 패널은 영향 없음(캔버스 버퍼 비율만 바뀌므로 패널 위치는 CSS px 기준 그대로).
  - 그림자: `renderer.shadowMap.autoUpdate = false`, 모양이 바뀐 프레임에만 `needsUpdate = true`.
  - `PotteryView`: 최대 크기를 덮는 고정 `boundingSphere` 를 생성자에서 한 번 설정하고 `update` 에서 다시 계산하지 않는다.
  - 셰이더 구멍 반복: `abs(vLocal.y - h.x) > h.z + aa` 이면 건너뛰고, 각도 감싸기는 `mod(dt + PI, 2.0 * PI) - PI`.
  - pottery.js: `intersectPot(radii, origin, dir) → { point: Vector3, inner: boolean } | null` — 회전체 해석적 교차. 광선을 따라 `hypot(x, z) − r(y)`(바깥 벽)와 `hypot(x, z) − (r(y) − WALL)`(안쪽 벽)의 부호 변화를 일정 간격(0.01)으로 찾고 이분법으로 다듬는다. 높이 범위 밖·입술·바닥은 기존 메시 레이캐스트로 대체하지 않고 `null`(구멍·무늬·hover 는 옆벽만 쓰므로). main.js 의 구멍 미리보기·무늬·hover 가 `stage.pick` 대신 이것을 쓴다.

- [ ] **Step 1: 설치 기기 확인과 기준값 기록** — `chrome://gpu` 의 `GL_RENDERER` 가 하드웨어인지 먼저 확인(소프트웨어면 드라이버 조치가 우선). 그다음 `?perf` 측정을 추가하고 performance.md 2장의 네 가지 조작을 재 4장에 기록. 모두 60fps 면 여기서 멈추고 `?perf` 만 커밋.
- [ ] **Step 2: 실패하는 테스트 (해석적 교차)**

```js
test('intersectPot 은 메시 레이캐스트와 같은 점을 찾는다', () => {
  const radii = createInitialRadii();
  const view = new PotteryView(); view.update(radii, []);
  const rc = new THREE.Raycaster();
  for (const [o, d] of [[[0, 1, 5], [0, 0, -1]], [[3, 0.6, 3], [-1, 0, -1]], [[0, 4, 3], [0, -1, -0.9]]]) {
    const origin = new THREE.Vector3(...o), dir = new THREE.Vector3(...d).normalize();
    rc.set(origin, dir);
    const mesh = rc.intersectObject(view.mesh, false)[0];
    const hit = intersectPot(radii, origin, dir);
    assert.ok(mesh && hit && mesh.point.distanceTo(hit.point) < 0.005);
  }
});
test('입구로 내려다보면 안쪽 벽을 맞힌다', () => {
  const hit = intersectPot(createInitialRadii(), new THREE.Vector3(0, 3, 0.2), new THREE.Vector3(0, -1, 0.35).normalize());
  assert.equal(hit.inner, true);
});
test('도자기를 비껴가면 null', () => {
  assert.equal(intersectPot(createInitialRadii(), new THREE.Vector3(0, 1, 5), new THREE.Vector3(1, 0, 0)), null);
});
```
- [ ] **Step 3: FAIL 확인 → `intersectPot` 구현 → `npm test` PASS**
- [ ] **Step 4: 위험이 없는 방안 적용** — 그림자 조건부 갱신, 고정 바운딩 구, 셰이더 건너뛰기, `intersectPot` 연결, 단면 그림 초당 15회 제한. 재측정 후 기록.
- [ ] **Step 5: 필요할 때만 그리기(`requestRender`) 적용** — 확인: 가만히 두면 GPU 사용이 0 에 가깝고, 안내 문구가 사라질 때·카메라 이동이 끝날 때 화면이 마지막 상태로 정확히 남는다. 재측정 후 기록.
- [ ] **Step 6: 적응형 해상도 적용** — 재측정. 1.0 으로 낮아질 때 구멍 가장자리·글자 품질을 확대해 확인하고 기록.
- [ ] **Step 7: 저지연 캔버스(`desynchronized: true`) 시험** — 체감·측정 차이가 없거나 화면이 깨지면 넣지 않는다. 결과만 기록.
- [ ] **Step 8: `npm test` 회귀 PASS, 기존 브라우저 확인 항목(변형·구멍·결과·실행 취소) 재확인 → 커밋** — `perf: on-demand rendering, adaptive resolution, analytic picking`

---

### Task 3: 모양 도구 — 한계에 닿은 고리만 멈추기 (flow.md 5.2-2)

**Files:**
- Modify: `src/pottery.js` (`deformProfile`, 새 export `holeMinRadii`)
- Test: `tests/pottery.test.js`

**Interfaces:**
- Consumes: 없음
- Produces:
  - `deformProfile(base, holes, yGrab, delta, out) → 'range' | 'holes' | null` (시그니처 유지, 동작 변경)
  - `holeMinRadii(radii, holes) → Float32Array(RINGS)` 고리마다 구멍 간격을 지키는 최소 반지름(제약 없으면 0)

- [ ] **Step 1: 실패하는 테스트 작성**

```js
test('목이 최소 굵기여도 바로 아래 어깨는 좁혀진다', () => {
  const base = createInitialRadii();
  for (let i = 50; i < RINGS; i++) base[i] = R_MIN;
  const out = new Float32Array(RINGS);
  deformProfile(base, [], ringY(42), -0.2, out);
  assert.ok(out[42] < base[42] - 0.15);
  assert.ok(Math.min(...out) >= R_MIN - 1e-6);
});
test('변형 결과는 부드럽다(2차 차분이 작다)', () => {
  const base = createInitialRadii();
  for (let i = 50; i < RINGS; i++) base[i] = R_MIN;
  const out = new Float32Array(RINGS);
  deformProfile(base, [], ringY(42), -0.4, out);
  for (let i = 1; i < RINGS - 1; i++) assert.ok(Math.abs(out[i + 1] - 2 * out[i] + out[i - 1]) < 0.02);
});
test('구멍 근처가 막혀도 먼 고리는 움직이고 구멍은 겹치지 않는다', () => {
  const r = createInitialRadii();
  const a = { y: 1.0, theta: 0, rho: 0.075, size: 'medium' };
  const b = { y: 1.0, theta: 0.4, rho: 0.075, size: 'medium' };
  const out = new Float32Array(RINGS);
  deformProfile(r, [a, b], 1.0, -0.4, out);
  assert.equal(checkNewHole(out, [a], b), null);
  assert.ok(out[RINGS - 1] < r[RINGS - 1] || out[20] < r[20] - 0.05);
});
test('holeMinRadii 는 구멍이 없으면 모두 0', () => {
  assert.ok(holeMinRadii(createInitialRadii(), []).every((v) => v === 0));
});
```
(기존 '변형량 0 이면 그대로', '기준 형태 불변' 테스트도 계속 통과해야 한다.)

- [ ] **Step 2: `npm test` → 위 테스트 FAIL 확인**
- [ ] **Step 3: 구현**
  - `holeMinRadii`: 두 구멍 a, b 의 높이 차 `dy < ρa+ρb+GAP` 이면 `need = sqrt((ρa+ρb+GAP)² − dy²) / |wrapAngle(θa−θb)|` 를 `[min(ya,yb) − max(ρ), max(ya,yb) + max(ρ)]` 높이의 고리에 최댓값으로 기록.
  - `deformProfile`: 고리마다 따로 제한한다. 아래 포화 함수는 변형량 0 에서 기울기 1, 한계에 점근하므로 표면이 각지지 않고 누적 이동도 없다.

```js
// 고리 i: 원하는 이동 m = delta·w[i], 남은 여유 room (≥ 0)
const lower = Math.min(base[i], Math.max(R_MIN, minR[i])); // 이미 넘은 고리를 억지로 밀지 않는다
const room = m < 0 ? base[i] - lower : R_MAX - base[i];
const move = room > 1e-6 ? Math.sign(m) * room * (1 - Math.exp(-Math.abs(m) / room)) : 0;
out[i] = base[i] + move;
```
  - 마지막 안전장치: 결과가 `holesFit` 을 어기면 기존처럼 변형량 전체를 이분 탐색으로 줄인다.
  - 반환값: 잡은 높이에 가장 가까운 고리의 실제 이동이 원하는 이동의 절반 미만이면 그 고리를 막은 원인(`minR[i] > R_MIN` 이면 `'holes'`, 아니면 `'range'`), 아니면 `null`.
- [ ] **Step 4: `npm test` → PASS**
- [ ] **Step 5: 브라우저 확인** — 목을 최소로 좁힌 뒤 어깨를 밀어 어깨가 좁아지는지, 경계가 뾰족하지 않은지 확인.
- [ ] **Step 6: 커밋** — `fix: limit deformation per ring instead of stopping the whole brush`

---

### Task 4: 모양 도구 — 윤곽 끝 근처를 잡을 때만 변형 (flow.md 5.2-1)

**Files:**
- Modify: `src/pottery.js` (새 export `isNearEdge`), `src/scene.js` (`Stage.worldPerPixel`), `src/main.js` (`tryStartDeform`, 마우스 hover)
- Test: `tests/pottery.test.js`

**Interfaces:**
- Produces:
  - `isNearEdge(radii, y, s, inside, outside) → boolean` — `y ∈ [0, HEIGHT]` 이고 `−inside ≤ |s| − radiusAt(radii, y) ≤ outside`
  - `Stage.worldPerPixel() → number` — 축 거리에서 화면 1px 의 월드 길이 `2·dist·tan(fov/2) / 화면높이`
  - main.js 상수 `EDGE_INSIDE_PX = 44`, `EDGE_OUTSIDE_PX = 28` (손가락 하나 폭, 기존 `EDGE_GRAB` 대체)

- [ ] **Step 1: 실패하는 테스트**

```js
test('윤곽 끝 근처만 잡힌다', () => {
  const r = new Float32Array(RINGS).fill(0.7);
  assert.equal(isNearEdge(r, 1.0, 0.68, 0.1, 0.1), true);   // 안쪽 0.02
  assert.equal(isNearEdge(r, 1.0, -0.75, 0.1, 0.1), true);  // 왼쪽 윤곽 밖 0.05
  assert.equal(isNearEdge(r, 1.0, 0.1, 0.1, 0.1), false);   // 정면 가운데
  assert.equal(isNearEdge(r, -0.1, 0.7, 0.1, 0.1), false);  // 도자기 아래
});
```
- [ ] **Step 2: FAIL 확인**
- [ ] **Step 3: 구현** — 모양 도구는 레이캐스트 대신 드래그 평면 교점 `(y, s)` 로 `isNearEdge` 판정만 한다. 판정 폭은 `EDGE_*_PX × stage.worldPerPixel()`. 가운데를 눌렀으면 변형하지 않고 빈 곳처럼 회전으로 처리하며 **안내 메시지는 띄우지 않는다**. 마우스 hover 띠 표시도 같은 규칙.
- [ ] **Step 4: `npm test` → PASS, 브라우저에서 가운데 드래그 = 회전, 끝 드래그 = 변형 확인**
- [ ] **Step 5: 커밋** — `feat: start deformation only near the silhouette edge`

---

### Task 5: 확대·축소 도구 (flow.md 5.5)

**Files:**
- Modify: `src/scene.js`, `src/ui.js`, `src/main.js`
- Test: `tests/scene.test.js` (Create)

**Interfaces:**
- Produces:
  - scene.js: `export const ZOOM_MIN = 0.7, ZOOM_MAX = 2.0`, `export function pinchZoom(startZoom, startGap, gap) → number` (`startZoom·gap/startGap` 를 범위로 자름)
  - `Stage.userZoom` (기본 1), `Stage.setZoom(z)` — 모양·무늬·확대 도구의 거리 = `fitDist / userZoom`. 구멍 도구는 기존 고정 배율을 쓰고, 구멍 도구에서 나오면 `userZoom` 시점으로 돌아간다(flow.md 5.3).
  - ui.js: 도구 버튼 `tool:zoom`. 옵션 패널(아래)에 세로 슬라이더 `zoom:set`. `onAction(id, value)` — 슬라이더는 값과 함께 호출된다.
  - ui.js 옵션 패널: 도구가 4개로 늘어 툴바 세로 공간이 모자라므로, **하위 탭은 툴바 오른쪽에 붙는 별도 패널**로 옮긴다(구멍 크기, 무늬 종류, 배율 슬라이더 공통). 도구 버튼 높이 96px(기준 배율).

- [ ] **Step 1: 실패하는 테스트**

```js
test('핀치 배율은 손가락 간격 비율을 따르고 범위 안에 있다', () => {
  assert.equal(pinchZoom(1, 100, 150), 1.5);
  assert.equal(pinchZoom(1.5, 100, 1000), ZOOM_MAX);
  assert.equal(pinchZoom(1, 100, 10), ZOOM_MIN);
});
```
- [ ] **Step 2: FAIL 확인 → Step 3: `pinchZoom`, `setZoom` 구현 → `npm test` PASS**
- [ ] **Step 4: 입력 구현(main.js)** — 확대·축소 도구에서만 포인터 2개를 받는다: `op = { kind: 'pinch', pointers: Map<id,{x,y}>, startGap, startZoom }`. 한 손가락이면 빈 곳 드래그와 같은 회전. 두 손가락 중 하나를 떼면 핀치를 끝내고 남은 손가락은 다 뗄 때까지 무시(Review Focus 1). 다른 도구는 지금처럼 첫 포인터만.
- [ ] **Step 5: UI 구현** — 옵션 패널 이동, 슬라이더(누른 채 끌면 값 변경, 현재 배율 표시), 도구 아이콘 `zoom`.
- [ ] **Step 6: 브라우저 확인** — 슬라이더로 확대/축소, 구멍 도구 왕복 시 배율 복귀, 800×400 에서 툴바·옵션 패널 버튼 겹침 없음. (핀치는 실기기 확인 항목으로 남긴다)
- [ ] **Step 7: 커밋** — `feat: add zoom tool with pinch and slider`

---

### Task 6: 무늬 데이터와 판정 (flow.md 5.4)

**Files:**
- Create: `src/patterns.js` (데이터 부분), `tests/patterns.test.js`
- Modify: `src/judge.js`, `src/main.js`(상태·실행 취소에 `patterns` 추가)
- Test: `tests/judge.test.js`

**Interfaces:**
- Produces:
  - 무늬 획: `{ kind: 'free' | 'hatch' | 'dots', points: Array<{ y, theta }> }` — 표면 좌표라 변형을 따라 움직인다.
  - `PATTERN_KINDS = { free: { label: '자유롭게' }, hatch: { label: '빗금' }, dots: { label: '점선' } }`
  - `appendPoint(radii, stroke, y, theta) → boolean` — 마지막 점과 표면 거리(`Δθ·radiusAt + Δy`, 구멍과 같은 거리 정의) 0.015 미만이면 추가하지 않음. 획당 최대 400점.
  - `splitStroke(points) → Array<points>` — Review Focus 2: 도자기 밖으로 나간 동안은 `null` 점이 들어오고, 그 자리에서 획을 나눈다.
  - main.js 상태: `{ radii, holes, patterns }`, 스냅샷·실행 취소·처음부터에 포함. 획은 손을 뗄 때 한 번에 기록(한 획 = 실행 취소 한 번).
  - judge.js: `judge(checks, radii, holes, patterns)`; 레벨에 `patterns: { none: true }` 가 있으면 조건 `{ label: '무늬', detail: '새기지 않기' }`, 실패 문구 `'민무늬토기는 무늬가 없어요. 되돌리기로 새긴 무늬를 지워 주세요.'`. `goal.holes` 가 없으면 구멍 조건을 만들지 않는다.

- [ ] **Step 1: 실패하는 테스트**

```js
test('가까운 점은 건너뛴다', () => {
  const r = new Float32Array(RINGS).fill(0.7);
  const s = { kind: 'free', points: [] };
  assert.equal(appendPoint(r, s, 1.0, 0), true);
  assert.equal(appendPoint(r, s, 1.005, 0), false);
  assert.equal(appendPoint(r, s, 1.05, 0), true);
});
test('도자기 밖 구간에서 획이 나뉜다', () => {
  assert.equal(splitStroke([{ y: 1, theta: 0 }, null, { y: 1.1, theta: 0.5 }]).length, 2);
});
test('무늬 없음 조건', () => {
  const goal = { guide: Array(11).fill(0.7), shape: [], patterns: { none: true } };
  const checks = buildChecks(goal);
  const r = guideRadii(goal);
  assert.equal(judge(checks, r, [], []).pass, true);
  const res = judge(checks, r, [], [{ kind: 'free', points: [{ y: 1, theta: 0 }, { y: 1.1, theta: 0 }] }]);
  assert.equal(res.pass, false);
  assert.match(res.results.at(-1).hint, /되돌리기/);
});
```
- [ ] **Step 2: FAIL → Step 3: 구현 → Step 4: `npm test` PASS**
- [ ] **Step 5: 커밋** — `feat: add pattern stroke data and no-pattern rule`

---

### Task 7: 무늬 새기기 도구 — 그리기와 입력 (flow.md 5.4)

**Files:**
- Modify: `src/patterns.js` (텍스처 부분), `src/pottery.js` (셰이더), `src/ui.js`, `src/main.js`

**Interfaces:**
- Consumes: Task 6 의 획 데이터, Task 5 의 옵션 패널
- Produces:
  - `class PatternTexture { texture: THREE.CanvasTexture; draw(radii, strokes, live?) }` — 1024×512 캔버스, `u = (θ+π)/2π`, `v = y/HEIGHT`. 종류별: free = 폭 0.022 의 선, hatch = 경로를 따라 0.06 간격으로 길이 0.07 의 비스듬한 짧은 홈, dots = 0.05 간격 반지름 0.012 점. θ=±π 이음매를 넘는 구간은 양쪽에 나눠 그린다. 그리는 중(`live`)에는 새 구간만 덧그린다.
  - `PotteryView.update(radii, holes, patterns)` — 셰이더 uniform `uPattern` 의 마스크를 **바깥 벽에만** 적용: 색을 어둡게(최대 35%) 하고 마스크 기울기(`dFdx/dFdy`)로 법선을 기울여 **팬 홈**처럼 보이게 한다(칠한 선이 아님 — flow.md 5.4 [제안]).
  - ui.js: 도구 `tool:pattern`(아이콘 `pattern`), 옵션 패널 버튼 `pattern:free`, `pattern:hatch`, `pattern:dots`.
  - main.js: `op.kind = 'pattern'` — 바깥 벽(`wallAt(...).inner === false`)을 맞히면 점 추가, 못 맞히면 `null`. 시점은 모양 도구와 같음(자동 확대 없음).

- [ ] **Step 1: 구현**
- [ ] **Step 2: 브라우저 확인** — 세 종류를 각각 긋고 (a) 홈처럼 보이는지 (b) 모양을 변형하면 무늬가 표면을 따라가는지 (c) 도자기 밖으로 나갔다 들어오면 끊기는지 (d) 되돌리기로 한 획씩 지워지는지 (e) 구멍과 겹친 무늬가 구멍 안에서는 안 보이는지 확인. 긋는 동안 프레임이 끊기지 않는지(텍스처 업로드 비용) 확인.
- [ ] **Step 3: `npm test` 회귀 PASS → 커밋** — `feat: add pattern carving tool`

---

### Task 8: 레벨 데이터와 결과창 (flow.md 3, 6)

**Files:**
- Modify: `src/goals.js`, `src/ui.js`, `src/main.js`, `src/scene.js`
- Test: `tests/judge.test.js`

**Interfaces:**
- Produces:
  - goals.js: `GOALS` → `LEVELS` (3개, 순서 고정). 레벨 = 기존 목표 필드 + `{ name, intro: string[] }`. 예시 조건: 1 민무늬토기(모양 예시 + `patterns: { none: true }`), 2 공렬토기(기존 '입구 바로 아래 구멍 줄' 예시), 3 제기형 토기(모양 예시 + `foot`, Task 9). 모두 `example: true`. `STORY: string[]`, `ENDING: string[]` 임시 문구.
  - scene.js: `Stage.setAutoRotate(on)` — 켜면 기본 시점으로 옮긴 뒤 방위각을 초당 0.4rad 회전.
  - ui.js: `showResult({ pass, checks, results })` — 목표 패널 자리에 결과 패널: 성공/실패 제목, 조건 체크리스트(✓/✗, 실패 항목 아래 고칠 방향), 버튼 `result:restart`(재시작), `result:next`(다음 레벨, `pass` 일 때만 활성). 툴바·안내·회전 버튼은 숨김. 기존 모달·`modal:*`·`goal:prev/next` 는 삭제.
  - main.js: `startLevel(index)` — 레벨 시작 상태로 초기화, `history = []`, 모양 도구. 재시작 = `startLevel(현재)`(설명 다시 안 봄). 다음 = 흐름 이벤트(Task 10 전까지는 `startLevel(다음)`).
  - 목표 패널 머리: "예시 목표" 배지 + "레벨 n / 3 · 이름".

- [ ] **Step 1: 테스트** — `LEVELS` 각각 guide + 예시 해답(구멍·무늬 포함)이 통과하고, 처음 상태가 실패하는지(Task 1 의 목표 테스트를 `LEVELS` 로 교체).
- [ ] **Step 2: 구현 → `npm test` PASS**
- [ ] **Step 3: 브라우저 확인** — 제출 → 결과 패널, 토기 자동 회전, 실패 시 다음 레벨 비활성, 재시작 후 되돌리기 비활성(Review Focus 4), 결과창에서 창 크기 변경(Review Focus 5).
- [ ] **Step 4: 커밋** — `feat: level data and result screen`

---

### Task 9: 레벨 3 굽다리 (flow.md 3 레벨 구성)

**Files:**
- Modify: `src/pottery.js`, `src/scene.js`, `src/goals.js`, `src/main.js`

**Interfaces:**
- Produces:
  - 레벨 필드 `foot: { height, topRadius, bottomRadius }` — 임시값 `{ height: 0.45, topRadius: 0.32, bottomRadius: 0.62 }`(실제 모양은 자료 조사 후).
  - `PotteryView.setFoot(foot | null)` — 속이 빈 원뿔대 굽다리를 `y ∈ [−height, 0]` 에 둔다. 본체 좌표(`y ≥ 0`)는 그대로라 변형·구멍·무늬·판정 코드는 바뀌지 않는다. 굽다리는 레이캐스트 대상이 아니다.
  - `Stage.setGround(offset)` — 물레 받침을 `offset` 만큼 내리고, 화면 맞춤 높이에 굽다리를 포함.

- [ ] **Step 1: 구현 → Step 2: 브라우저 확인** — 레벨 3 에서 굽다리가 붙어 있고, 굽다리를 눌러도 변형·구멍·무늬가 생기지 않으며, 레벨 1·2 에는 없음.
- [ ] **Step 3: `npm test` 회귀 PASS → 커밋** — `feat: fixed pedestal foot for level 3`

---

### Task 10: 텍스트 흐름 화면과 무조작 복귀 (flow.md 3, 4, 7)

**Files:**
- Create: `src/flow.js`, `tests/flow.test.js`
- Modify: `src/ui.js`, `src/main.js`

**Interfaces:**
- Produces:
  - `step(flow, event, content) → flow` — `flow = { scene: 'title'|'story'|'intro'|'make'|'result'|'ending', level, line }`, `content = { story, levels: [{ intro }], ending }`. 이벤트: `start`, `tap`(다음 대사), `skip`, `submit {pass}`, `restart`, `next`, `idle`.
  - `class IdleTimer { constructor(idleMs = 120000, warnMs = 10000); poke(now); state(now, holding) → 'ok' | 'warn' | 'reset' }` — `holding`(포인터를 누르고 있음)이면 항상 `'ok'`.
  - ui.js: `showText({ title, line, button?, skip? })` 전체 화면 텍스트 패널(말풍선·캐릭터 없음 — flow.md 3 우선순위), 버튼 `flow:start`, `flow:skip`, 화면 아무 곳이나 누르면 `flow:tap`. `showCountdown(seconds | null)`: "계속 만들까요? n초 뒤 처음으로 돌아가요".

- [ ] **Step 1: 실패하는 테스트**

```js
const content = { story: ['a', 'b'], levels: [{ intro: ['x'] }, { intro: ['y'] }, { intro: ['z'] }], ending: ['e'] };
test('시작부터 엔딩까지', () => {
  let f = { scene: 'title', level: 0, line: 0 };
  f = step(f, { type: 'start' }, content);  assert.equal(f.scene, 'story');
  f = step(f, { type: 'tap' }, content);    assert.equal(f.line, 1);
  f = step(f, { type: 'tap' }, content);    assert.deepEqual([f.scene, f.level], ['intro', 0]);
  f = step(f, { type: 'skip' }, content);   assert.equal(f.scene, 'make');
  f = step(f, { type: 'submit', pass: false }, content); assert.equal(f.scene, 'result');
  assert.equal(step(f, { type: 'next' }, content), f);            // 실패 시 다음 레벨 불가
  assert.equal(step(f, { type: 'restart' }, content).scene, 'make'); // 설명 다시 안 봄
  f = step(step(f, { type: 'restart' }, content), { type: 'submit', pass: true }, content);
  f = step(f, { type: 'next' }, content);   assert.deepEqual([f.scene, f.level], ['intro', 1]);
});
test('레벨 3 성공 후 다음은 엔딩, 엔딩 끝은 시작화면', () => {
  let f = { scene: 'result', level: 2, line: 0, pass: true };
  f = step(f, { type: 'next' }, content);   assert.equal(f.scene, 'ending');
  f = step(f, { type: 'tap' }, content);    assert.equal(f.scene, 'title');
});
test('무조작: 2분 뒤 경고, 10초 뒤 처음으로, 누르고 있으면 계속', () => {
  const t = new IdleTimer();
  t.poke(0);
  assert.equal(t.state(119_000, false), 'ok');
  assert.equal(t.state(121_000, false), 'warn');
  assert.equal(t.state(131_000, false), 'reset');
  assert.equal(t.state(131_000, true), 'ok');
});
```
- [ ] **Step 2: FAIL → Step 3: `flow.js` 구현 → `npm test` PASS**
- [ ] **Step 4: 연결(main.js/ui.js)** — 시작화면 = 제목 + 시작하기, 스토리·레벨 설명·엔딩 = 텍스트 한 줄씩(누르면 다음, 건너뛰기). 모든 포인터 입력이 `poke`. `title` 화면에서는 타이머 무시. `warn` 중 누르면 계속, `reset` 이면 시작화면 + 상태 초기화.
- [ ] **Step 5: 브라우저 확인** — 전체 흐름 한 바퀴, 건너뛰기, 개발용으로 타이머 값을 줄여 경고·복귀 확인 후 원래 값으로 되돌림.
- [ ] **Step 6: 커밋** — `feat: text flow screens and idle reset`

---

## 이번 계획에서 하지 않는 것 (flow.md 기준 이후 단계)

- 캐릭터 그림·말풍선, 타이틀 배경 토기, 엔딩의 토기 3개 전시(그래서 성공한 토기 저장도 하지 않음)
- 레벨별 실제 판정 조건, 정해진 무늬 종류 확정
- flow.md 5.6 추가 검토 도구(다듬기, 높이 자르기, 구멍 메우기)
