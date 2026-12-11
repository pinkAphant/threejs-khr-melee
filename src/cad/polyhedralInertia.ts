import * as THREE from 'three';
import { computePolyhedralMassProperties as khrPolyhedralMass, jacobiPrincipalInertia } from '@khr3/core';

export interface PolyhedralMassResult {
  readonly volumeM3: number;
  readonly massKg: number;
  readonly centerOfMass: [number, number, number];
  readonly inertiaDiagonal: [number, number, number];
  readonly inertiaOrientation: [number, number, number, number];
  readonly meshVolumes: readonly { name: string; signedVolumeM3: number; densityKgM3: number }[];
}

export function inferMeleeMaterialDensity(mesh: THREE.Mesh): number {
  const name = mesh.name.toLowerCase();
  if (name.includes('saber_core') || name.includes('saber_glow')) return 0;
  if (name.includes('grip') || name.includes('cane') || name.includes('handle') || name.includes('recoil')) {
    return 680; // hardwood / polymer wrap
  }
  if (name.includes('chainsaw_engine')) {
    return 1850; // hollow magnesium/aluminum engine housing
  }
  return 7850; // 4140 steel
}

/** Signed volume of one BufferGeometry in its local frame, via @khr3/core's polyhedral kernel. */
export function computeSignedGeometryVolume(geometry: THREE.BufferGeometry): number {
  const pos = geometry.getAttribute('position');
  if (!pos || pos.count < 3) return 0;
  const props = khrPolyhedralMass(
    Float32Array.from(pos.array as ArrayLike<number>),
    geometry.index ? Uint32Array.from(geometry.index.array as ArrayLike<number>) : null,
  );
  if (!props.isVolumetric) return 0;
  return props.isInvertedWinding ? -props.volume : props.volume;
}

const _q = new THREE.Quaternion();
const _r = new THREE.Matrix3();
const _v = new THREE.Vector3();

/**
 * Mass, center of mass and principal inertia of every visible solid mesh under `root`, in `root`'s
 * local frame. Each mesh goes through @khr3/core's `computePolyhedralMassProperties` (the one
 * polyhedral kernel); this wrapper only applies per-mesh density and sums the meshes with the
 * parallel-axis theorem.
 */
export function computePolyhedralMassProperties(
  root: THREE.Object3D,
  densityResolver: (mesh: THREE.Mesh) => number = inferMeleeMaterialDensity,
): PolyhedralMassResult {
  root.updateMatrixWorld(true);
  const invRoot = root.matrixWorld.clone().invert();
  const rel = new THREE.Matrix4();

  type Part = { m: number; c: THREE.Vector3; t: number[] }; // t = full tensor about part COM [xx,yy,zz,xy,xz,yz]
  const parts: Part[] = [];
  const meshVolumes: { name: string; signedVolumeM3: number; densityKgM3: number }[] = [];

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== root) {
      if (!cur.visible) return;
      cur = cur.parent;
    }
    const pos = obj.geometry.getAttribute('position');
    if (!pos || pos.count < 3) return;
    const density = densityResolver(obj);
    rel.multiplyMatrices(invRoot, obj.matrixWorld);

    const verts = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(rel);
      verts[i * 3] = _v.x;
      verts[i * 3 + 1] = _v.y;
      verts[i * 3 + 2] = _v.z;
    }
    const idx = obj.geometry.index ? Uint32Array.from(obj.geometry.index.array as ArrayLike<number>) : null;
    const props = khrPolyhedralMass(verts, idx, 1, { label: obj.name });
    const signedVol = props.isVolumetric ? (props.isInvertedWinding ? -props.volume : props.volume) : 0;
    meshVolumes.push({ name: obj.name || 'UnnamedMesh', signedVolumeM3: signedVol, densityKgM3: density });
    if (!(density > 0 && signedVol > 0)) return;

    const m = density * signedVol;
    // Rebuild the full tensor from khr3's principal diagonal and frame: I = R diag(I) R^T, scaled to mass m.
    _q.set(props.inertiaFrame[0], props.inertiaFrame[1], props.inertiaFrame[2], props.inertiaFrame[3]);
    _r.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(_q));
    const e = _r.elements; // column-major
    const R = (i: number, j: number) => e[j * 3 + i];
    const d = props.inertia;
    const T = (i: number, j: number) => m * (R(i, 0) * d[0] * R(j, 0) + R(i, 1) * d[1] * R(j, 1) + R(i, 2) * d[2] * R(j, 2));
    parts.push({
      m,
      c: new THREE.Vector3(props.com[0], props.com[1], props.com[2]),
      t: [T(0, 0), T(1, 1), T(2, 2), T(0, 1), T(0, 2), T(1, 2)],
    });
  });

  const totalMass = parts.reduce((s, p) => s + p.m, 0);
  if (!(totalMass > 1e-9)) {
    return {
      volumeM3: 0,
      massKg: 0.5,
      centerOfMass: [0, 0, 0],
      inertiaDiagonal: [0.005, 0.001, 0.005],
      inertiaOrientation: [0, 0, 0, 1],
      meshVolumes,
    };
  }

  const com = new THREE.Vector3();
  for (const p of parts) com.addScaledVector(p.c, p.m);
  com.divideScalar(totalMass);

  // Parallel-axis sum about the combined COM.
  let ixx = 0, iyy = 0, izz = 0, ixy = 0, ixz = 0, iyz = 0;
  for (const p of parts) {
    const dx = p.c.x - com.x, dy = p.c.y - com.y, dz = p.c.z - com.z;
    ixx += p.t[0] + p.m * (dy * dy + dz * dz);
    iyy += p.t[1] + p.m * (dx * dx + dz * dz);
    izz += p.t[2] + p.m * (dx * dx + dy * dy);
    ixy += p.t[3] - p.m * dx * dy;
    ixz += p.t[4] - p.m * dx * dz;
    iyz += p.t[5] - p.m * dy * dz;
  }

  const { inertia, inertiaFrame } = jacobiPrincipalInertia(ixx, iyy, izz, ixy, ixz, iyz);
  const volumeM3 = meshVolumes.reduce((s, v) => s + (v.densityKgM3 > 0 && v.signedVolumeM3 > 0 ? v.signedVolumeM3 : 0), 0);
  const r6 = (n: number) => Number(n.toFixed(6));
  const r4 = (n: number) => Number(n.toFixed(4));

  return {
    volumeM3,
    massKg: Number(totalMass.toFixed(4)),
    centerOfMass: [r4(com.x), r4(com.y), r4(com.z)],
    inertiaDiagonal: [Math.max(1e-6, r6(inertia[0])), Math.max(1e-6, r6(inertia[1])), Math.max(1e-6, r6(inertia[2]))],
    inertiaOrientation: [r6(inertiaFrame[0]), r6(inertiaFrame[1]), r6(inertiaFrame[2]), r6(inertiaFrame[3])],
    meshVolumes,
  };
}
