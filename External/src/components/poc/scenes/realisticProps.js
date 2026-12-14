import * as THREE from 'three';

const textureLoader = new THREE.TextureLoader();

/**
 * Generates a crisp 2D UI screenshot texture for 3D monitors, laptops, phones, and POS terminals.
 */
export function createScreenTexture({
  header = 'AXINIX WORKHUB',
  badge = 'LIVE',
  accent = '#1CC7F4',
  headline = 'Daily Operations',
  rows = [],
  bg = '#07111F',
}) {
  if (typeof document === 'undefined') {
    return new THREE.Texture();
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');

  // Background
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle top accent bar
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, canvas.width, 8);

  // Header bar
  ctx.fillStyle = '#0C1827';
  ctx.fillRect(32, 32, canvas.width - 64, 72);
  ctx.strokeStyle = '#263444';
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, canvas.width - 64, 72);

  // Header text
  ctx.fillStyle = '#91A0B2';
  ctx.font = '600 20px Inter, system-ui, sans-serif';
  ctx.fillText(header, 58, 75);

  // Status badge pill
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(canvas.width - 190, 50, 130, 36, 18);
  ctx.fill();
  ctx.fillStyle = '#061126';
  ctx.font = '700 18px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(badge, canvas.width - 125, 74);
  ctx.textAlign = 'left';

  // Headline
  ctx.fillStyle = '#EEF4F8';
  ctx.font = '700 34px Inter, system-ui, sans-serif';
  ctx.fillText(headline, 40, 162);

  // Rows / Cards
  const startY = 200;
  const rowH = 92;
  rows.slice(0, 4).forEach((row, idx) => {
    const y = startY + idx * (rowH + 16);
    ctx.fillStyle = '#0C1827';
    ctx.beginPath();
    ctx.roundRect(40, y, canvas.width - 80, rowH, 12);
    ctx.fill();
    ctx.strokeStyle = '#263444';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Accent dot
    ctx.fillStyle = row.color || accent;
    ctx.beginPath();
    ctx.arc(74, y + rowH / 2, 8, 0, Math.PI * 2);
    ctx.fill();

    // Label
    ctx.fillStyle = '#EEF4F8';
    ctx.font = '600 24px Inter, system-ui, sans-serif';
    ctx.fillText(row.label || '', 102, y + 40);

    // Sublabel
    ctx.fillStyle = '#91A0B2';
    ctx.font = '400 18px Inter, system-ui, sans-serif';
    ctx.fillText(row.sub || '', 102, y + 70);

    // Right value
    ctx.fillStyle = row.color || accent;
    ctx.font = '700 24px Inter, system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(row.value || '', canvas.width - 68, y + 54);
    ctx.textAlign = 'left';
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Curved 3D workplace backdrop panel displaying a realistic industry photograph.
 */
export function createCurvedBackdrop(imagePath, accentHex = 0x1cc7f4, radius = 9.5, height = 5.4) {
  const group = new THREE.Group();
  const arcAngle = Math.PI * 0.56;
  const geo = new THREE.CylinderGeometry(
    radius,
    radius,
    height,
    40,
    1,
    true,
    Math.PI - arcAngle / 2,
    arcAngle
  );
  // Flip normals inward so inside of curve faces the camera
  geo.scale(-1, 1, 1);

  const tex = textureLoader.load(imagePath);
  tex.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.65,
    metalness: 0.05,
    emissive: new THREE.Color(0x0a1628),
    emissiveMap: tex,
    emissiveIntensity: 0.55,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = height * 0.5 + 0.1;
  group.add(mesh);

  // Subtle top & bottom architectural rim
  const rimMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.45,
    roughness: 0.3,
    metalness: 0.7,
    transparent: true,
    opacity: 0.7,
  });
  const topRim = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.025, 8, 48, arcAngle),
    rimMat
  );
  topRim.rotation.x = Math.PI / 2;
  topRim.rotation.z = -Math.PI / 2 - arcAngle / 2;
  topRim.position.y = height + 0.1;
  group.add(topRim);

  return { group, mesh, mat };
}

/**
 * Realistic 3D Studio Monitor with aluminum stand and live UI screen.
 */
export function create3DMonitor(screenTex, scale = 1) {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.25,
    metalness: 0.85,
  });
  const bezelMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.3,
    metalness: 0.6,
  });
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex });

  // Weighted base
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.05, 0.72), metalMat);
  base.position.y = 0.025;
  base.castShadow = true;
  base.receiveShadow = true;

  // Neck
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.85, 0.08), metalMat);
  neck.position.set(0, 0.46, -0.18);
  neck.rotation.x = -0.08;
  neck.castShadow = true;

  // Display housing
  const panel = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.62, 0.09), bezelMat);
  panel.position.set(0, 1.32, 0);
  panel.castShadow = true;

  // Screen surface
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.48), screenMat);
  screen.position.set(0, 1.32, 0.048);

  group.add(base, neck, panel, screen);
  group.scale.setScalar(scale);
  return group;
}

/**
 * Realistic 3D Laptop with unibody base, keyboard deck, and angled screen.
 */
export function create3DLaptop(screenTex, scale = 1) {
  const group = new THREE.Group();
  const aluMat = new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    roughness: 0.28,
    metalness: 0.82,
  });
  const keyMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.55,
    metalness: 0.2,
  });
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex });

  // Bottom deck
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.05, 1.05), aluMat);
  base.position.y = 0.025;
  base.castShadow = true;
  base.receiveShadow = true;

  // Keyboard recess
  const keys = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.015, 0.52), keyMat);
  keys.position.set(0, 0.052, -0.14);

  // Trackpad
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.01, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.6 })
  );
  pad.position.set(0, 0.052, 0.3);

  // Hinged lid
  const lidGroup = new THREE.Group();
  lidGroup.position.set(0, 0.05, -0.51);
  lidGroup.rotation.x = -0.34; // ~110 deg open

  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.0, 0.04), aluMat);
  lid.position.set(0, 0.5, 0);
  lid.castShadow = true;

  const bezel = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.96, 0.01), keyMat);
  bezel.position.set(0, 0.5, 0.021);

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.88), screenMat);
  screen.position.set(0, 0.5, 0.028);

  lidGroup.add(lid, bezel, screen);
  group.add(base, keys, pad, lidGroup);
  group.scale.setScalar(scale);
  return group;
}

/**
 * Realistic 3D Smartphone on a sleek dock.
 */
export function create3DPhone(screenTex, scale = 1) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.25,
    metalness: 0.8,
  });
  const dockMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.4,
    metalness: 0.65,
  });
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex });

  const dock = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.08, 24), dockMat);
  dock.position.y = 0.04;
  dock.castShadow = true;

  const phoneGroup = new THREE.Group();
  phoneGroup.position.set(0, 0.55, 0);
  phoneGroup.rotation.x = -0.22;

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.06, 0.05), bodyMat);
  chassis.castShadow = true;

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.98), screenMat);
  screen.position.z = 0.027;

  phoneGroup.add(chassis, screen);
  group.add(dock, phoneGroup);
  group.scale.setScalar(scale);
  return group;
}

/**
 * Realistic 3D Countertop POS Touch Terminal + Card Tap Reader.
 */
export function create3DPosTerminal(screenTex, accentHex = 0x10b981, scale = 1) {
  const group = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.32,
    metalness: 0.65,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.3,
    metalness: 0.8,
  });
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTex });

  // Heavy base
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.72), darkMat);
  base.position.y = 0.04;
  base.castShadow = true;
  base.receiveShadow = true;

  // Angled neck
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 0.14), metalMat);
  neck.position.set(0, 0.36, -0.14);
  neck.rotation.x = 0.25;
  neck.castShadow = true;

  // Tilted Touch Screen
  const head = new THREE.Group();
  head.position.set(0, 0.82, 0.02);
  head.rotation.x = -0.45;

  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.12, 0.09), darkMat);
  frame.castShadow = true;

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 1.0), screenMat);
  screen.position.z = 0.048;

  // Side NFC/Card Tap Strip
  const tapReader = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.42, 0.07),
    new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.5,
    })
  );
  tapReader.position.set(0.92, -0.1, 0);

  head.add(frame, screen, tapReader);
  group.add(base, neck, head);
  group.scale.setScalar(scale);
  return group;
}

/**
 * Realistic 3D Thermal Receipt Printer with paper bill emerging.
 */
export function create3DReceiptPrinter(scale = 1) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.4,
    metalness: 0.45,
  });
  const paperMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.85,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.48, 0.72), bodyMat);
  body.position.y = 0.24;
  body.castShadow = true;
  body.receiveShadow = true;

  const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.44), paperMat);
  paper.position.set(0, 0.62, 0.12);
  paper.rotation.x = 0.28;

  group.add(body, paper);
  group.scale.setScalar(scale);
  return group;
}

/**
 * Realistic 3D Ceramic Cup & Saucer using smooth LatheGeometry.
 */
export function create3DCeramicCup(scale = 1) {
  const group = new THREE.Group();
  const ceramicMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.22,
    metalness: 0.05,
  });
  const coffeeMat = new THREE.MeshStandardMaterial({
    color: 0x78350f,
    roughness: 0.18,
    metalness: 0.05,
  });

  // Saucer
  const saucerPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.32, 0.01),
    new THREE.Vector2(0.52, 0.08),
    new THREE.Vector2(0.5, 0.1),
    new THREE.Vector2(0.28, 0.03),
    new THREE.Vector2(0, 0.03),
  ];
  const saucer = new THREE.Mesh(new THREE.LatheGeometry(saucerPts, 28), ceramicMat);
  saucer.castShadow = true;
  saucer.receiveShadow = true;

  // Cup body
  const cupPts = [
    new THREE.Vector2(0.18, 0.03),
    new THREE.Vector2(0.25, 0.15),
    new THREE.Vector2(0.32, 0.46),
    new THREE.Vector2(0.29, 0.46),
    new THREE.Vector2(0.22, 0.15),
    new THREE.Vector2(0, 0.06),
  ];
  const cup = new THREE.Mesh(new THREE.LatheGeometry(cupPts, 28), ceramicMat);
  cup.castShadow = true;

  // Tea/Coffee surface
  const liquid = new THREE.Mesh(new THREE.CircleGeometry(0.28, 24), coffeeMat);
  liquid.rotation.x = -Math.PI / 2;
  liquid.position.y = 0.42;

  // Handle
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.028, 10, 20, Math.PI), ceramicMat);
  handle.rotation.z = -Math.PI / 2;
  handle.position.set(0.3, 0.28, 0);

  group.add(saucer, cup, liquid, handle);
  group.scale.setScalar(scale);
  return group;
}

/**
 * Realistic 3D Garment / Fabric Display Shelf with colorful folded silk/cotton bolts.
 */
export function create3DFabricRack(scale = 1) {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x7c4a2d,
    roughness: 0.65,
    metalness: 0.08,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.75,
  });

  // Two vertical steel uprights
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.75, 0.08), steelMat);
  postL.position.set(-0.9, 0.875, -0.35);
  const postR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.75, 0.08), steelMat);
  postR.position.set(0.9, 0.875, -0.35);

  // Two wood shelves
  const shelf1 = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 0.82), woodMat);
  shelf1.position.set(0, 0.45, 0);
  shelf1.castShadow = true;
  shelf1.receiveShadow = true;

  const shelf2 = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.06, 0.82), woodMat);
  shelf2.position.set(0, 1.12, 0);
  shelf2.castShadow = true;
  shelf2.receiveShadow = true;

  group.add(postL, postR, shelf1, shelf2);

  // Folded fabric stacks
  const fabricColors = [0x0f766e, 0x9f1239, 0xd97706, 0x1d4ed8, 0xe2e8f0, 0x047857];
  [0.54, 1.21].forEach((shelfY, sIdx) => {
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: fabricColors[(sIdx * 3 + i) % fabricColors.length],
        roughness: 0.88,
        metalness: 0.02,
      });
      const bolt = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.16, 0.62), mat);
      bolt.position.set(-0.56 + i * 0.56, shelfY, 0.02);
      bolt.castShadow = true;
      group.add(bolt);

      const topBolt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.58), mat);
      topBolt.position.set(-0.56 + i * 0.56, shelfY + 0.15, 0.02);
      topBolt.castShadow = true;
      group.add(topBolt);
    }
  });

  group.scale.setScalar(scale);
  return group;
}

/**
 * Smooth curved fiber-optic data arc replacing blocky rods.
 */
export function createSmoothDataArc(startArr, endArr, colorHex = 0x1cc7f4, lift = 0.85) {
  const start = new THREE.Vector3(...startArr);
  const end = new THREE.Vector3(...endArr);
  const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
  mid.y += lift;

  const curve = new THREE.CatmullRomCurve3([start, mid, end]);
  const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.022, 8, false);
  const tubeMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.45,
  });
  const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);

  const pulseMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.065, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );

  const group = new THREE.Group();
  group.add(tubeMesh, pulseMesh);

  return { group, curve, tubeMat, pulseMesh };
}

/**
 * Clean 3D stylized person figure (head, shoulders/torso, base) representing
 * the business owner / manager initially juggling 5 separate laptops.
 */
export function create3DPerson(accentHex = 0x1cc7f4, scale = 1) {
  const group = new THREE.Group();
  const suitMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.38,
    metalness: 0.25,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.35,
    roughness: 0.3,
    metalness: 0.5,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.35,
    metalness: 0.1,
  });

  // Standing podium ring
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.72, 0.08, 32), accentMat);
  ring.position.y = 0.04;
  ring.receiveShadow = true;

  // Lower torso / legs silhouette
  const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.85, 24), suitMat);
  lower.position.y = 0.5;
  lower.castShadow = true;

  // Shoulders / upper torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.38, 8, 16), suitMat);
  torso.position.y = 1.15;
  torso.scale.set(1.25, 1, 0.78);
  torso.castShadow = true;

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 24), headMat);
  head.position.y = 1.78;
  head.castShadow = true;

  group.add(ring, lower, torso, head);
  group.scale.setScalar(scale);
  return group;
}

/**
 * Generates a high-res 1280x720 Workhub Unified Screen texture featuring
 * the Workhub Logo + 5 clear cards communicating what Workhub does.
 */
export function createWorkhubFiveCardsTexture() {
  if (typeof document === 'undefined') {
    return new THREE.Texture();
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');

  // Deep navy studio background
  ctx.fillStyle = '#07111F';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Top cyan-to-blue accent line
  const grad = ctx.createLinearGradient(0, 0, canvas.width, 0);
  grad.addColorStop(0, '#1677FF');
  grad.addColorStop(1, '#26D9E7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, 10);

  // Header with Workhub 3-bar Logo + Title
  ctx.fillStyle = '#0C1827';
  ctx.fillRect(36, 32, canvas.width - 72, 92);
  ctx.strokeStyle = '#263444';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 32, canvas.width - 72, 92);

  // 3-bar Workhub Logo Mark
  const bars = [
    { x: 64, y: 84, h: 20, color: '#1677FF' },
    { x: 80, y: 72, h: 32, color: '#1CC7F4' },
    { x: 96, y: 58, h: 46, color: '#26D9E7' },
  ];
  bars.forEach((b) => {
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, 11, b.h, 3);
    ctx.fill();
  });

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 30px Inter, system-ui, sans-serif';
  ctx.fillText('WORKHUB', 124, 82);

  ctx.fillStyle = '#91A0B2';
  ctx.font = '500 18px Inter, system-ui, sans-serif';
  ctx.fillText('Five Separate Business Apps — Unified in One System', 124, 108);

  // Status Pill
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.roundRect(canvas.width - 250, 56, 190, 42, 21);
  ctx.fill();
  ctx.fillStyle = '#061126';
  ctx.font = '700 18px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('5 APPS IN 1', canvas.width - 155, 83);
  ctx.textAlign = 'left';

  // 5 Clear Workhub App Cards (3 on top row, 2 wide on bottom row)
  const cards = [
    {
      num: 'APP 01',
      title: 'Attendance & HR App',
      line1: 'Daily check-in & shift rosters',
      line2: 'Leaves, WFH & team presence',
      accent: '#1CC7F4',
    },
    {
      num: 'APP 02',
      title: 'Tasks & Projects App',
      line1: 'Clear team work queues',
      line2: '1-click manager sign-offs',
      accent: '#10B981',
    },
    {
      num: 'APP 03',
      title: 'Payroll & Expense App',
      line1: 'Attendance-linked salary runs',
      line2: 'Payslips & travel claims',
      accent: '#38BDF8',
    },
    {
      num: 'APP 04',
      title: 'CRM & Billing App',
      line1: 'Client leads, quotes & orders',
      line2: 'GST invoices & payment ledger',
      accent: '#F59E0B',
    },
    {
      num: 'APP 05',
      title: 'Assets & Support App',
      line1: 'Laptop & equipment tracking',
      line2: 'Internal helpdesk tickets',
      accent: '#A78BFA',
    },
  ];

  // Top row: 3 cards
  const gap = 24;
  const padX = 36;
  const topW = (canvas.width - padX * 2 - gap * 2) / 3;
  const cardH = 245;

  cards.slice(0, 3).forEach((c, idx) => {
    const x = padX + idx * (topW + gap);
    const y = 152;
    drawWorkhubCard(ctx, x, y, topW, cardH, c);
  });

  // Bottom row: 2 wider cards
  const botW = (canvas.width - padX * 2 - gap) / 2;
  cards.slice(3, 5).forEach((c, idx) => {
    const x = padX + idx * (botW + gap);
    const y = 152 + cardH + gap;
    drawWorkhubCard(ctx, x, y, botW, cardH, c);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function drawWorkhubCard(ctx, x, y, w, h, card) {
  ctx.fillStyle = '#0C1827';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();

  ctx.strokeStyle = '#263444';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top accent bar
  ctx.fillStyle = card.accent;
  ctx.fillRect(x + 16, y + 16, 48, 5);

  // Number
  ctx.fillStyle = card.accent;
  ctx.font = '700 20px ui-monospace, monospace';
  ctx.fillText(card.num, x + 20, y + 54);

  // Title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 26px Inter, system-ui, sans-serif';
  ctx.fillText(card.title, x + 20, y + 102);

  // Bullet 1
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 19px Inter, system-ui, sans-serif';
  ctx.fillText(`• ${card.line1}`, x + 20, y + 156);

  // Bullet 2
  ctx.fillStyle = '#94A3B8';
  ctx.font = '400 18px Inter, system-ui, sans-serif';
  ctx.fillText(`• ${card.line2}`, x + 20, y + 194);
}

/**
 * 3D Workhub Logo Plaque that slides up when the 5 laptops unify into Workhub.
 */
export function createWorkhubLogoPlaque(scale = 1) {
  const group = new THREE.Group();
  if (typeof document === 'undefined') return group;

  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#07111F';
  ctx.beginPath();
  ctx.roundRect(4, 4, 632, 152, 24);
  ctx.fill();
  ctx.strokeStyle = '#1CC7F4';
  ctx.lineWidth = 4;
  ctx.stroke();

  // 3-bar Workhub Emblem
  ctx.fillStyle = '#1677FF';
  ctx.fillRect(54, 78, 18, 42);
  ctx.fillStyle = '#1CC7F4';
  ctx.fillRect(80, 56, 18, 64);
  ctx.fillStyle = '#26D9E7';
  ctx.fillRect(106, 36, 18, 84);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 54px Inter, system-ui, sans-serif';
  ctx.fillText('WORKHUB', 150, 92);

  ctx.fillStyle = '#1CC7F4';
  ctx.font = '600 20px Inter, system-ui, sans-serif';
  ctx.fillText('FIVE BUSINESS APPS IN ONE SYSTEM', 152, 126);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 0.8),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true })
  );
  group.add(plaque);
  group.scale.setScalar(scale);
  return group;
}
