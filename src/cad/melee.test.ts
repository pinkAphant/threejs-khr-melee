import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { ensureHeadlessFileReader, loadKhrGlb } from '@khr3/core';
import {
  buildMeleeWeapon,
  exportMeleeKhrGlb,
  MELEE_FINGER_SOCKET_NAMES,
} from './buildMeleeWeapon.ts';
import { disposeObjectTree } from './geometryUtils.ts';
import { validateMeleeSiBounds } from '../import/assetTools.ts';
import {
  extractBladeSegmentLocal,
  getMeleeSwingWindow,
  isWithinMeleeSwingWindow,
  stepChainsawContact,
  stepMeleeSwingContact,
} from '../physics/meleeCombat.ts';
import { defaultOffHand, defaultPrimaryHand, MELEE_PRESETS } from '../store/useMeleeStore.ts';

function computeChildWorldBox(node: THREE.Object3D): THREE.Box3 {
  node.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(node);
}

test('all 13 MELEE_PRESETS pass SI Box3 bounds, [1,1,1] node scales, flush tang collars, and canonical IK_Pinky_* sockets', () => {
  assert.equal(MELEE_PRESETS.length, 13);

  for (const preset of MELEE_PRESETS) {
    const primary = defaultPrimaryHand(preset.params.gripRadius);
    const offhand = defaultOffHand(preset.params.gripRadius);
    const root = buildMeleeWeapon(preset.params, primary, offhand);

    // 1. SI Box3 bounds gate (0.15 m – 2.20 m)
    const si = validateMeleeSiBounds(root, 0.15, 2.2);
    assert.equal(si.passed, true, `${preset.id} failed SI bounds: ${si.message}`);

    // 2. Unit [1,1,1] scale across every node in tree
    root.traverse((obj) => {
      assert.equal(obj.scale.x, 1, `${preset.id} node ${obj.name} non-unit scale.x=${obj.scale.x}`);
      assert.equal(obj.scale.y, 1, `${preset.id} node ${obj.name} non-unit scale.y=${obj.scale.y}`);
      assert.equal(obj.scale.z, 1, `${preset.id} node ${obj.name} non-unit scale.z=${obj.scale.z}`);
    });

    // 3. Canonical palm, structural, and all 10 finger sockets (including IK_Pinky_Primary/Secondary)
    for (const name of [
      'IK_Palm_Primary',
      'IK_Palm_Secondary',
      'Socket_Grip_R',
      'Socket_Grip_Offhand_L',
      'Socket_Guard',
      'Socket_Blade',
      'Socket_Pommel',
      ...MELEE_FINGER_SOCKET_NAMES,
    ]) {
      const sock = root.getObjectByName(name);
      assert.ok(sock, `${preset.id} missing canonical socket ${name}`);
    }
    assert.equal(root.getObjectByName('IK_Pinky_Primary')?.userData.socketId, 'finger_pinky_primary');
    assert.equal(root.getObjectByName('IK_Pinky_Secondary')?.userData.socketId, 'finger_pinky_secondary');
    assert.equal(root.getObjectByName('IK_Little_Primary'), undefined);
    assert.equal(root.getObjectByName('IK_Little_Secondary'), undefined);

    // 4. Flush tang collars: zero air-gaps between Grip, Pommel, Guard/Collar, and Blade/Head
    const grip = root.getObjectByName('Grip');
    assert.ok(grip, `${preset.id} missing Grip`);
    const gripBox = computeChildWorldBox(grip);

    const pommel = root.getObjectByName('Pommel') ?? root.getObjectByName('Pommel_Butt_Cap');
    assert.ok(pommel, `${preset.id} missing Pommel/ButtCap`);
    const pommelBox = computeChildWorldBox(pommel);
    assert.ok(
      pommelBox.max.y >= gripBox.min.y - 0.002,
      `${preset.id} has pommel air-gap: pommelMaxY=${pommelBox.max.y} < gripMinY=${gripBox.min.y}`
    );

    const guard = root.getObjectByName('Guard') ?? root.getObjectByName('Guard_Tang_Collar');
    assert.ok(guard, `${preset.id} missing Guard/Guard_Tang_Collar`);
    const guardBox = computeChildWorldBox(guard);
    assert.ok(
      guardBox.min.y <= gripBox.max.y + 0.002,
      `${preset.id} has guard air-gap: guardMinY=${guardBox.min.y} > gripMaxY=${gripBox.max.y}`
    );

    disposeObjectTree(root);
  }
});

test('stepMeleeSwingContact detects physical longsword hit at z=0.46 and misses out-of-range dagger or distant dummy at z=2.0', () => {
  const longSword = MELEE_PRESETS.find((p) => p.id === 'long_sword')!;
  const dagger = MELEE_PRESETS.find((p) => p.id === 'dagger')!;

  const makeDummyMatrix = (z: number) => {
    const dummyPivot = new THREE.Group();
    dummyPivot.position.set(0, -0.22, z);
    dummyPivot.updateMatrixWorld(true);
    return dummyPivot.matrixWorld.clone();
  };

  const sweepWeapon = (preset: typeof longSword, dummyZ: number) => {
    const root = buildMeleeWeapon(
      preset.params,
      defaultPrimaryHand(preset.params.gripRadius),
      defaultOffHand(preset.params.gripRadius)
    );
    const bladeSeg = extractBladeSegmentLocal(root);
    const pivot = new THREE.Group();
    pivot.add(root);

    const dummyMat = makeDummyMatrix(dummyZ);
    const prevBase = new THREE.Vector3();
    const prevTip = new THREE.Vector3();
    const currBase = new THREE.Vector3();
    const currTip = new THREE.Vector3();

    // Windup pose -> forward slash pose (matching Viewport3D swing arc)
    pivot.rotation.set(-0.35, 0.14, 0.18);
    pivot.position.set(-0.03, 0.04, -0.04);
    pivot.updateMatrixWorld(true);
    prevBase.copy(bladeSeg.baseLocal).applyMatrix4(root.matrixWorld);
    prevTip.copy(bladeSeg.tipLocal).applyMatrix4(root.matrixWorld);

    pivot.rotation.set(1.18, -0.1, -0.12);
    pivot.position.set(0.0, 0.02, 0.04);
    pivot.updateMatrixWorld(true);
    currBase.copy(bladeSeg.baseLocal).applyMatrix4(root.matrixWorld);
    currTip.copy(bladeSeg.tipLocal).applyMatrix4(root.matrixWorld);

    const result = stepMeleeSwingContact({
      prevBase,
      prevTip,
      currBase,
      currTip,
      dt: 0.02,
      dummyWorldMatrix: dummyMat,
      dummyTorsoHalfExtents: [0.1, 0.17, 0.055],
      dummyTorsoCenterLocal: [0, 0.52, 0],
      dummyPostRadius: 0.03,
      dummyPostHeight: 0.44,
      weaponMassKg: bladeSeg.estimatedMassKg,
    });
    disposeObjectTree(root);
    return result;
  };

  const hitResult = sweepWeapon(longSword, 0.46);
  assert.equal(hitResult.hit, true);
  assert.ok(hitResult.hitPointWorld !== null);
  assert.ok(hitResult.tipSpeedMps > 5, `expected positive tipSpeedMps, got ${hitResult.tipSpeedMps}`);
  assert.ok(hitResult.impulseNs > 1, `expected positive impulseNs, got ${hitResult.impulseNs}`);
  assert.ok(hitResult.signedTiltTorque > 0, `expected positive +X tilt torque, got ${hitResult.signedTiltTorque}`);

  const daggerMiss = sweepWeapon(dagger, 0.46);
  assert.equal(daggerMiss.hit, false, 'short out-of-range dagger should not hit dummy at z=0.46');
  assert.equal(daggerMiss.impulseNs, 0);

  const farDummyMiss = sweepWeapon(longSword, 2.0);
  assert.equal(farDummyMiss.hit, false, 'longsword should not hit distant dummy at z=2.0');
  assert.equal(farDummyMiss.impulseNs, 0);
});

test('KHR melee physics GLB export -> loadKhrGlb round-trip preserves rigid body, collider, and canonical sockets', async () => {
  ensureHeadlessFileReader();
  const preset = MELEE_PRESETS.find((p) => p.id === 'long_sword')!;
  const root = buildMeleeWeapon(
    preset.params,
    defaultPrimaryHand(preset.params.gripRadius),
    defaultOffHand(preset.params.gripRadius)
  );
  const glbBuffer = await exportMeleeKhrGlb(root, preset.params);
  assert.ok(glbBuffer.byteLength > 1000);

  const bundle = await loadKhrGlb(glbBuffer);
  assert.equal(bundle.bodies.length, 1);
  assert.equal(bundle.bodies[0].nodeName, `KHR_Melee_${preset.params.kind}`);
  assert.ok(bundle.bodies[0].mass > 0.3);
  assert.equal(bundle.bodies[0].colliders.length, 1);
  assert.equal(bundle.bodies[0].colliders[0].shape.type, 'box');

  assert.ok(bundle.sockets.grip_primary, 'expected grip_primary socket in loaded bundle');
  assert.ok(bundle.sockets.grip_secondary, 'expected grip_secondary socket in loaded bundle');
  assert.ok(bundle.sockets.finger_pinky_primary, 'expected finger_pinky_primary socket in loaded bundle');
  assert.ok(bundle.sockets.finger_pinky_secondary, 'expected finger_pinky_secondary socket in loaded bundle');
  assert.ok(bundle.scene.getObjectByName('IK_Pinky_Primary'), 'expected IK_Pinky_Primary node');
  assert.ok(bundle.scene.getObjectByName('Socket_Grip_R'), 'expected Socket_Grip_R node');
  assert.ok(bundle.scene.getObjectByName('Socket_Guard'), 'expected Socket_Guard node');
  assert.ok(bundle.scene.getObjectByName('Socket_Blade'), 'expected Socket_Blade node');

  disposeObjectTree(root);
});

test('stepChainsawContact detects spinning chain-link cuts at z=0.4 and misses distant or stopped targets', () => {
  const chainsaw = MELEE_PRESETS.find((p) => p.id === 'chainsaw')!;
  const root = buildMeleeWeapon(
    chainsaw.params,
    defaultPrimaryHand(chainsaw.params.gripRadius),
    defaultOffHand(chainsaw.params.gripRadius)
  );
  // Pitch chainsaw forward into slash contact pose toward +Z
  const pivot = new THREE.Group();
  pivot.add(root);
  pivot.rotation.set(1.18, 0, 0);
  pivot.updateMatrixWorld(true);

  const barLen = THREE.MathUtils.clamp(chainsaw.params.bladeLength, 0.3, 1.0);
  const barCenterY = chainsaw.params.gripLength * 0.5 + 0.12 + barLen * 0.5;

  const makeDummyMat = (z: number) => {
    const g = new THREE.Group();
    g.position.set(0, -0.22, z);
    g.updateMatrixWorld(true);
    return g.matrixWorld.clone();
  };

  const hitAtClose = stepChainsawContact({
    weaponWorldMatrix: root.matrixWorld,
    barCenterLocalY: barCenterY,
    barStraightLength: barLen,
    linkCount: chainsaw.params.chainsawLinks,
    chainSpeedMps: 8.5,
    dt: 0.02,
    dummyWorldMatrix: makeDummyMat(0.4),
    dummyTorsoHalfExtents: [0.1, 0.17, 0.055],
    dummyTorsoCenterLocal: [0, 0.52, 0],
    dummyPostRadius: 0.03,
    dummyPostHeight: 0.44,
  });
  assert.equal(hitAtClose.hit, true);
  assert.ok(hitAtClose.hitPart === 'torso' || hitAtClose.hitPart === 'post');
  assert.ok(hitAtClose.impulseNs > 0);
  assert.ok(hitAtClose.damage > 0);

  const missAtFar = stepChainsawContact({
    weaponWorldMatrix: root.matrixWorld,
    barCenterLocalY: barCenterY,
    barStraightLength: barLen,
    linkCount: chainsaw.params.chainsawLinks,
    chainSpeedMps: 8.5,
    dt: 0.02,
    dummyWorldMatrix: makeDummyMat(3.0),
    dummyTorsoHalfExtents: [0.1, 0.17, 0.055],
    dummyTorsoCenterLocal: [0, 0.52, 0],
    dummyPostRadius: 0.03,
    dummyPostHeight: 0.44,
  });
  assert.equal(missAtFar.hit, false);
  assert.equal(missAtFar.impulseNs, 0);

  const idleChainNoCut = stepChainsawContact({
    weaponWorldMatrix: root.matrixWorld,
    barCenterLocalY: barCenterY,
    barStraightLength: barLen,
    linkCount: chainsaw.params.chainsawLinks,
    chainSpeedMps: 0,
    dt: 0.02,
    dummyWorldMatrix: makeDummyMat(0.4),
    dummyTorsoHalfExtents: [0.1, 0.17, 0.055],
    dummyTorsoCenterLocal: [0, 0.52, 0],
    dummyPostRadius: 0.03,
    dummyPostHeight: 0.44,
  });
  assert.equal(idleChainNoCut.hit, false);

  disposeObjectTree(root);
});

test('getMeleeSwingWindow and isWithinMeleeSwingWindow scale linearly with animation duration', () => {
  const fast = getMeleeSwingWindow(0.5);
  assert.ok(Math.abs(fast.startSec - 0.07) < 1e-9);
  assert.ok(Math.abs(fast.endSec - 0.19) < 1e-9);
  assert.equal(isWithinMeleeSwingWindow(0.01, 0.5), false);
  assert.equal(isWithinMeleeSwingWindow(0.12, 0.5), true);
  assert.equal(isWithinMeleeSwingWindow(0.2, 0.5), false);

  const standard = getMeleeSwingWindow(1.0);
  assert.ok(Math.abs(standard.startSec - 0.14) < 1e-9);
  assert.ok(Math.abs(standard.endSec - 0.38) < 1e-9);
  assert.equal(isWithinMeleeSwingWindow(0.01, 1.0), false);
  assert.equal(isWithinMeleeSwingWindow(0.2, 1.0), true);
});
