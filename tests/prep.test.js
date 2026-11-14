import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  stepWater, waterLevel, WATER_START, WATER_ZONE, WATER_SETTLE_S,
  coilRadius, rollCoil, COIL_START, COIL_GOAL,
} from '../src/core/prep.js';

// 1초 동안 0.1초씩 나눠 계산한다.
function run(water, pouring, seconds) {
  for (let i = 0; i < Math.round(seconds * 10); i++) water = stepWater(water, pouring, 0.1);
  return water;
}

test('물 넣기: 누르고 있으면 물기가 오르고, 손을 떼면 그대로 멈춘다', () => {
  const poured = run({ level: WATER_START, settled: 0 }, true, 1);
  assert.ok(poured.level > WATER_START);
  assert.equal(waterLevel(poured.level), 'dry');
  assert.equal(run(poured, false, 2).level, poured.level); // 모자랄 때는 저절로 바뀌지 않는다
});

test('물 넣기: 알맞은 칸에서 손을 떼고 잠깐 있어야 끝난다', () => {
  const ok = { level: (WATER_ZONE.from + WATER_ZONE.to) / 2, settled: 0 };
  assert.equal(stepWater(ok, true, 0.1).settled, 0); // 붓는 동안은 세지 않는다
  assert.ok(run(ok, false, 1).settled >= WATER_SETTLE_S);
  assert.equal(run({ level: 0.2, settled: 0 }, false, 5).settled, 0); // 모자라면 끝나지 않는다
});

test('물 넣기: 너무 많이 부어도 조금씩 말라 알맞은 칸으로 돌아온다', () => {
  const flooded = run({ level: WATER_START, settled: 0 }, true, 10);
  assert.equal(flooded.level, 1);
  assert.equal(waterLevel(flooded.level), 'wet');
  const dried = run(flooded, false, 10);
  assert.equal(waterLevel(dried.level), 'ok');
  assert.ok(dried.settled >= WATER_SETTLE_S);
});

test('흙띠: 굴린 만큼 길어지다가 목표 길이에서 멈춘다(방향과 무관)', () => {
  assert.ok(rollCoil(COIL_START, 1) > COIL_START);
  assert.equal(rollCoil(COIL_START, -1), rollCoil(COIL_START, 1));
  assert.equal(rollCoil(COIL_GOAL - 0.01, 5), COIL_GOAL);
});

test('흙띠: 길어질수록 가늘어지고 흙의 양은 그대로다', () => {
  assert.ok(coilRadius(COIL_GOAL) < coilRadius(COIL_START));
  const volume = (length) => Math.PI * coilRadius(length) ** 2 * length;
  assert.ok(Math.abs(volume(COIL_GOAL) - volume(COIL_START)) < 1e-9);
});
