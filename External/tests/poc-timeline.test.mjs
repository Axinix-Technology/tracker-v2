import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateTimeline, dampProgress } from '../src/components/poc/timelineEvaluator.js';

test('evaluateTimeline is pure, deterministic, and reversible across any evaluation order', () => {
  const sample025 = evaluateTimeline(0.25);
  const sample050 = evaluateTimeline(0.5);
  const sample088 = evaluateTimeline(0.88);

  // Jump forward to 1.0, then reverse back to 0.50 and 0.25
  evaluateTimeline(1.0);
  const reverse050 = evaluateTimeline(0.5);
  const reverse025 = evaluateTimeline(0.25);
  const reverse088 = evaluateTimeline(0.88);

  assert.deepEqual(reverse050, sample050);
  assert.deepEqual(reverse025, sample025);
  assert.deepEqual(reverse088, sample088);
});

test('camera path moves strictly clockwise (monotonically non-decreasing azimuth 0 -> 360) without colliding with core', () => {
  let prevAzimuth = -1;
  for (let i = 0; i <= 100; i++) {
    const p = i / 100;
    const state = evaluateTimeline(p);
    assert.ok(
      state.camera.azimuthRad >= prevAzimuth - 1e-9,
      `Azimuth reversed at p=${p}: ${state.camera.azimuthDeg} < ${(prevAzimuth * 180) / Math.PI}`
    );
    assert.ok(
      state.camera.radius >= 9.0,
      `Camera came too close to core at p=${p}: radius=${state.camera.radius}`
    );
    prevAzimuth = state.camera.azimuthRad;
  }
});

test('Act 05 pulls camera back to reveal full ecosystem without narrowing FOV', () => {
  const mid = evaluateTimeline(0.47);
  const end = evaluateTimeline(1.0);
  assert.ok(end.camera.radius > mid.camera.radius * 2, 'Final camera radius must pull well back');
  assert.ok(end.camera.fov >= mid.camera.fov, 'Final FOV must not narrow against pullback');
});

test('environment luminance transitions smoothly from light (>0.8) to dark (<0.05)', () => {
  const start = evaluateTimeline(0.0);
  const end = evaluateTimeline(1.0);
  assert.ok(start.environment.envLuminance > 0.8);
  assert.equal(start.environment.isDarkEnv, false);
  assert.ok(end.environment.envLuminance < 0.05);
  assert.equal(end.environment.isDarkEnv, true);
});

test('dampProgress converges toward target with zero permanent drift', () => {
  let cur = 0.0;
  for (let i = 0; i < 120; i++) {
    cur = dampProgress(cur, 0.72, 1 / 60);
  }
  assert.equal(cur, 0.72);
});
