import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepFire, heatLevel, HEAT_UP, HEAT_DOWN, HEAT_ZONE, FIRE_GOAL_S } from '../src/core/fire.js';

test('누르면 불이 세지고, 떼면 조금씩 약해진다', () => {
  assert.ok(Math.abs(stepFire({ heat: 0.2, baked: 0 }, true, 1).heat - (0.2 + HEAT_UP)) < 1e-9);
  assert.ok(Math.abs(stepFire({ heat: 0.5, baked: 0 }, false, 1).heat - (0.5 - HEAT_DOWN)) < 1e-9);
  assert.ok(HEAT_DOWN < HEAT_UP);
});

test('불 세기는 0~1 을 벗어나지 않는다', () => {
  assert.equal(stepFire({ heat: 0.95, baked: 0 }, true, 1).heat, 1);
  assert.equal(stepFire({ heat: 0.05, baked: 0 }, false, 1).heat, 0);
});

test('알맞은 구간에 있는 동안만 구운 시간이 쌓이고, 목표 시간에서 멈춘다', () => {
  const mid = (HEAT_ZONE.from + HEAT_ZONE.to) / 2;
  assert.equal(heatLevel(mid), 'ok');
  assert.equal(heatLevel(HEAT_ZONE.from - 0.01), 'low');
  assert.equal(heatLevel(HEAT_ZONE.to + 0.01), 'high');
  assert.equal(stepFire({ heat: 0.1, baked: 3 }, false, 0.1).baked, 3);
  assert.ok(Math.abs(stepFire({ heat: mid, baked: 3 }, false, 0.1).baked - 3.1) < 1e-9);
  assert.equal(stepFire({ heat: mid, baked: FIRE_GOAL_S - 0.01 }, false, 0.1).baked, FIRE_GOAL_S);
});

test('가끔 눌러 주면 알맞은 구간에 머물며 다 구울 수 있다', () => {
  let fire = { heat: 0.2, baked: 0 };
  let t = 0;
  // 막대가 알맞은 칸 아래쪽에 닿으면 누르고, 위쪽 가까이 가면 뗀다.
  let held = true;
  while (fire.baked < FIRE_GOAL_S && t < 30) {
    if (fire.heat > HEAT_ZONE.to - 0.05) held = false;
    if (fire.heat < HEAT_ZONE.from + 0.05) held = true;
    fire = stepFire(fire, held, 1 / 60);
    t += 1 / 60;
  }
  assert.equal(fire.baked, FIRE_GOAL_S);
  assert.ok(t < 15, `${t}초 걸림`);
});
