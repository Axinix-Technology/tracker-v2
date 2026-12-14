import * as THREE from 'three';
import { EXPANSION_CLUSTERS, smoothstep, lerp } from './timelineEvaluator';
import { buildRetailErpGroup, applyRetailErpToGroup } from './scenes/retailErpScene';
import { buildTeaShopGroup, applyTeaShopToGroup } from './scenes/teaShopScene';
import {
  create3DLaptop,
  create3DMonitor,
  create3DPerson,
  createScreenTexture,
  createSmoothDataArc,
  createWorkhubFiveCardsTexture,
  createWorkhubLogoPlaque,
} from './scenes/realisticProps';

export function buildAxinixScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#F8FAFC');
  scene.fog = new THREE.FogExp2('#F8FAFC', 0.01);

  // Studio Lighting
  const ambientLight = new THREE.AmbientLight(0xffffff, 1.35);
  scene.add(ambientLight);

  const keyLight = new THREE.DirectionalLight(0xf8fafc, 1.85);
  keyLight.position.set(6, 14, 12);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 48;
  keyLight.shadow.camera.left = -16;
  keyLight.shadow.camera.right = 16;
  keyLight.shadow.camera.top = 16;
  keyLight.shadow.camera.bottom = -16;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x1cc7f4, 0.9);
  rimLight.position.set(-10, 9, -10);
  scene.add(rimLight);

  const coreAccentLight = new THREE.PointLight(0x1cc7f4, 2.0, 22, 1.8);
  coreAccentLight.position.set(0, 3.2, 2.5);
  scene.add(coreAccentLight);

  // Clean architectural studio floor (no background image)
  const floorGeo = new THREE.CircleGeometry(24, 64);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x0b1528,
    roughness: 0.72,
    metalness: 0.15,
    transparent: true,
    opacity: 0.25,
  });
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = -0.02;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // Subtle stage halo ring
  const haloGeo = new THREE.RingGeometry(4.8, 4.92, 64);
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0x1cc7f4,
    transparent: true,
    opacity: 0.25,
    side: THREE.DoubleSide,
  });
  const stageHalo = new THREE.Mesh(haloGeo, haloMat);
  stageHalo.rotation.x = -Math.PI / 2;
  stageHalo.position.y = 0.01;
  scene.add(stageHalo);

  // ==========================================================
  // STORY 01: 5 SEPARATE LAPTOPS CONNECTED TO 1 PERSON ->
  //           CONVERGE INTO 1 WORKHUB SYSTEM + LOGO + 5 CARDS
  // ==========================================================
  const workhubRootGroup = new THREE.Group();
  scene.add(workhubRootGroup);

  // Central Person (initially juggling 5 separate laptops)
  const person = create3DPerson(0x1cc7f4, 1.15);
  person.position.set(0, 0, 0.2);
  workhubRootGroup.add(person);

  // Central Workhub Unified Display (slides up on scroll, showing Workhub Logo + 5 Cards)
  const workhubScreenTex = createWorkhubFiveCardsTexture();
  const mainMonitor = create3DMonitor(workhubScreenTex, 1.65);
  mainMonitor.position.set(0, -2.5, -0.8);
  mainMonitor.scale.setScalar(0.001);
  workhubRootGroup.add(mainMonitor);

  // 3D Workhub Logo Plaque (slides up above the unified system)
  const workhubLogo = createWorkhubLogoPlaque(1.0);
  workhubLogo.position.set(0, 3.65, -0.75);
  workhubLogo.scale.setScalar(0.001);
  workhubRootGroup.add(workhubLogo);

  // 5 Separate Standalone App Laptops (spread wide initially -> merge into 1 Workhub system)
  const laptopModules = [
    {
      header: 'APP 01 · ATTENDANCE & HR',
      badge: 'STANDALONE APP',
      accent: '#1CC7F4',
      headline: 'Attendance & HR App',
      rows: [
        { label: 'Daily Check-In', sub: 'Separate punch & shift app', value: '24/26', color: '#1CC7F4' },
        { label: 'Leave Requests', sub: 'Requires separate login', value: 'Open', color: '#F59E0B' },
      ],
      spreadPos: [-4.1, 0.0, 1.15],
      spreadRotY: 0.42,
      unifiedPos: [0.0, 0.0, -0.4],
      unifiedRotY: 0.0,
    },
    {
      header: 'APP 02 · TASKS & PROJECTS',
      badge: 'STANDALONE APP',
      accent: '#10B981',
      headline: 'Tasks & Projects App',
      rows: [
        { label: 'Team Work Queues', sub: 'Disconnected from HR', value: '18 Due', color: '#10B981' },
        { label: 'Manager Sign-Offs', sub: 'Tracked in separate tool', value: 'Pending', color: '#F59E0B' },
      ],
      spreadPos: [-2.15, 0.0, 2.1],
      spreadRotY: 0.22,
      unifiedPos: [0.0, 0.0, -0.4],
      unifiedRotY: 0.0,
    },
    {
      header: 'APP 03 · PAYROLL & EXPENSES',
      badge: 'STANDALONE APP',
      accent: '#38BDF8',
      headline: 'Payroll & Expense App',
      rows: [
        { label: 'Salary Calculation', sub: 'Manual CSV import', value: 'Manual', color: '#38BDF8' },
        { label: 'Travel Claims', sub: 'Separate reimbursement app', value: '12 Claims', color: '#F59E0B' },
      ],
      spreadPos: [0.0, 0.0, 2.45],
      spreadRotY: 0.0,
      unifiedPos: [0.0, 0.0, -0.4],
      unifiedRotY: 0.0,
    },
    {
      header: 'APP 04 · CRM & BILLING',
      badge: 'STANDALONE APP',
      accent: '#F59E0B',
      headline: 'CRM & Billing App',
      rows: [
        { label: 'Client Inquiries', sub: 'Separate sales app', value: '14 Leads', color: '#F59E0B' },
        { label: 'GST Invoices', sub: 'Separate accounting tool', value: 'Due', color: '#1CC7F4' },
      ],
      spreadPos: [2.15, 0.0, 2.1],
      spreadRotY: -0.22,
      unifiedPos: [0.0, 0.0, -0.4],
      unifiedRotY: 0.0,
    },
    {
      header: 'APP 05 · ASSETS & SUPPORT',
      badge: 'STANDALONE APP',
      accent: '#A78BFA',
      headline: 'Assets & Support App',
      rows: [
        { label: 'Company Laptops', sub: 'Separate inventory app', value: '142', color: '#A78BFA' },
        { label: 'Support Tickets', sub: 'Separate helpdesk inbox', value: '9 Open', color: '#10B981' },
      ],
      spreadPos: [4.1, 0.0, 1.15],
      spreadRotY: -0.42,
      unifiedPos: [0.0, 0.0, -0.4],
      unifiedRotY: 0.0,
    },
  ];

  const foundationItems = [];
  const capabilityGroups = [];
  const personArcs = [];

  laptopModules.forEach((mod) => {
    const tex = createScreenTexture({
      header: mod.header,
      badge: mod.badge,
      accent: mod.accent,
      headline: mod.headline,
      rows: mod.rows,
    });
    const laptop = create3DLaptop(tex, 1.08);
    laptop.position.set(...mod.spreadPos);
    laptop.rotation.y = mod.spreadRotY;
    workhubRootGroup.add(laptop);

    foundationItems.push({
      mesh: laptop,
      spreadPos: mod.spreadPos,
      spreadRotY: mod.spreadRotY,
      unifiedPos: mod.unifiedPos,
      unifiedRotY: mod.unifiedRotY,
      labelOffset: new THREE.Vector3(0, 1.2, 0),
    });

    capabilityGroups.push({
      group: laptop,
      calloutOffset: new THREE.Vector3(0, 1.4, 0),
    });

    // Connection arc from the 1 central Person to each individual laptop
    const arc = createSmoothDataArc(
      [0, 1.25, 0.2],
      [mod.spreadPos[0], 0.55, mod.spreadPos[2]],
      0x1cc7f4,
      0.65
    );
    workhubRootGroup.add(arc.group);
    personArcs.push(arc);
  });

  // ==========================================================
  // STORY 02 & STORY 03
  // ==========================================================
  const retailErpRig = buildRetailErpGroup();
  scene.add(retailErpRig.root);

  const teaShopRig = buildTeaShopGroup();
  scene.add(teaShopRig.root);

  return {
    scene,
    workhubRootGroup,
    person,
    mainMonitor,
    workhubLogo,
    foundationItems,
    capabilityGroups,
    personArcs,
    retailErpRig,
    teaShopRig,
    stageHaloMat: haloMat,
    lights: {
      ambientLight,
      keyLight,
      rimLight,
      coreAccentLight,
    },
    expansionAnchors: EXPANSION_CLUSTERS,
  };
}

function applyWorkhubToScene(rig, state) {
  const { progress, geometry } = state;

  // 0.0 -> 0.18: 5 separate laptops connected to 1 person
  // 0.18 -> 0.52: laptops converge into 1 Workhub system; Workhub monitor & logo slide up
  const unify = smoothstep(0.16, 0.52, progress);
  const monitorReveal = smoothstep(0.28, 0.58, progress);
  const logoReveal = smoothstep(0.36, 0.65, progress);

  // Person scales down / fades out as Workhub unifies the 5 tools
  const personScale = Math.max(0.001, 1 - unify * 0.99);
  rig.person.visible = personScale > 0.02;
  rig.person.scale.setScalar(personScale * 1.15);
  rig.person.position.y = -unify * 0.8;

  // Connection arcs from Person -> 5 separate laptops fade out once unified
  rig.personArcs.forEach((arc, idx) => {
    arc.group.visible = unify < 0.85;
    arc.tubeMat.opacity = (1 - unify) * 0.65;
    const t = (progress * 3.5 + idx * 0.2) % 1;
    arc.pulseMesh.position.copy(arc.curve.getPointAt(t));
    arc.pulseMesh.visible = unify < 0.75;
  });

  // 5 Laptops slide inward and merge into the single Workhub system, leaving Workhub alone at the end
  const mergeOut = smoothstep(0.32, 0.56, progress);
  const laptopScale = Math.max(0.001, (1 - mergeOut) * 1.08);
  rig.foundationItems.forEach((item, idx) => {
    const focus = geometry.capabilityFocus[idx] || 0;
    const x = lerp(item.spreadPos[0], item.unifiedPos[0], unify);
    const z = lerp(item.spreadPos[2], item.unifiedPos[2], unify);
    const rotY = lerp(item.spreadRotY, item.unifiedRotY, unify);
    const slideY = focus * 0.12 - mergeOut * 0.4;

    item.mesh.visible = mergeOut < 0.96;
    item.mesh.scale.setScalar(laptopScale);
    item.mesh.position.set(x, slideY, z);
    item.mesh.rotation.y = rotY;
  });

  // Central Workhub Monitor (showing 5 Apps in 1) slides up & zooms into focus alone
  rig.mainMonitor.visible = monitorReveal > 0.02;
  rig.mainMonitor.scale.setScalar(Math.max(0.001, monitorReveal * 1.55));
  rig.mainMonitor.position.y = lerp(-1.5, -0.1, monitorReveal);

  // Workhub Logo Plaque slides up cleanly above the monitor without clipping top bar
  rig.workhubLogo.visible = logoReveal > 0.02;
  rig.workhubLogo.scale.setScalar(Math.max(0.001, logoReveal * 0.92));
  rig.workhubLogo.position.y = lerp(2.2, 3.15, logoReveal);
}

function applySharedEnvironment(rig, environment, { isMobile = false } = {}) {
  rig.scene.background.setRGB(
    environment.bgRgb[0] / 255,
    environment.bgRgb[1] / 255,
    environment.bgRgb[2] / 255,
    THREE.SRGBColorSpace
  );
  rig.scene.fog.color.copy(rig.scene.background);
  rig.scene.fog.density = isMobile ? environment.fogDensity * 0.45 : environment.fogDensity * 0.65;

  if (rig.stageHaloMat) {
    rig.stageHaloMat.color.setRGB(
      environment.accentColorRgb[0] / 255,
      environment.accentColorRgb[1] / 255,
      environment.accentColorRgb[2] / 255,
      THREE.SRGBColorSpace
    );
    rig.stageHaloMat.opacity = environment.isDarkEnv ? 0.35 : 0.2;
  }

  rig.lights.ambientLight.intensity = Math.max(1.0, environment.ambientIntensity);
  rig.lights.keyLight.intensity = environment.keyIntensity;
  rig.lights.coreAccentLight.color.setRGB(
    environment.accentColorRgb[0] / 255,
    environment.accentColorRgb[1] / 255,
    environment.accentColorRgb[2] / 255,
    THREE.SRGBColorSpace
  );
  rig.lights.coreAccentLight.intensity = environment.accentIntensity * 2.0;
  rig.lights.rimLight.intensity = environment.rimIntensity * 1.1;
}

function setGroupOpacity(root, alpha) {
  const clamped = Math.max(0, Math.min(1, alpha));
  root.traverse((obj) => {
    if (!obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((m) => {
      if (m.userData.baseOpacity === undefined) {
        m.userData.baseOpacity = m.opacity !== undefined ? m.opacity : 1;
        m.userData.baseTransparent = Boolean(m.transparent);
      }
      const targetOpacity = m.userData.baseOpacity * clamped;
      m.transparent = m.userData.baseTransparent || clamped < 0.995;
      m.opacity = targetOpacity;
      m.depthWrite = clamped >= 0.98 && !m.userData.baseTransparent;
    });
  });
}

export function applyMultiStoryToScene(rig, multiState, { isMobile = false } = {}) {
  applySharedEnvironment(rig, multiState.environment, { isMobile });

  const { activeStoryIndex, transition, storyStates, progress } = multiState;

  const getStoryRoot = (idx) => {
    if (idx === 0) return rig.workhubRootGroup;
    if (idx === 1) return rig.retailErpRig.root;
    return rig.teaShopRig.root;
  };

  [0, 1, 2].forEach((idx) => {
    const r = getStoryRoot(idx);
    r.visible = false;
    r.scale.setScalar(1);
    r.position.set(0, 0, 0);
  });

  const applyStoryByIndex = (idx, st) => {
    if (!st) return;
    if (idx === 0) applyWorkhubToScene(rig, st);
    else if (idx === 1) applyRetailErpToGroup(rig.retailErpRig, st, progress);
    else applyTeaShopToGroup(rig.teaShopRig, st, progress);
  };

  if (transition.isTransitioning) {
    const fromRoot = getStoryRoot(transition.fromIndex);
    const toRoot = getStoryRoot(transition.toIndex);
    const eased = smoothstep(0, 1, transition.t);
    const fromAlpha = 1 - smoothstep(0.0, 0.72, transition.t);
    const toAlpha = smoothstep(0.28, 1.0, transition.t);

    // Distinct horizontal stage swap (outgoing slides left, incoming slides in from right)
    fromRoot.visible = fromAlpha > 0.01;
    fromRoot.scale.setScalar(Math.max(0.001, 1 - eased * 0.16));
    fromRoot.position.set(-eased * 10.5, 0, -eased * 1.4);

    toRoot.visible = toAlpha > 0.01;
    toRoot.scale.setScalar(Math.max(0.001, 0.84 + eased * 0.16));
    toRoot.position.set((1 - eased) * 10.5, 0, (1 - eased) * 1.0);

    applyStoryByIndex(transition.fromIndex, storyStates[transition.fromStory.id]);
    applyStoryByIndex(transition.toIndex, storyStates[transition.toStory.id]);
    setGroupOpacity(fromRoot, fromAlpha);
    setGroupOpacity(toRoot, toAlpha);
    applySharedEnvironment(rig, multiState.environment, { isMobile });
  } else {
    const activeRoot = getStoryRoot(activeStoryIndex);
    activeRoot.visible = true;
    activeRoot.position.set(0, 0, 0);
    activeRoot.scale.setScalar(1);
    applyStoryByIndex(activeStoryIndex, storyStates[multiState.activeStory.id]);
    setGroupOpacity(activeRoot, 1);
  }
}

export function disposeScene(scene) {
  scene.traverse((obj) => {
    if (obj.geometry) {
      obj.geometry.dispose();
    }
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => {
          if (m.map) m.map.dispose();
          m.dispose();
        });
      } else {
        if (obj.material.map) obj.material.map.dispose();
        obj.material.dispose();
      }
    }
  });
}
