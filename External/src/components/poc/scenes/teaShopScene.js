import * as THREE from 'three';
import {
  create3DCeramicCup,
  create3DPhone,
  create3DPosTerminal,
  create3DReceiptPrinter,
  createScreenTexture,
  createSmoothDataArc,
} from './realisticProps';

/**
 * Story 03: Cafes & Restaurants · Counter POS
 * Realistic 3D cafe counter props + 15s POS screen + KOT printer + Owner summary phone.
 */
export function buildTeaShopGroup() {
  const root = new THREE.Group();
  root.visible = false;

  // Clean studio counter surface (no background image)
  const counterMat = new THREE.MeshStandardMaterial({
    color: 0x292524,
    roughness: 0.5,
    metalness: 0.15,
  });
  const counterSlab = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.16, 3.6), counterMat);
  counterSlab.position.set(0, 0.08, 0.2);
  counterSlab.receiveShadow = true;
  root.add(counterSlab);

  // Center: Cafe POS Terminal
  const posTex = createScreenTexture({
    header: 'CAFE & RESTAURANT POS',
    badge: '15s BILL',
    accent: '#F59E0B',
    headline: 'Counter Order #108',
    rows: [
      { label: '2× Masala Chai', sub: 'Note: Less Sugar, Extra Ginger', value: '₹80', color: '#F59E0B' },
      { label: '1× Filter Coffee + Bun Maska', sub: 'Table 04 / Takeaway', value: '₹110', color: '#10B981' },
      { label: 'UPI Payment Confirmed', sub: 'GST Included · KOT Sent to Kitchen', value: '₹190', color: '#1CC7F4' },
    ],
  });
  const posTerminal = create3DPosTerminal(posTex, 0xf59e0b, 1.35);
  posTerminal.position.set(0, 0.16, 0.35);
  root.add(posTerminal);

  // Left: Ceramic Cup & Saucer
  const cup = create3DCeramicCup(1.55);
  cup.position.set(-2.35, 0.16, 0.55);
  root.add(cup);

  // Right: KOT Receipt Printer + Owner Summary Phone
  const printer = create3DReceiptPrinter(1.25);
  printer.position.set(1.75, 0.16, 0.75);
  printer.rotation.y = -0.22;
  root.add(printer);

  const phoneTex = createScreenTexture({
    header: 'OWNER PULSE',
    badge: 'CLOSING',
    accent: '#10B981',
    headline: 'Today’s Counter Summary',
    rows: [
      { label: 'Total Orders Served', sub: 'Avg bill time: 14 seconds', value: '312', color: '#F59E0B' },
      { label: 'UPI & Card Split', sub: '74% Digital · 26% Cash', value: 'Matched', color: '#10B981' },
      { label: 'Low Stock Alert', sub: 'Milk & Cardamom reorder ready', value: '2 Items', color: '#1CC7F4' },
    ],
  });
  const ownerPhone = create3DPhone(phoneTex, 1.45);
  ownerPhone.position.set(3.05, 0.16, -0.1);
  ownerPhone.rotation.y = -0.4;
  root.add(ownerPhone);

  // Smooth data arcs linking POS -> KOT Printer -> Owner Phone
  const arcs = [
    createSmoothDataArc([0.2, 1.0, 0.35], [1.75, 0.75, 0.75], 0xf59e0b, 0.65),
    createSmoothDataArc([0.3, 1.0, 0.35], [3.0, 0.9, -0.1], 0x10b981, 0.95),
  ];
  arcs.forEach((a) => root.add(a.group));

  return {
    root,
    posTerminal,
    cup,
    printer,
    ownerPhone,
    arcs,
  };
}

export function applyTeaShopToGroup(groupRig, storyState) {
  if (!groupRig || !storyState) return;
  const p = storyState.localProgress;
  const time = p * Math.PI * 2;

  groupRig.cup.rotation.y = time * 0.25;
  groupRig.ownerPhone.position.y = 0.16 + Math.sin(time * 0.6) * 0.03;

  groupRig.arcs.forEach((arc, idx) => {
    const t = (p * 2.4 + idx * 0.4) % 1;
    const pos = arc.curve.getPointAt(t);
    arc.pulseMesh.position.copy(pos);
    arc.tubeMat.opacity = 0.35 + 0.25 * Math.sin(time + idx);
  });
}
