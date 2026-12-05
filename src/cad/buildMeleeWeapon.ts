import * as THREE from 'three';
import type { FingerPoints, HandGrip, KolmoParams } from '../types/melee';
import { buildBladeGeometry, buildSpearheadGeometry } from './kolmoMelee';
import {
  buildRingSweepGeometry,
  buildTriangularPyramidGeometry,
  countObjectTriangles,
  createGripMaterial,
  createMetalMaterial,
  namedMesh,
} from './geometryUtils';

export { countObjectTriangles } from './geometryUtils';

interface WeaponMaterials {
  steel: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  grip: THREE.MeshStandardMaterial;
  wrap: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
}

function createMaterials(p: KolmoParams): WeaponMaterials {
  return {
    steel: createMetalMaterial(p.kind === 'crowbar' ? '#a54f3f' : '#b8c2cc'),
    darkSteel: createMetalMaterial('#3f4b59'),
    grip: createGripMaterial(p.kind === 'bright_saber' ? '#252c35' : '#503527'),
    wrap: createGripMaterial(p.kind === 'bright_saber' ? '#111820' : '#2f2019'),
    accent: new THREE.MeshStandardMaterial({
      color: p.kind === 'chainsaw' ? '#d59a27' : '#8291a2',
      metalness: 0.55,
      roughness: 0.42,
      flatShading: true,
    }),
  };
}

function addGrip(root: THREE.Group, p: KolmoParams, materials: WeaponMaterials): void {
  const group = new THREE.Group();
  group.name = 'Grip';
  const sides = THREE.MathUtils.clamp(Math.round(p.gripSides), 5, 20);
  const core = namedMesh(
    'Grip_Core',
    new THREE.CylinderGeometry(p.gripRadius, p.gripRadius * 1.06, p.gripLength, sides),
    p.kind === 'bright_saber' ? materials.darkSteel : materials.grip,
  );
  group.add(core);

  const ribs = THREE.MathUtils.clamp(Math.round(p.gripRibs), 0, 14);
  for (let index = 0; index < ribs; index++) {
    const t = ribs === 1 ? 0.5 : index / (ribs - 1);
    const y = (t - 0.5) * p.gripLength * 0.82;
    const rib = namedMesh(
      `Grip_Wrap_${index}`,
      new THREE.CylinderGeometry(p.gripRadius * 1.11, p.gripRadius * 1.11, 0.009, sides),
      materials.wrap,
    );
    rib.position.y = y;
    group.add(rib);
  }
  root.add(group);
}

function addGuard(root: THREE.Group, p: KolmoParams, materials: WeaponMaterials): number {
  const top = p.gripLength * 0.5;
  if (p.guardStyle === 'none') return top;
  const group = new THREE.Group();
  group.name = 'Guard';
  group.position.y = top + p.guardHeight * 0.5;

  if (p.guardStyle === 'disk') {
    group.add(namedMesh(
      'Guard_Disk',
      new THREE.CylinderGeometry(p.guardWidth * 0.5, p.guardWidth * 0.45, p.guardHeight, 12),
      materials.darkSteel,
    ));
  } else {
    group.add(namedMesh(
      'Guard_Cross',
      new THREE.BoxGeometry(p.guardDepth, p.guardHeight, p.guardWidth),
      materials.darkSteel,
    ));
    if (p.guardStyle === 'cross') {
      for (const sign of [-1, 1]) {
        const quillon = namedMesh(
          `Guard_Quillon_${sign}`,
          new THREE.BoxGeometry(p.guardDepth * 0.78, p.guardHeight * 0.8, p.guardWidth * 0.28),
          materials.darkSteel,
        );
        quillon.position.set(0, p.guardHeight * 0.3, sign * p.guardWidth * 0.45);
        quillon.rotation.x = sign * 0.42;
        group.add(quillon);
      }
    }
  }
  root.add(group);
  return top + p.guardHeight;
}

function addPommel(root: THREE.Group, p: KolmoParams, materials: WeaponMaterials): void {
  if (p.pommelStyle === 'none') return;
  const group = new THREE.Group();
  group.name = 'Pommel';
  group.position.y = -p.gripLength * 0.5 - p.pommelSize * 0.55;
  let geometry: THREE.BufferGeometry;
  if (p.pommelStyle === 'ring') {
    geometry = new THREE.TorusGeometry(p.pommelSize * 0.68, p.pommelSize * 0.23, 5, 12);
    geometry.rotateY(Math.PI / 2);
  } else if (p.pommelStyle === 'ball') {
    geometry = new THREE.IcosahedronGeometry(p.pommelSize * 0.8, 0);
  } else if (p.pommelStyle === 'hook') {
    geometry = new THREE.BoxGeometry(p.gripRadius * 1.4, p.pommelSize, p.pommelSize * 1.2);
  } else {
    geometry = new THREE.CylinderGeometry(p.pommelSize, p.pommelSize * 0.85, p.pommelSize * 0.6, 10);
  }
  group.add(namedMesh('Pommel_Main', geometry, materials.darkSteel));
  root.add(group);
}

function addShaft(root: THREE.Group, p: KolmoParams, materials: WeaponMaterials, baseY: number): number {
  const shaft = namedMesh(
    'Shaft_Main',
    new THREE.CylinderGeometry(p.gripRadius * 0.82, p.gripRadius * 0.9, p.shaftLength, Math.max(6, Math.round(p.gripSides))),
    p.kind === 'cane' ? materials.grip : materials.darkSteel,
  );
  shaft.position.y = baseY + p.shaftLength * 0.5;
  root.add(shaft);
  return baseY + p.shaftLength;
}

function addMace(root: THREE.Group, p: KolmoParams, materials: WeaponMaterials, baseY: number): void {
  const center = new THREE.Vector3(0, baseY + p.maceRadius * 0.82, 0);
  const coreGeometry = new THREE.IcosahedronGeometry(p.maceRadius, 0);
  const core = namedMesh('Mace_Core_20Face', coreGeometry, materials.darkSteel);
  core.position.copy(center);
  root.add(core);

  const faceGeometry = coreGeometry.index ? coreGeometry.toNonIndexed() : coreGeometry.clone();
  const positions = faceGeometry.getAttribute('position');
  const spikes = new THREE.Group();
  spikes.name = 'Mace_Spikes';
  for (let face = 0; face < positions.count / 3; face++) {
    const a = new THREE.Vector3().fromBufferAttribute(positions, face * 3);
    const b = new THREE.Vector3().fromBufferAttribute(positions, face * 3 + 1);
    const c = new THREE.Vector3().fromBufferAttribute(positions, face * 3 + 2);
    const centroid = a.clone().add(b).add(c).divideScalar(3);
    const normal = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
    if (normal.dot(centroid) < 0) normal.negate();
    const apex = centroid.clone().addScaledVector(normal, p.spikeLength);
    const spike = namedMesh(
      `Mace_Spike_${String(face).padStart(2, '0')}`,
      buildTriangularPyramidGeometry(a, b, c, apex),
      materials.steel,
    );
    spike.position.copy(center);
    spikes.add(spike);
  }
  faceGeometry.dispose();
  root.add(spikes);
}

function addBrightSaber(root: THREE.Group, p: KolmoParams, materials: WeaponMaterials, baseY: number): void {
  const emitter = namedMesh(
    'Saber_Emitter',
    new THREE.CylinderGeometry(p.gripRadius * 1.35, p.gripRadius * 1.15, 0.055, 12),
    materials.darkSteel,
  );
  emitter.position.y = baseY + 0.0275;
  root.add(emitter);

  const energy = new THREE.Group();
  energy.name = 'Energy_Blade';
  energy.visible = p.saberIgnited;
  const length = Math.max(0.2, p.bladeLength);
  const radius = Math.max(0.008, p.bladeWidth * 0.22);
  const color = new THREE.Color(p.saberColor);
  const coreMaterial = new THREE.MeshBasicMaterial({ color: '#f4fbff', toneMapped: false });
  const core = namedMesh('Saber_Core', new THREE.CapsuleGeometry(radius * 0.55, length - radius * 1.1, 2, 12), coreMaterial);
  core.position.y = baseY + 0.05 + length * 0.5;
  energy.add(core);

  const glowMaterial = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.32,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const glow = namedMesh('Saber_Glow', new THREE.CapsuleGeometry(radius, length - radius * 2, 2, 12), glowMaterial);
  glow.position.copy(core.position);
  energy.add(glow);

  const light = new THREE.PointLight(color, 3.2, 2.2, 2);
  light.name = 'Saber_Light';
  light.position.y = baseY + length * 0.55;
  energy.add(light);
  root.add(energy);
}

function addChainsaw(root: THREE.Group, p: KolmoParams, materials: WeaponMaterials, baseY: number): void {
  const chassis = new THREE.Group();
  chassis.name = 'Chainsaw_Chassis';
  chassis.position.y = baseY + 0.075;
  const engine = namedMesh('Chainsaw_Engine', new THREE.BoxGeometry(0.13, 0.16, 0.19), materials.accent);
  chassis.add(engine);
  const cover = namedMesh('Chainsaw_Cover', new THREE.CylinderGeometry(0.073, 0.073, 0.018, 12), materials.darkSteel);
  cover.rotation.z = Math.PI / 2;
  cover.position.x = 0.074;
  chassis.add(cover);
  const pull = namedMesh('Chainsaw_Recoil', new THREE.BoxGeometry(0.04, 0.035, 0.075), materials.grip);
  pull.position.set(0, 0.095, -0.03);
  chassis.add(pull);
  root.add(chassis);

  const loopHandle = namedMesh('Chainsaw_Front_Handle', new THREE.TorusGeometry(0.085, 0.012, 6, 12, Math.PI * 1.45), materials.grip);
  loopHandle.position.set(0, baseY + 0.16, 0.06);
  loopHandle.rotation.set(Math.PI / 2, 0, -Math.PI * 0.22);
  root.add(loopHandle);

  const barLength = Math.max(0.3, p.bladeLength);
  const barBase = baseY + 0.12;
  const bar = namedMesh('Chainsaw_Guide_Bar', new THREE.BoxGeometry(0.026, barLength, 0.068), materials.darkSteel);
  bar.position.y = barBase + barLength * 0.5;
  root.add(bar);

  const sprocketRadius = 0.047;
  for (const [label, y] of [['Drive', barBase], ['Nose', barBase + barLength]] as const) {
    const sprocket = namedMesh(`Chainsaw_${label}_Sprocket`, new THREE.CylinderGeometry(sprocketRadius, sprocketRadius, 0.038, 12), materials.steel);
    sprocket.rotation.z = Math.PI / 2;
    sprocket.position.y = y;
    root.add(sprocket);
  }

  const chain = new THREE.Group();
  chain.name = 'Chain_Links';
  const count = THREE.MathUtils.clamp(Math.round(p.chainsawLinks), 16, 48);
  const centerY = barBase + barLength * 0.5;
  const radiusY = barLength * 0.5;
  for (let index = 0; index < count; index++) {
    const theta = (index / count) * Math.PI * 2;
    const y = centerY + Math.cos(theta) * radiusY;
    const z = Math.sin(theta) * sprocketRadius;
    const dy = -Math.sin(theta) * radiusY;
    const dz = Math.cos(theta) * sprocketRadius;
    const link = new THREE.Group();
    link.name = `Chain_Link_${String(index).padStart(2, '0')}`;
    link.position.set(0, y, z);
    link.rotation.x = Math.atan2(dz, dy);
    const plate = namedMesh(`Chain_Plate_${index}`, new THREE.BoxGeometry(0.043, 0.028, 0.012), materials.steel);
    link.add(plate);
    if (index % 2 === 0) {
      const tooth = namedMesh(`Chain_Tooth_${index}`, new THREE.ConeGeometry(0.012, 0.026, 3), materials.darkSteel);
      tooth.position.z = 0.016;
      tooth.rotation.x = Math.PI / 2;
      link.add(tooth);
    }
    chain.add(link);
  }
  root.add(chain);
}

function addToolBody(root: THREE.Group, p: KolmoParams, materials: WeaponMaterials, baseY: number): void {
  const points: [number, number, number][] = [];
  if (p.kind === 'crowbar') {
    points.push([0, baseY - 0.04, -0.035], [0, baseY, 0]);
    for (let index = 1; index <= 6; index++) points.push([0, baseY + (p.bladeLength * index) / 6, 0]);
    points.push([0, baseY + p.bladeLength + 0.035, 0.025], [0, baseY + p.bladeLength + 0.055, 0.075]);
  } else if (p.kind === 'tire_iron') {
    points.push([0, baseY, 0], [0, baseY + p.bladeLength * 0.72, 0], [0, baseY + p.bladeLength * 0.86, 0.035], [0, baseY + p.bladeLength, 0.085]);
  } else {
    points.push([0, baseY, 0], [0, baseY + p.bladeLength * 0.82, 0]);
    const hookRadius = Math.max(0.045, p.bladeCurve || 0.07);
    for (let index = 0; index <= 7; index++) {
      const angle = (index / 7) * Math.PI * 1.18;
      points.push([0, baseY + p.bladeLength * 0.82 + Math.sin(angle) * hookRadius + 0.02, hookRadius - Math.cos(angle) * hookRadius]);
    }
  }
  const body = namedMesh(
    p.kind === 'cane' ? 'Cane_Shaft_And_Hook' : `${p.kind === 'crowbar' ? 'Crowbar' : 'TireIron'}_Body`,
    buildRingSweepGeometry(points, p.kind === 'tire_iron' ? p.gripRadius * 0.72 : p.gripRadius * 0.8, Math.max(6, Math.round(p.gripSides))),
    p.kind === 'cane' ? materials.grip : materials.steel,
  );
  root.add(body);
  if (p.kind === 'tire_iron') {
    const socket = namedMesh('TireIron_Lug_Socket', new THREE.CylinderGeometry(0.027, 0.027, 0.045, 6), materials.darkSteel);
    socket.position.set(0, baseY + p.bladeLength, 0.09);
    socket.rotation.x = Math.PI / 2;
    root.add(socket);
  }
}

function addHandSockets(root: THREE.Group, label: 'Primary' | 'Secondary', hand: HandGrip): void {
  const prefix = label === 'Primary' ? 'primary' : 'secondary';
  const palm = new THREE.Object3D();
  palm.name = `IK_Palm_${label}`;
  palm.position.set(...hand.palm);
  palm.userData.socketId = label === 'Primary' ? 'grip_primary' : 'grip_secondary';
  root.add(palm);
  for (const finger of Object.keys(hand.fingers) as (keyof FingerPoints)[]) {
    const socket = new THREE.Object3D();
    const fingerName = finger[0].toUpperCase() + finger.slice(1);
    socket.name = `IK_${fingerName}_${label}`;
    socket.position.set(...hand.fingers[finger]);
    socket.userData.socketId = `finger_${finger}_${prefix}`;
    root.add(socket);
  }
}

export function buildReplacementGrip(p: KolmoParams): THREE.Group {
  const root = new THREE.Group();
  root.name = 'Replacement_Parametric_Grip';
  const materials = createMaterials(p);
  addGrip(root, p, materials);
  addPommel(root, p, materials);
  return root;
}

export function buildAttachmentSockets(primaryHand: HandGrip, offHand: HandGrip): THREE.Group {
  const root = new THREE.Group();
  root.name = 'KHR_Attachment_Sockets';
  addHandSockets(root, 'Primary', primaryHand);
  addHandSockets(root, 'Secondary', offHand);
  return root;
}

export function buildMeleeWeapon(p: KolmoParams, primaryHand: HandGrip, offHand: HandGrip): THREE.Group {
  const root = new THREE.Group();
  root.name = `KHR_Melee_${p.kind}`;
  root.userData.khrMelee = {
    convention: { origin: 'primary_palm', tip: '+Y', handle: '-Y', edge: '+Z', flats: '+-X' },
    triangles: 0,
  };
  const materials = createMaterials(p);
  addGrip(root, p, materials);
  const bladeBase = addGuard(root, p, materials);
  addPommel(root, p, materials);

  if (['short_sword', 'long_sword', 'heavy_sword', 'scimitar', 'dagger', 'hatchet'].includes(p.kind)) {
    const headBase = p.kind === 'hatchet' ? addShaft(root, p, materials, bladeBase) : bladeBase;
    const blade = namedMesh('Blade_Main', buildBladeGeometry(p), materials.steel);
    blade.position.y = headBase;
    root.add(blade);
  } else if (p.kind === 'spear') {
    const headBase = addShaft(root, p, materials, bladeBase);
    const head = namedMesh('Spear_Head', buildSpearheadGeometry(p), materials.steel);
    head.position.y = headBase;
    root.add(head);
  } else if (p.kind === 'mace') {
    const headBase = addShaft(root, p, materials, bladeBase);
    addMace(root, p, materials, headBase);
  } else if (p.kind === 'bright_saber') {
    addBrightSaber(root, p, materials, bladeBase);
  } else if (p.kind === 'chainsaw') {
    addChainsaw(root, p, materials, bladeBase);
  } else {
    addToolBody(root, p, materials, bladeBase);
  }

  addHandSockets(root, 'Primary', primaryHand);
  addHandSockets(root, 'Secondary', offHand);
  root.userData.khrMelee.triangles = countObjectTriangles(root);
  return root;
}
