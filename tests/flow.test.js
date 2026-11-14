import { test } from 'node:test';
import assert from 'node:assert/strict';
import { step, IdleTimer } from '../src/core/flow.js';

const content = { story: ['a', 'b'], levels: [{ intro: ['x'] }, { intro: ['y'] }], ending: ['e'] };
test('시작부터 엔딩까지: 시작할 때 고른 레벨 하나만 한다', () => {
  let f = { scene: 'title', level: 0, line: 0 };
  f = step(f, { type: 'start', level: 1 }, content);  assert.deepEqual([f.scene, f.level], ['story', 1]);
  f = step(f, { type: 'tap' }, content);    assert.equal(f.line, 1);
  f = step(f, { type: 'tap' }, content);    assert.deepEqual([f.scene, f.level], ['intro', 1]);
  f = step(f, { type: 'skip' }, content);   assert.equal(f.scene, 'prep'); // 설명 뒤에는 재료 준비
  assert.equal(step(f, { type: 'tap' }, content), f);              // 재료 준비는 누르거나 건너뛰어 넘기지 않는다
  assert.equal(step(f, { type: 'skip' }, content), f);
  f = step(f, { type: 'prepared' }, content); assert.equal(f.scene, 'make');
  f = step(f, { type: 'submit', pass: false }, content); assert.equal(f.scene, 'result');
  assert.equal(step(f, { type: 'next' }, content), f);            // 실패 시 넘어갈 수 없음
  assert.equal(step(f, { type: 'restart' }, content).scene, 'make'); // 설명 다시 안 봄
  f = step(step(f, { type: 'restart' }, content), { type: 'submit', pass: true }, content);
  f = step(f, { type: 'next' }, content);   assert.equal(f.scene, 'ending');
  f = step(f, { type: 'tap' }, content);    assert.equal(f.scene, 'title');
});
test('첫 레벨을 골라도 성공하면 바로 엔딩', () => {
  const f = step({ scene: 'result', level: 0, line: 0, pass: true }, { type: 'next' }, content);
  assert.equal(f.scene, 'ending');
});
test('개발용 레벨 바로가기: 시작화면에서만 레벨 설명으로, 없는 레벨은 무시', () => {
  const title = { scene: 'title', level: 0, line: 0 };
  assert.deepEqual(step(title, { type: 'jump', level: 1 }, content), { scene: 'intro', level: 1, line: 0 });
  assert.equal(step(title, { type: 'jump', level: 2 }, content), title);
  const story = { scene: 'story', level: 0, line: 0 };
  assert.equal(step(story, { type: 'jump', level: 1 }, content), story);
});
test('무조작: 2분 뒤 경고, 10초 뒤 처음으로, 누르고 있으면 계속', () => {
  const t = new IdleTimer();
  t.poke(0);
  assert.equal(t.state(119_000, false), 'ok');
  assert.equal(t.state(121_000, false), 'warn');
  assert.equal(t.state(131_000, false), 'reset');
  assert.equal(t.state(131_000, true), 'ok');
});
