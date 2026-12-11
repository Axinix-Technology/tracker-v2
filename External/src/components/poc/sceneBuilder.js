import * as THREE from 'three';
import { EXPANSION_CLUSTERS } from './timelineEvaluator';

function createEdges(geometry, colorHex = 0x334155, opacity = 0.55) {
  const edgesGeo = new THREE.EdgesGeometry(geometry);
  const edgesMat = new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity,
  });
  return new THREE.LineSegments(edgesGeo, edgesMat);
}

function createArchBlock(w, h, d, material, edgeColor = 0x64748b, edgeOpacity = 0.45) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const edges = createEdges(geo, edgeColor, edgeOpacity);
  mesh.add(edges);
  return { mesh, edges };
}

function createBeamBetween(startArr, endArr, radius, material, pulseMaterial) {
  const start = new THREE.Vector3(...startArr);
  const end = new THREE.Vector3(...endArr);
  const dir = new THREE.Vector3().subVectors(end, start);
  const len = dir.length();
  const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);

  const group = new THREE.Group();
  group.position.copy(start);

  const beamGeo = new THREE.BoxGeometry(radius, radius, len);
  const beamMesh = new THREE.Mesh(beamGeo, material);
  // Orient along +Z then rotate group toward target
  beamMesh.position.set(0, 0, len * 0.5);
  group.add(beamMesh);

  // Subtle directional signal pulse block that travels along the beam
  const pulseGeo = new THREE.BoxGeometry(radius * 1.45, radius * 1.45, Math.min(0.85, len * 0.16));
  const pulseMesh = new THREE.Mesh(pulseGeo, pulseMaterial);
  group.add(pulseMesh);

  group.lookAt(end);

  return {
    group,
    beamMesh,
    pulseMesh,
    length: len,
    midpoint: mid,
  };
}

export function buildAxinixScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#F8FAFC');
  scene.fog = new THREE.FogExp2('#F8FAFC', 0.012);

  // Shared Architectural Materials
  const materials = {
    matteWhite: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.06,
    }),
    lightConcrete: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.85,
      metalness: 0.05,
    }),
    brushedSteel: new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.38,
      metalness: 0.68,
    }),
    darkGraphite: new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.55,
    }),
    deepNavy: new THREE.MeshStandardMaterial({
      color: 0x0b1a36,
      roughness: 0.4,
      metalness: 0.45,
    }),
    royalBlue: new THREE.MeshStandardMaterial({
      color: 0x0e77c6,
      emissive: 0x0e77c6,
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.4,
    }),
    electricCyan: new THREE.MeshStandardMaterial({
      color: 0x1cc7f4,
      emissive: 0x1cc7f4,
      emissiveIntensity: 0.75,
      roughness: 0.25,
      metalness: 0.2,
    }),
    aquaTeal: new THREE.MeshStandardMaterial({
      color: 0x05b292,
      emissive: 0x05b292,
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.3,
    }),
    goldKeystone: new THREE.MeshStandardMaterial({
      color: 0xe5c378,
      emissive: 0xc69a43,
      emissiveIntensity: 0.35,
      roughness: 0.28,
      metalness: 0.75,
    }),
    outerShell: new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.55,
      metalness: 0.25,
      transparent: true,
      opacity: 0.92,
      depthWrite: true,
    }),
  };

  // 1. Architectural Datum Grid (y = -2.2)
  const gridPoints = [];
  const half = 30;
  const step = 2;
  for (let i = -half; i <= half; i += step) {
    gridPoints.push(-half, -2.2, i, half, -2.2, i);
    gridPoints.push(i, -2.2, -half, i, -2.2, half);
  }
  const gridGeo = new THREE.BufferGeometry();
  gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridPoints, 3));
  const gridMat = new THREE.LineBasicMaterial({
    color: 0xcbd5e1,
    transparent: true,
    opacity: 0.55,
  });
  const architecturalGrid = new THREE.LineSegments(gridGeo, gridMat);
  scene.add(architecturalGrid);

  // 2. Foundations (5 distinct domain silhouettes: Act 01 disconnected -> Act 02 aligned)
  const foundationsGroup = new THREE.Group();
  const foundationSpecs = [
    {
      // Slotted deck plinth
      disconnected: [-6.4, -0.7, 3.2],
      connected: [-2.1, -1.6, 1.5],
      size: [2.4, 0.42, 1.8],
      mat: materials.matteWhite,
    },
    {
      // Asymmetric stepped plinth
      disconnected: [-2.6, 0.9, -2.8],
      connected: [2.1, -1.6, 1.5],
      size: [2.0, 0.58, 1.8],
      mat: materials.lightConcrete,
    },
    {
      // Central anchor datum plinth
      disconnected: [0.2, -0.3, 0.6],
      connected: [0.0, -1.7, 0.0],
      size: [2.8, 0.36, 2.8],
      mat: materials.matteWhite,
    },
    {
      // Cantilevered rear-left tier
      disconnected: [3.4, 1.15, -2.2],
      connected: [-2.1, -1.6, -1.5],
      size: [2.1, 0.48, 1.9],
      mat: materials.lightConcrete,
    },
    {
      // Compute vault base tier
      disconnected: [6.8, -0.45, 2.6],
      connected: [2.1, -1.6, -1.5],
      size: [2.3, 0.52, 1.9],
      mat: materials.matteWhite,
    },
  ];

  const foundationItems = foundationSpecs.map((spec) => {
    const { mesh } = createArchBlock(...spec.size, spec.mat, 0x64748b, 0.4);
    mesh.position.set(...spec.disconnected);
    foundationsGroup.add(mesh);
    return { mesh, spec };
  });
  scene.add(foundationsGroup);

  // 3. Structural Connections (beams + joint collars + directional pulses)
  const connectionsGroup = new THREE.Group();
  const coreBeamSpecs = [
    [[-2.1, -1.45, 1.5], [0, -1.5, 0]],
    [[2.1, -1.45, 1.5], [0, -1.5, 0]],
    [[-2.1, -1.45, -1.5], [0, -1.5, 0]],
    [[2.1, -1.45, -1.5], [0, -1.5, 0]],
    [[-2.1, -1.45, 1.5], [2.1, -1.45, 1.5]],
    [[-2.1, -1.45, -1.5], [2.1, -1.45, -1.5]],
    [[-2.1, -1.45, 1.5], [-2.1, -1.45, -1.5]],
    [[2.1, -1.45, 1.5], [2.1, -1.45, -1.5]],
  ];
  const coreBeams = coreBeamSpecs.map(([a, b]) => {
    const beam = createBeamBetween(a, b, 0.1, materials.brushedSteel, materials.electricCyan);
    connectionsGroup.add(beam.group);
    return beam;
  });
  scene.add(connectionsGroup);

  // 4. Engineering Core & 5 Distinct Capability Archetypes (Act 03)
  const coreGroup = new THREE.Group();
  scene.add(coreGroup);

  // Outer housing plates (solid -> wireframe during Act 03 exploded inspection)
  const outerShellGroup = new THREE.Group();
  const shellSpecs = [
    { base: [0, 2.25, 0], explode: [0, 1.75, 0], size: [3.8, 0.18, 3.8] },
    { base: [-2.15, 0.7, 0], explode: [-1.75, 0.1, 0], size: [0.16, 2.6, 3.4] },
    { base: [2.15, 0.7, 0], explode: [1.75, 0.1, 0], size: [0.16, 2.6, 3.4] },
    { base: [0, 0.7, -1.95], explode: [0, 0.1, -1.6], size: [3.8, 2.5, 0.16] },
  ];
  const outerShellItems = shellSpecs.map((spec) => {
    const { mesh, edges } = createArchBlock(...spec.size, materials.outerShell, 0x1cc7f4, 0.35);
    mesh.position.set(...spec.base);
    outerShellGroup.add(mesh);
    return { mesh, edges, spec };
  });
  coreGroup.add(outerShellGroup);

  // 5 Functionally Distinct Capability Archetypes
  const capabilityGroups = [];

  // 4.1 Software Products (3x2 slotted matrix with 1 highlighted Workhub tile)
  const swGroup = new THREE.Group();
  const swBasePos = new THREE.Vector3(-0.95, 1.45, 0.55);
  const swExplodeOffset = new THREE.Vector3(-1.35, 1.05, 0.95);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const isWorkhubTile = row === 0 && col === 1;
      const mat = isWorkhubTile ? materials.royalBlue : materials.matteWhite;
      const { mesh } = createArchBlock(0.46, 0.24, 0.46, mat, 0x1cc7f4, isWorkhubTile ? 0.9 : 0.4);
      mesh.position.set((col - 1) * 0.54, 0, (row - 0.5) * 0.54);
      swGroup.add(mesh);
    }
  }
  swGroup.position.copy(swBasePos);
  coreGroup.add(swGroup);
  capabilityGroups.push({
    id: 'software-products',
    group: swGroup,
    basePos: swBasePos,
    explodeOffset: swExplodeOffset,
    calloutOffset: new THREE.Vector3(0, 0.55, 0),
  });

  // 4.2 Custom Business Systems (Asymmetric stepped structural spine)
  const customGroup = new THREE.Group();
  const customBasePos = new THREE.Vector3(0.1, 0.85, 0.0);
  const customExplodeOffset = new THREE.Vector3(0.0, 0.85, 1.25);
  const spineHeights = [0.65, 1.15, 0.85, 1.35];
  spineHeights.forEach((h, idx) => {
    const { mesh } = createArchBlock(
      0.34,
      h,
      0.75,
      idx % 2 === 0 ? materials.brushedSteel : materials.darkGraphite,
      0x94a3b8,
      0.55
    );
    mesh.position.set((idx - 1.5) * 0.4, h * 0.5 - 0.5, 0);
    customGroup.add(mesh);
  });
  customGroup.position.copy(customBasePos);
  coreGroup.add(customGroup);
  capabilityGroups.push({
    id: 'custom-systems',
    group: customGroup,
    basePos: customBasePos,
    explodeOffset: customExplodeOffset,
    calloutOffset: new THREE.Vector3(0, 0.95, 0),
  });

  // 4.3 Web & Mobile Engineering (Dual cantilevered landscape + portrait viewport planes)
  const webGroup = new THREE.Group();
  const webBasePos = new THREE.Vector3(1.15, 1.35, 0.75);
  const webExplodeOffset = new THREE.Vector3(1.55, 0.9, 1.15);
  const desktopFrame = createArchBlock(1.15, 0.72, 0.08, materials.matteWhite, 0x0e77c6, 0.75);
  desktopFrame.mesh.position.set(-0.22, 0.15, 0);
  const mobileFrame = createArchBlock(0.38, 0.74, 0.08, materials.darkGraphite, 0x1cc7f4, 0.8);
  mobileFrame.mesh.position.set(0.62, 0.05, 0.22);
  const bracket = createArchBlock(1.1, 0.08, 0.12, materials.brushedSteel, 0x64748b, 0.4);
  bracket.mesh.position.set(0.15, -0.34, 0.08);
  webGroup.add(desktopFrame.mesh, mobileFrame.mesh, bracket.mesh);
  webGroup.position.copy(webBasePos);
  coreGroup.add(webGroup);
  capabilityGroups.push({
    id: 'web-mobile',
    group: webGroup,
    basePos: webBasePos,
    explodeOffset: webExplodeOffset,
    calloutOffset: new THREE.Vector3(0.2, 0.75, 0),
  });

  // 4.4 Cloud Infrastructure (Heavy finned compute/rack tier at base)
  const cloudGroup = new THREE.Group();
  const cloudBasePos = new THREE.Vector3(0.0, -0.55, -0.35);
  const cloudExplodeOffset = new THREE.Vector3(0.0, -0.45, -1.35);
  const rackBase = createArchBlock(2.4, 0.26, 1.6, materials.deepNavy, 0x05b292, 0.7);
  cloudGroup.add(rackBase.mesh);
  for (let i = -3; i <= 3; i++) {
    const fin = createArchBlock(0.16, 0.56, 1.25, materials.darkGraphite, 0x1cc7f4, 0.45);
    fin.mesh.position.set(i * 0.3, 0.42, 0);
    cloudGroup.add(fin.mesh);
  }
  cloudGroup.position.copy(cloudBasePos);
  coreGroup.add(cloudGroup);
  capabilityGroups.push({
    id: 'cloud-infra',
    group: cloudGroup,
    basePos: cloudBasePos,
    explodeOffset: cloudExplodeOffset,
    calloutOffset: new THREE.Vector3(0, 0.9, 0),
  });

  // 4.5 System Integration (Articulated diagonal cross-braced truss)
  const integrationGroup = new THREE.Group();
  const integrationBasePos = new THREE.Vector3(-0.85, 0.35, -0.85);
  const integrationExplodeOffset = new THREE.Vector3(-1.45, 0.25, -1.25);
  const trussA = createBeamBetween([-0.9, -0.45, 0], [0.9, 0.45, 0], 0.08, materials.brushedSteel, materials.aquaTeal);
  const trussB = createBeamBetween([-0.9, 0.45, 0], [0.9, -0.45, 0], 0.08, materials.brushedSteel, materials.electricCyan);
  const collar = createArchBlock(0.32, 0.32, 0.32, materials.royalBlue, 0x1cc7f4, 0.85);
  integrationGroup.add(trussA.group, trussB.group, collar.mesh);
  integrationGroup.position.copy(integrationBasePos);
  coreGroup.add(integrationGroup);
  capabilityGroups.push({
    id: 'system-integration',
    group: integrationGroup,
    basePos: integrationBasePos,
    explodeOffset: integrationExplodeOffset,
    calloutOffset: new THREE.Vector3(0, 0.75, 0),
  });

  // 5. Expansion Structures (3 distinct named satellite clusters + radial bridges, Act 04)
  const expansionGroup = new THREE.Group();
  const expansionClusters = EXPANSION_CLUSTERS.map((cluster, idx) => {
    const cGroup = new THREE.Group();
    const [ax, ay, az] = cluster.anchor;
    cGroup.position.set(ax, ay, az);

    const podium = createArchBlock(3.0, 0.32, 2.5, materials.deepNavy, 0x1cc7f4, 0.6);
    cGroup.add(podium.mesh);

    if (idx === 0) {
      // Multi-Site Operations: Twin linked operational towers
      const towerA = createArchBlock(1.0, 1.5, 1.0, materials.darkGraphite, 0x0e77c6, 0.7);
      towerA.mesh.position.set(-0.65, 0.9, 0.25);
      const towerB = createArchBlock(0.9, 1.15, 1.0, materials.brushedSteel, 0x1cc7f4, 0.6);
      towerB.mesh.position.set(0.65, 0.72, -0.25);
      const lintel = createArchBlock(1.9, 0.14, 0.35, materials.royalBlue, 0x1cc7f4, 0.85);
      lintel.mesh.position.set(0, 1.25, 0);
      cGroup.add(towerA.mesh, towerB.mesh, lintel.mesh);
    } else if (idx === 1) {
      // Customer & Partner Touchpoints: Terraced deck + cantilevered dual interface frames
      const deck = createArchBlock(2.2, 0.24, 1.7, materials.brushedSteel, 0x1cc7f4, 0.55);
      deck.mesh.position.set(0, 0.28, 0);
      const wideScreen = createArchBlock(1.5, 0.95, 0.1, materials.matteWhite, 0x1cc7f4, 0.8);
      wideScreen.mesh.position.set(-0.3, 0.95, 0.15);
      const mobileScreen = createArchBlock(0.45, 0.85, 0.1, materials.darkGraphite, 0x05b292, 0.85);
      mobileScreen.mesh.position.set(0.75, 0.88, 0.35);
      cGroup.add(deck.mesh, wideScreen.mesh, mobileScreen.mesh);
    } else {
      // Reporting & Decision Systems: Elevated monolith + wide horizontal datum canopy
      const coreCol = createArchBlock(1.2, 1.75, 1.2, materials.darkGraphite, 0x1cc7f4, 0.75);
      coreCol.mesh.position.set(0, 1.02, 0);
      const canopy = createArchBlock(2.6, 0.18, 2.0, materials.royalBlue, 0xe5c378, 0.85);
      canopy.mesh.position.set(0, 1.98, 0);
      cGroup.add(coreCol.mesh, canopy.mesh);
    }

    expansionGroup.add(cGroup);

    // Radial bridge from central core perimeter to cluster anchor
    const bridge = createBeamBetween(
      [0, -0.9, 0],
      [ax, ay - 0.1, az],
      0.13,
      materials.brushedSteel,
      materials.electricCyan
    );
    expansionGroup.add(bridge.group);

    return { cluster, group: cGroup, bridge, baseY: ay };
  });
  scene.add(expansionGroup);

  // 6. Act 05 Axinix Identity Keystone Crown (layered architectural portal framing the core)
  const keystoneGroup = new THREE.Group();
  const topArch = createArchBlock(4.8, 0.18, 0.32, materials.goldKeystone, 0xe5c378, 0.95);
  topArch.mesh.position.set(0, 3.25, 0);
  const innerLintel = createArchBlock(4.1, 0.1, 0.16, materials.electricCyan, 0x1cc7f4, 0.9);
  innerLintel.mesh.position.set(0, 2.95, 0);
  const leftPillar = createArchBlock(0.18, 3.35, 0.32, materials.goldKeystone, 0xe5c378, 0.85);
  leftPillar.mesh.position.set(-2.31, 1.58, 0);
  const rightPillar = createArchBlock(0.18, 3.35, 0.32, materials.goldKeystone, 0xe5c378, 0.85);
  rightPillar.mesh.position.set(2.31, 1.58, 0);
  const crownCap = createArchBlock(1.4, 0.22, 0.42, materials.goldKeystone, 0xe5c378, 0.95);
  crownCap.mesh.position.set(0, 3.45, 0);
  keystoneGroup.add(topArch.mesh, innerLintel.mesh, leftPillar.mesh, rightPillar.mesh, crownCap.mesh);
  scene.add(keystoneGroup);

  // 7. Lighting System
  const ambientLight = new THREE.AmbientLight(0xffffff, 1.15);
  const keyLight = new THREE.DirectionalLight(0xffffff, 0.9);
  keyLight.position.set(12, 18, 14);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);

  const coreAccentLight = new THREE.PointLight(0x1cc7f4, 0.0, 22);
  coreAccentLight.position.set(0, 1.4, 0);

  const rimLight = new THREE.DirectionalLight(0xe5c378, 0.0);
  rimLight.position.set(-10, 8, -14);

  scene.add(ambientLight, keyLight, coreAccentLight, rimLight);

  return {
    scene,
    materials,
    architecturalGrid,
    gridMat,
    foundationItems,
    coreBeams,
    coreGroup,
    outerShellItems,
    capabilityGroups,
    expansionClusters,
    keystoneGroup,
    lights: { ambientLight, keyLight, coreAccentLight, rimLight },
  };
}

export function applyTimelineToScene(rig, state, { isMobile = false } = {}) {
  const { environment, geometry } = state;

  // Environment & lighting (explicit SRGBColorSpace prevents double-gamma washout)
  rig.scene.background.setRGB(
    environment.bgRgb[0] / 255,
    environment.bgRgb[1] / 255,
    environment.bgRgb[2] / 255,
    THREE.SRGBColorSpace
  );
  rig.scene.fog.color.copy(rig.scene.background);
  rig.scene.fog.density = isMobile ? 0.006 : 0.011;
  rig.gridMat.color.setRGB(
    environment.gridRgb[0] / 255,
    environment.gridRgb[1] / 255,
    environment.gridRgb[2] / 255,
    THREE.SRGBColorSpace
  );
  rig.lights.ambientLight.intensity = environment.ambientIntensity;
  rig.lights.keyLight.intensity = environment.keyIntensity;
  rig.lights.coreAccentLight.intensity = environment.accentIntensity * 3.2;
  rig.lights.rimLight.intensity = environment.rimIntensity * 1.4;

  // Act 01 -> Act 02: Foundations converge
  const conv = geometry.foundationConverge;
  rig.foundationItems.forEach(({ mesh, spec }, idx) => {
    const [dx, dy, dz] = spec.disconnected;
    const [cx, cy, cz] = spec.connected;
    // Slight deterministic vertical float only when disconnected (vanishes as conv -> 1)
    const floatBias = (1 - conv) * Math.sin(state.progress * 14 + idx * 1.3) * 0.12;
    mesh.position.set(
      dx + (cx - dx) * conv,
      dy + (cy - dy) * conv + floatBias,
      dz + (cz - dz) * conv
    );
  });

  // Act 02: Structural beams + directional signal pulses
  const bg = geometry.beamGrowth;
  rig.coreBeams.forEach((beam, idx) => {
    beam.group.visible = bg > 0.005;
    beam.beamMesh.scale.set(1, 1, Math.max(0.001, bg));
    beam.beamMesh.position.z = beam.length * 0.5 * bg;
    const pulseT = (state.progress * 3.5 + idx * 0.17) % 1;
    beam.pulseMesh.visible = bg > 0.4;
    beam.pulseMesh.position.z = pulseT * beam.length * bg;
  });

  // Act 02 -> Act 03: Core assembly & outer shell solid -> wireframe
  const ca = geometry.coreAssemble;
  rig.coreGroup.visible = ca > 0.01;
  rig.coreGroup.scale.setScalar(Math.max(0.001, ca));
  rig.coreGroup.position.y = (1 - ca) * -1.4;

  const exp = geometry.explodeAmount;
  const shellOpacity = 0.92 - geometry.shellWireframeMix * 0.82;
  rig.materials.outerShell.opacity = shellOpacity;
  rig.materials.outerShell.depthWrite = shellOpacity > 0.85;

  rig.outerShellItems.forEach(({ mesh, edges, spec }) => {
    mesh.position.set(
      spec.base[0] + spec.explode[0] * exp,
      spec.base[1] + spec.explode[1] * exp,
      spec.base[2] + spec.explode[2] * exp
    );
    edges.material.opacity = 0.35 + geometry.shellWireframeMix * 0.55;
  });

  // 5 Capability Archetypes separate radially/vertically & highlight sequentially
  rig.capabilityGroups.forEach((cap, idx) => {
    const focus = geometry.capabilityFocus[idx] || 0;
    cap.group.position.set(
      cap.basePos.x + cap.explodeOffset.x * exp,
      cap.basePos.y + cap.explodeOffset.y * exp,
      cap.basePos.z + cap.explodeOffset.z * exp
    );
    const scaleBoost = 1 + focus * 0.08;
    cap.group.scale.setScalar(scaleBoost);
  });

  // Act 04: Expansion clusters materialize + radial bridges extend
  const expRise = geometry.expansionRise;
  const brGrowth = geometry.bridgeGrowth;
  rig.expansionClusters.forEach(({ group, bridge, baseY }, idx) => {
    group.visible = expRise > 0.01;
    group.scale.setScalar(Math.max(0.001, expRise));
    group.position.y = baseY - (1 - expRise) * 2.5;

    bridge.group.visible = brGrowth > 0.01;
    bridge.beamMesh.scale.set(1, 1, Math.max(0.001, brGrowth));
    bridge.beamMesh.position.z = bridge.length * 0.5 * brGrowth;
    const pulseT = (state.progress * 4.2 + idx * 0.33) % 1;
    bridge.pulseMesh.visible = brGrowth > 0.35;
    bridge.pulseMesh.position.z = pulseT * bridge.length * brGrowth;
  });

  // Act 05: Keystone architectural portal settles into place
  const kr = geometry.keystoneReveal;
  rig.keystoneGroup.visible = kr > 0.01;
  rig.keystoneGroup.scale.set(1, Math.max(0.001, kr), 1);
  rig.keystoneGroup.position.y = (1 - kr) * 1.2;
}

export function disposeScene(scene) {
  scene.traverse((obj) => {
    if (obj.geometry) {
      obj.geometry.dispose();
    }
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });
}
