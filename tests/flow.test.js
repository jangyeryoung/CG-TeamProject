import { test } from 'node:test';
import assert from 'node:assert/strict';
import { step, IdleTimer } from '../src/core/flow.js';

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
test('개발용 레벨 바로가기: 시작화면에서만 레벨 설명으로, 없는 레벨은 무시', () => {
  const title = { scene: 'title', level: 0, line: 0 };
  assert.deepEqual(step(title, { type: 'jump', level: 2 }, content), { scene: 'intro', level: 2, line: 0 });
  assert.equal(step(title, { type: 'jump', level: 3 }, content), title);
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
