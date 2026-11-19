import { Stage } from '../render/scene.js';
import { PotteryView } from '../render/pottery-view.js';
import { SurfaceMarks } from '../render/marks.js';
import { PatternTexture } from '../render/pattern-texture.js';
import { Campfire } from '../render/campfire.js';
import { DropRing } from '../render/drop-ring.js';
import { Riverbank } from '../render/prep-outdoor.js';
import { Workbench } from '../render/prep-workshop.js';
import { CanvasUI } from '../ui/canvas-ui.js';

// 화면에 놓이는 것들(3D 장면, 토기 메시, 편집 표시, 모닥불, UI). 게임 모듈이 함께 쓴다.

export const stage = new Stage(document.querySelector('#app'));
export const patternTex = new PatternTexture();
export const pottery = new PotteryView(patternTex);
export const marks = new SurfaceMarks();
// 부분이 있는 레벨(제기형 토기)에서 먼저 빚은 아래 부분(받침 기둥). 붙이기 단계부터 보인다.
export const standView = new PotteryView(new PatternTexture());
standView.group.visible = false;
export const campfire = new Campfire(); // 굽기 단계에만 보인다
stage.scene.add(pottery.group, standView.group, marks.group, campfire.group);
export const dropRing = new DropRing(); // 쌓기 때 위에서 떨어지는 흙 고리
pottery.group.add(dropRing.mesh);
// 재료 준비 장면(모양 잡기 전): 강가(점토 캐기)와 작업판(불순물·물·반죽·흙띠). 그 장면에만 보인다.
export const riverbank = new Riverbank();
export const workbench = new Workbench();
stage.scene.add(riverbank.group, workbench.group);
export const canvas = stage.renderer.domElement;

// UI 버튼은 main.js 가 정한 처리 함수(actions.js 의 handleAction)로 보낸다.
let onAction = () => {};
export const ui = new CanvasUI((id, value) => onAction(id, value));
export function setActionHandler(fn) {
  onAction = fn;
}
