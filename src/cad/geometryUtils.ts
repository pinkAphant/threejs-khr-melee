import * as THREE from 'three';
import type { Vec3 } from '../types/melee';

export function countObjectTriangles(root: THREE.Object3D): number {
  let total = 0;
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    let current: THREE.Object3D | null = object;
    while (current) {
      if (!current.visible) return;
      current = current.parent;
    }
    const geometry = object.geometry;
    total += Math.floor((geometry.index?.count ?? geometry.getAttribute('position')?.count ?? 0) / 3);
  });
  return total;
}

export function disposeObjectTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    geometries.add(object.geometry);
    const original = object.userData.khrOriginalGeometry as THREE.BufferGeometry | undefined;
    if (original) geometries.add(original);
    const list = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of list) {
      materials.add(material);
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) textures.add(value);
      }
    }
  });
  textures.forEach((texture) => texture.dispose());
  materials.forEach((material) => material.dispose());
  geometries.forEach((geometry) => geometry.dispose());
}

export function createMetalMaterial(color = '#aeb8c4'): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    metalness: 0.62,
    roughness: 0.34,
    flatShading: true,
    side: THREE.DoubleSide,
  });
}

export function createGripMaterial(color = '#473225'): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    metalness: 0.04,
    roughness: 0.88,
    flatShading: true,
  });
}

export function namedMesh(
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Sweep a small N-gon along a YZ-plane path; X remains the stable lateral frame. */
export function buildRingSweepGeometry(points: Vec3[], radius: number, sides = 8): THREE.BufferGeometry {
  const ringSides = Math.max(3, Math.round(sides));
  const rings: THREE.Vector3[][] = points.map((point, index) => {
    const previous = points[Math.max(0, index - 1)];
    const next = points[Math.min(points.length - 1, index + 1)];
    const tangent = new THREE.Vector3(...next).sub(new THREE.Vector3(...previous)).normalize();
    if (tangent.lengthSq() < 0.5) tangent.set(0, 1, 0);
    const lateral = new THREE.Vector3(1, 0, 0);
    const binormal = new THREE.Vector3().crossVectors(tangent, lateral).normalize();
    const center = new THREE.Vector3(...point);
    return Array.from({ length: ringSides }, (_, side) => {
      const angle = (side / ringSides) * Math.PI * 2;
      return center
        .clone()
        .addScaledVector(lateral, Math.cos(angle) * radius)
        .addScaledVector(binormal, Math.sin(angle) * radius);
    });
  });

  const positions: number[] = [];
  const push = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  };

  for (let ring = 0; ring < rings.length - 1; ring++) {
    for (let side = 0; side < ringSides; side++) {
      const nextSide = (side + 1) % ringSides;
      push(rings[ring][side], rings[ring + 1][side], rings[ring + 1][nextSide]);
      push(rings[ring][side], rings[ring + 1][nextSide], rings[ring][nextSide]);
    }
  }

  const firstCenter = new THREE.Vector3(...points[0]);
  const lastCenter = new THREE.Vector3(...points[points.length - 1]);
  for (let side = 0; side < ringSides; side++) {
    const nextSide = (side + 1) % ringSides;
    push(firstCenter, rings[0][nextSide], rings[0][side]);
    push(lastCenter, rings[rings.length - 1][side], rings[rings.length - 1][nextSide]);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function buildTriangularPyramidGeometry(
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  apex: THREE.Vector3,
): THREE.BufferGeometry {
  const positions = [
    ...a.toArray(), ...b.toArray(), ...apex.toArray(),
    ...b.toArray(), ...c.toArray(), ...apex.toArray(),
    ...c.toArray(), ...a.toArray(), ...apex.toArray(),
  ];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}
