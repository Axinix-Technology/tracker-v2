import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateTimeline, dampProgress } from '../src/components/poc/timelineEvaluator.js';
import { evaluateMultiStoryTimeline, STORIES } from '../src/components/poc/stories/storyRegistry.js';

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

test('camera path stays front-facing (no 360° spin) and zooms in safely without colliding with scene', () => {
  for (let i = 0; i <= 100; i++) {
    const p = i / 100;
    const state = evaluateTimeline(p);
    assert.ok(
      Math.abs(state.camera.azimuthDeg) <= 15,
      `Azimuth exceeded front-facing bounds at p=${p}: ${state.camera.azimuthDeg}`
    );
    assert.ok(
      state.camera.radius >= 8.0,
      `Camera came too close to scene at p=${p}: radius=${state.camera.radius}`
    );
  }
});

test('camera zooms in smoothly from 5 separated laptops to unified Workhub system', () => {
  const start = evaluateTimeline(0.0);
  const end = evaluateTimeline(1.0);
  assert.ok(end.camera.radius < start.camera.radius, 'Final camera radius must zoom in toward Workhub');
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

test('camera story zooms in toward unified Workhub and holds Act 05 reveal (0.94..1.00)', () => {
  const act1 = evaluateTimeline(0.0);
  const act2 = evaluateTimeline(0.32);
  const act3 = evaluateTimeline(0.47);
  const holdStart = evaluateTimeline(0.94);
  const holdEnd = evaluateTimeline(1.0);

  assert.ok(act2.camera.radius < act1.camera.radius, 'Act 02 must zoom in from Act 01 separated laptops');
  assert.ok(act3.camera.radius < act2.camera.radius, 'Act 03 must zoom closer to Workhub');
  assert.deepEqual(holdEnd.camera, holdStart.camera, 'Act 05 camera must hold steady from 0.94 to 1.00');
  assert.equal(holdStart.geometry.keystoneReveal, 1);
  assert.equal(holdEnd.geometry.keystoneReveal, 1);
});

test('each act provides valid accentColorRgb and fogDensity', () => {
  [0.0, 0.2, 0.48, 0.74, 0.96].forEach((p) => {
    const state = evaluateTimeline(p);
    assert.equal(state.environment.accentColorRgb.length, 3);
    state.environment.accentColorRgb.forEach((c) => {
      assert.ok(Number.isFinite(c) && c >= 0 && c <= 255);
    });
    assert.ok(Number.isFinite(state.environment.fogDensity) && state.environment.fogDensity > 0);
  });
});

test('evaluateMultiStoryTimeline transitions cleanly across all 3 stories and bridges', () => {
  assert.equal(STORIES.length, 3);

  const s1 = evaluateMultiStoryTimeline(0.1);
  const t12 = evaluateMultiStoryTimeline(0.327);
  const s2 = evaluateMultiStoryTimeline(0.5);
  const t23 = evaluateMultiStoryTimeline(0.677);
  const s3 = evaluateMultiStoryTimeline(0.85);

  assert.equal(s1.activeStory.id, 'workhub');
  assert.equal(s1.transition.isTransitioning, false);

  assert.equal(t12.transition.isTransitioning, true);
  assert.equal(t12.transition.fromStory.id, 'workhub');
  assert.equal(t12.transition.toStory.id, 'retail-erp');

  assert.equal(s2.activeStory.id, 'retail-erp');
  assert.equal(s2.activeStory.scenes.length, 7);

  assert.equal(t23.transition.isTransitioning, true);
  assert.equal(t23.transition.fromStory.id, 'retail-erp');
  assert.equal(t23.transition.toStory.id, 'chai-pos');

  assert.equal(s3.activeStory.id, 'chai-pos');
  assert.equal(s3.activeStory.scenes.length, 6);
});

test('multi-story point-outs activate only within their narrow beat windows', () => {
  const retail = STORIES[1];
  const poWindow = evaluateMultiStoryTimeline(retail.start + 0.20 * (retail.end - retail.start));
  assert.equal(poWindow.activeStory.id, 'retail-erp');
  assert.ok(poWindow.pointOuts.length >= 1, 'Expected active point-out in Retail ERP Scene 2');
  assert.ok(poWindow.pointOuts[0].opacity > 0);
});
