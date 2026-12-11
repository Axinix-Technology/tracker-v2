import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { buildAxinixScene, applyTimelineToScene, disposeScene } from './sceneBuilder';
import { evaluateTimeline, dampProgress, CAPABILITY_MODULES } from './timelineEvaluator';

export default function PersistentCanvas({
  targetProgressRef,
  onSyncHud,
  onWebGLUnsupported,
}) {
  const containerRef = useRef(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      if (onWebGLUnsupported) onWebGLUnsupported();
      return undefined;
    }

    if (!renderer || !renderer.getContext()) {
      if (onWebGLUnsupported) onWebGLUnsupported();
      return undefined;
    }

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const rig = buildAxinixScene();
    const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 140);

    let width = container.clientWidth || window.innerWidth;
    let height = container.clientHeight || window.innerHeight;
    let isMobile = width < 768;

    const updateSize = () => {
      width = container.clientWidth || window.innerWidth;
      height = container.clientHeight || window.innerHeight;
      isMobile = width < 768;
      const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(height, 1);
      camera.updateProjectionMatrix();
    };
    updateSize();

    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(container);

    let contextLost = false;
    let rafId = 0;

    const handleContextLost = (ev) => {
      ev.preventDefault();
      contextLost = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
    const handleContextRestored = () => {
      contextLost = false;
      lastTime = performance.now();
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    let renderProgress = targetProgressRef.current;
    let lastTime = performance.now();

    const debugEnabled =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('debugCamera') === '1';
    const projVec = new THREE.Vector3();

    const tick = (now) => {
      if (contextLost) {
        rafId = 0;
        return;
      }
      rafId = window.requestAnimationFrame(tick);

      const dt = (now - lastTime) / 1000;
      lastTime = now;

      const target = targetProgressRef.current;
      renderProgress = dampProgress(renderProgress, target, dt, 8.5);

      const state = evaluateTimeline(renderProgress, { isMobile });

      // Update camera
      camera.position.set(...state.camera.position);
      camera.lookAt(...state.camera.lookAt);
      if (Math.abs(camera.fov - state.camera.fov) > 0.05) {
        camera.fov = state.camera.fov;
        camera.updateProjectionMatrix();
      }

      // Update 3D scene
      applyTimelineToScene(rig, state, { isMobile });
      renderer.render(rig.scene, camera);

      // Project Act 03 capability anchor coordinates (DOM-only, zero React setState)
      if (onSyncHud) {
        const projected = rig.capabilityGroups.map((cap, idx) => {
          cap.group.getWorldPosition(projVec);
          projVec.add(cap.calloutOffset);
          projVec.project(camera);
          return {
            id: CAPABILITY_MODULES[idx].id,
            x: (projVec.x * 0.5 + 0.5) * width,
            y: (-projVec.y * 0.5 + 0.5) * height,
            visible: projVec.z < 1 && state.geometry.capabilityFocus[idx] > 0.25,
            focus: state.geometry.capabilityFocus[idx],
          };
        });
        onSyncHud(state, projected, debugEnabled);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      disposeScene(rig.scene);
      renderer.dispose();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    };
  }, [targetProgressRef, onSyncHud, onWebGLUnsupported]);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 w-full h-full"
      aria-hidden="true"
    />
  );
}
