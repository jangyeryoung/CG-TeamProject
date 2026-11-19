// 화면 흐름: 시작화면 → 스토리 → [레벨 = 설명 → 재료 준비 → 제작 → 결과] → 엔딩 → 시작화면 (flow.md 3)
// 한 게임에서는 시작할 때 고른 레벨 하나만 한다.
// flow = { scene, level, line(대사 번호), pass?(결과) }. 받을 수 없는 이벤트면 같은 flow 를 그대로 돌려준다.

const TITLE = { scene: 'title', level: 0, line: 0 };

// 한 줄씩 보여 주는 글 화면의 대사 목록(글 화면이 아니면 null)
export function linesOf(flow, content) {
  if (flow.scene === 'story') return content.story;
  if (flow.scene === 'intro') return content.levels[flow.level].intro;
  if (flow.scene === 'ending') return content.ending;
  return null;
}

// 글 화면을 다 보거나 건너뛰었을 때 갈 곳
function afterLines(flow) {
  if (flow.scene === 'story') return { scene: 'intro', level: flow.level, line: 0 };
  if (flow.scene === 'intro') return { scene: 'prep', level: flow.level, line: 0 }; // 재료 준비(다섯 장면)를 거쳐 제작으로
  return TITLE;
}

export function step(flow, event, content) {
  const { scene, level, line } = flow;
  const lines = linesOf(flow, content);
  switch (event.type) {
    case 'start':
      return scene === 'title' ? { scene: 'story', level: event.level ?? 0, line: 0 } : flow;
    case 'tap':
      if (!lines) return flow;
      return line + 1 < lines.length ? { ...flow, line: line + 1 } : afterLines(flow);
    case 'skip':
      return lines ? afterLines(flow) : flow;
    case 'prepared': // 재료 준비를 마치면 제작으로(개발용 건너뛰기도 이 이벤트)
      return scene === 'prep' ? { scene: 'make', level, line: 0 } : flow;
    case 'submit':
      return scene === 'make' ? { scene: 'result', level, line: 0, pass: event.pass } : flow;
    case 'restart': // 설명은 다시 보지 않고 제작부터
      return scene === 'result' ? { scene: 'make', level, line: 0 } : flow;
    case 'next': // 성공했을 때만 엔딩으로
      return scene === 'result' && flow.pass ? { scene: 'ending', level, line: 0 } : flow;
    case 'jump': // 개발용: 시작화면에서 레벨 설명(그 레벨의 시작)으로 바로 간다
      return scene === 'title' && content.levels[event.level] ? { scene: 'intro', level: event.level, line: 0 } : flow;
    case 'idle':
      return scene === 'title' ? flow : TITLE;
    default:
      return flow;
  }
}

// 무조작 타이머(flow.md 7): 마지막 조작 뒤 idleMs 가 지나면 경고, 다시 warnMs 가 지나면 처음으로.
// 포인터를 누르고 있는 동안은 조작 중으로 본다.
export class IdleTimer {
  constructor(idleMs = 120000, warnMs = 10000) {
    this.idleMs = idleMs;
    this.warnMs = warnMs;
    this.last = 0;
  }

  poke(now) {
    this.last = now;
  }

  state(now, holding) {
    const t = now - this.last;
    if (holding || t < this.idleMs) return 'ok';
    return t < this.idleMs + this.warnMs ? 'warn' : 'reset';
  }

  // 경고 중 처음으로 돌아가기까지 남은 초(올림)
  secondsLeft(now) {
    return Math.max(0, Math.ceil((this.last + this.idleMs + this.warnMs - now) / 1000));
  }
}
