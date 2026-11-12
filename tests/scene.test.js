import test from 'node:test';
import assert from 'node:assert/strict';
import { pinchZoom, ZOOM_MIN, ZOOM_MAX } from '../src/render/scene.js';

test('핀치 배율은 손가락 간격 비율을 따르고 범위 안에 있다', () => {
  assert.equal(pinchZoom(1, 100, 150), 1.5);
  assert.equal(pinchZoom(1.5, 100, 1000), ZOOM_MAX);
  assert.equal(pinchZoom(1, 100, 10), ZOOM_MIN);
});
