import * as THREE from 'three';
import {
  create3DFabricRack,
  create3DLaptop,
  create3DPosTerminal,
  create3DReceiptPrinter,
  createScreenTexture,
  createSmoothDataArc,
} from './realisticProps';

/**
 * Story 02: Textiles & Garments · Retail ERP & E-Commerce
 * Realistic 3D showroom props + live POS & Online Storefront UI screens.
 */
export function buildRetailErpGroup() {
  const root = new THREE.Group();
  root.visible = false;

  // Clean studio counter surface (no background image)
  const counterMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.25,
  });
  const counterSlab = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.16, 3.8), counterMat);
  counterSlab.position.set(0, 0.08, 0.2);
  counterSlab.receiveShadow = true;
  root.add(counterSlab);

  // Center: Countertop POS Touch Terminal
  const posTex = createScreenTexture({
    header: 'TEXTILE & GARMENT POS',
    badge: 'GST SYNCED',
    accent: '#10B981',
    headline: 'Branch Counter Billing',
    rows: [
      { label: 'Kanchipuram Silk Saree', sub: 'SKU-4082 · Rack A2 · 1 Pc', value: '₹4,850', color: '#10B981' },
      { label: 'Cotton Kurta Set (M)', sub: 'SKU-1194 · Stock: 18 left', value: '₹1,490', color: '#1CC7F4' },
      { label: 'GST (5%) & Total', sub: 'UPI + Cash Split · Auto Stock Deduct', value: '₹6,657', color: '#38BDF8' },
    ],
  });
  const posTerminal = create3DPosTerminal(posTex, 0x10b981, 1.35);
  posTerminal.position.set(0, 0.16, 0.4);
  root.add(posTerminal);

  // Left: Garment & Fabric Shelf
  const fabricRack = create3DFabricRack(1.25);
  fabricRack.position.set(-3.1, 0.16, -0.3);
  fabricRack.rotation.y = 0.35;
  root.add(fabricRack);

  // Right: Receipt Printer + Online Storefront Laptop
  const printer = create3DReceiptPrinter(1.25);
  printer.position.set(1.85, 0.16, 0.85);
  printer.rotation.y = -0.25;
  root.add(printer);

  const webTex = createScreenTexture({
    header: 'ONLINE STOREFRONT',
    badge: 'LIVE SYNC',
    accent: '#1CC7F4',
    headline: 'Web Orders & Warehouse',
    rows: [
      { label: 'Online Order #WEB-892', sub: 'Reserved from Main Godown', value: 'Packed', color: '#10B981' },
      { label: 'Branch Stock Balance', sub: 'Updated across 3 outlets', value: 'Synced', color: '#1CC7F4' },
      { label: 'Courier Dispatch', sub: 'COD & Prepaid Tracking', value: 'Ready', color: '#38BDF8' },
    ],
  });
  const webLaptop = create3DLaptop(webTex, 1.25);
  webLaptop.position.set(3.2, 0.16, -0.25);
  webLaptop.rotation.y = -0.42;
  root.add(webLaptop);

  // Smooth data arcs connecting Rack -> POS -> Web Storefront
  const arcs = [
    createSmoothDataArc([-2.6, 1.2, -0.1], [-0.4, 1.1, 0.4], 0x10b981, 0.9),
    createSmoothDataArc([0.4, 1.1, 0.4], [2.8, 0.9, -0.1], 0x1cc7f4, 0.85),
  ];
  arcs.forEach((a) => root.add(a.group));

  return {
    root,
    posTerminal,
    fabricRack,
    printer,
    webLaptop,
    arcs,
  };
}

export function applyRetailErpToGroup(groupRig, storyState) {
  if (!groupRig || !storyState) return;
  const p = storyState.localProgress;
  const time = p * Math.PI * 2;

  groupRig.posTerminal.position.y = 0.16 + Math.sin(time * 0.5) * 0.03;
  groupRig.webLaptop.position.y = 0.16 + Math.cos(time * 0.5) * 0.03;

  groupRig.arcs.forEach((arc, idx) => {
    const t = (p * 2.2 + idx * 0.35) % 1;
    const pos = arc.curve.getPointAt(t);
    arc.pulseMesh.position.copy(pos);
    arc.tubeMat.opacity = 0.35 + 0.25 * Math.sin(time + idx);
  });
}
