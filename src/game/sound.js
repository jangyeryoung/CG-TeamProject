// 소리: 효과음과 배경음악. 파일은 public/sounds/ 에 있다.
// 브라우저는 사용자가 화면을 한 번 누르기 전에는 소리를 막으므로, 처음 누를 때 배경음악을 시작한다.

const BASE = import.meta.env.BASE_URL + 'sounds/';

// 이름: [파일, 음량(0~1), 반복 여부]. 소리가 너무 크거나 작으면 여기 음량만 고친다.
const SOUNDS = {
  bgm: ['bgm.mp3', 0.25, true],
  click: ['click.mp3', 0.6, false],
  water: ['water.mp3', 1, true],
  stone: ['stone.mp3', 0.6, false],
  fire: ['fire.mp3', 1, true],
  dig: ['dig.mp3', 0.5, false],
  knead: ['knead.mp3', 1, true],
  coil: ['coil.mp3', 1, true],
};
const SFX_SCALE = 0.7;
const BGM_END = 169; // bgm.mp3 는 169초쯤부터 조용해지므로 거기서 처음으로 되돌린다.

const audios = {};
for (const [name, [file, volume, loop]] of Object.entries(SOUNDS)) {
  const a = new Audio(BASE + file);
  a.preload = 'auto';
  a.volume = name === 'bgm' ? volume : volume * SFX_SCALE;
  a.loop = loop;
  audios[name] = a;
}
audios.bgm.addEventListener('timeupdate', () => {
  if (audios.bgm.currentTime > BGM_END) audios.bgm.currentTime = 0;
});

let muted = false;

function start(name) {
  // 아직 화면을 누른 적이 없으면 브라우저가 막는다. 그때는 조용히 넘어간다.
  audios[name].play().catch(() => {});
}

// 효과음 한 번 재생(연달아 누르면 처음부터 다시)
export function play(name) {
  audios[name].currentTime = 0;
  start(name);
}

// 반복 소리(물 붓는 소리, 불 소리) 시작과 멈춤. from: 시작 지점(초)
export function startLoop(name, from = 0) {
  audios[name].currentTime = from;
  start(name);
}

// 이미 울리는 중이면 그대로 두고, 멈춰 있을 때만 시작한다(누른 채 움직이는 동안 매번 처음으로 되돌아가지 않게)
export function keepLoop(name) {
  if (audios[name].paused) start(name);
}

export function stopLoop(name) {
  audios[name].pause();
  audios[name].currentTime = 0;
}

// 음소거 켜기/끄기. 돌아오는 값이 지금 음소거 상태다.
export function toggleMuted() {
  muted = !muted;
  for (const a of Object.values(audios)) a.muted = muted;
  return muted;
}

// 처음 화면을 누를 때 배경음악을 시작한다.
window.addEventListener('pointerdown', () => start('bgm'), { once: true });