import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { buildAxinixScene, applyMultiStoryToScene, disposeScene } from './sceneBuilder';
import { dampProgress, CAPABILITY_MODULES, FOUNDATION_NODES } from './timelineEvaluator';
import { evaluateMultiStoryTimeline } from './stories/storyRegistry';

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
    let aspect = width / Math.max(height, 1);
    let isMobile = width < 768;

    const updateSize = () => {
      width = container.clientWidth || window.innerWidth;
      height = container.clientHeight || window.innerHeight;
      aspect = width / Math.max(height, 1);
      isMobile = width < 768;
      const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      camera.aspect = aspect;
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
      renderProgress = dampProgress(renderProgress, target, dt, 5.5);

      const state = evaluateMultiStoryTimeline(renderProgress, { isMobile });

      // Update camera with aspect-ratio adaptation so portrait phones never crop 3D models
      const [cx, cy, cz] = state.camera.position;
      const [lx, ly, lz] = state.camera.lookAt;
      if (aspect < 0.95) {
        const distScale = Math.min(1.85, Math.max(1.0, 0.78 / Math.max(aspect, 0.42)));
        const adjLy = ly - 0.55 * (1 - aspect);
        camera.position.set(
          lx + (cx - lx) * distScale,
          adjLy + (cy - ly) * distScale,
          lz + (cz - lz) * distScale
        );
        camera.lookAt(lx, adjLy, lz);
      } else {
        camera.position.set(cx, cy, cz);
        camera.lookAt(lx, ly, lz);
      }
      if (Math.abs(camera.fov - state.camera.fov) > 0.05) {
        camera.fov = state.camera.fov;
        camera.updateProjectionMatrix();
      }

      // Update 3D scene
      applyMultiStoryToScene(rig, state, { isMobile });
      renderer.render(rig.scene, camera);

      // Project HUD callout anchor coordinates (DOM-only, zero React setState)
      if (onSyncHud) {
        const workhubState = state.workhubState;
        const projected =
          workhubState && state.activeStoryIndex === 0
            ? rig.capabilityGroups.map((cap, idx) => {
                cap.group.getWorldPosition(projVec);
                projVec.add(cap.calloutOffset);
                projVec.project(camera);
                return {
                  id: CAPABILITY_MODULES[idx].id,
                  x: (projVec.x * 0.5 + 0.5) * width,
                  y: (-projVec.y * 0.5 + 0.5) * height,
                  visible: projVec.z < 1 && workhubState.geometry.capabilityFocus[idx] > 0.25,
                  focus: workhubState.geometry.capabilityFocus[idx],
                };
              })
            : [];

        const foundationProjected =
          workhubState &&
          state.activeStoryIndex === 0 &&
          workhubState.geometry.foundationLabelOpacity > 0.02
            ? rig.foundationItems.map((item, idx) => {
                item.mesh.getWorldPosition(projVec);
                projVec.add(item.labelOffset);
                projVec.project(camera);
                return {
                  id: FOUNDATION_NODES[idx].id,
                  x: (projVec.x * 0.5 + 0.5) * width,
                  y: (-projVec.y * 0.5 + 0.5) * height,
                  visible:
                    projVec.z > -1 &&
                    projVec.z < 1 &&
                    Math.abs(projVec.x) <= 1.02 &&
                    Math.abs(projVec.y) <= 1.02,
                };
              })
            : [];

        const pointOutProjected = (state.pointOuts || []).map((po) => {
          projVec.set(po.anchor[0], po.anchor[1], po.anchor[2]);
          projVec.project(camera);
          return {
            id: po.id,
            title: po.title,
            detail: po.detail,
            opacity: po.opacity,
            x: (projVec.x * 0.5 + 0.5) * width,
            y: (-projVec.y * 0.5 + 0.5) * height,
            visible: projVec.z > -1 && projVec.z < 1,
          };
        });

        const entityTagProjected = (state.entityTags || []).map((et) => {
          projVec.set(et.anchor[0], et.anchor[1], et.anchor[2]);
          projVec.project(camera);
          return {
            id: et.id,
            tag: et.tag,
            label: et.label,
            opacity: et.opacity,
            x: (projVec.x * 0.5 + 0.5) * width,
            y: (-projVec.y * 0.5 + 0.5) * height,
            visible:
              projVec.z > -1 &&
              projVec.z < 1 &&
              Math.abs(projVec.x) <= 1.05 &&
              Math.abs(projVec.y) <= 1.05,
          };
        });

        onSyncHud(state, projected, debugEnabled, foundationProjected, pointOutProjected, entityTagProjected);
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
