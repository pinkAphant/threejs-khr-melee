import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { TransformControls } from '@react-three/drei';
import { useMeleeStore } from '../store/useMeleeStore';
import type { ActiveGizmoTarget, FingerPoints, HandGrip, Vec3 } from '../types/melee';

const FINGER_KEYS: (keyof FingerPoints)[] = ['thumb', 'index', 'middle', 'ring', 'pinky'];

interface MarkerProps {
  id: ActiveGizmoTarget;
  position: Vec3;
  color: string;
  size: number;
  isActive: boolean;
  onSelect: () => void;
  onMove: (pos: Vec3) => void;
}

function GripMarker({ position, color, size, isActive, onSelect, onMove }: MarkerProps) {
  const meshRef = useRef<THREE.Mesh>(null);

  return (
    <>
      <mesh
        ref={meshRef}
        position={position}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        <octahedronGeometry args={[size, 0]} />
        <meshBasicMaterial color={isActive ? '#ffffff' : color} wireframe={!isActive} />
      </mesh>
      {isActive && meshRef.current && (
        <TransformControls
          object={meshRef.current}
          mode="translate"
          size={0.35}
          onObjectChange={() => {
            if (!meshRef.current) return;
            const p = meshRef.current.position;
            onMove([
              Number(p.x.toFixed(4)),
              Number(p.y.toFixed(4)),
              Number(p.z.toFixed(4)),
            ]);
          }}
        />
      )}
    </>
  );
}

function GripBoneLines({ hand, color }: { hand: HandGrip; color: string }) {
  const geometry = useMemo(() => new THREE.BufferGeometry(), []);
  useEffect(() => {
    const positions: number[] = [];
    for (const finger of FINGER_KEYS) positions.push(...hand.palm, ...hand.fingers[finger]);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeBoundingSphere();
  }, [geometry, hand]);
  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial color={color} transparent opacity={0.45} depthTest={false} />
    </lineSegments>
  );
}

export function GripRigOverlay() {
  const handedness = useMeleeStore((s) => s.handedness);
  const primaryHand = useMeleeStore((s) => s.primaryHand);
  const offHand = useMeleeStore((s) => s.offHand);
  const activeGizmo = useMeleeStore((s) => s.activeGizmo);
  const setActiveGizmo = useMeleeStore((s) => s.setActiveGizmo);
  const setPalmPos = useMeleeStore((s) => s.setPalmPos);
  const setFingerPos = useMeleeStore((s) => s.setFingerPos);

  return (
    <group name="khr_melee_grip_rig">
      <GripBoneLines hand={primaryHand} color="#fbbf24" />
      {handedness === '2H' && <GripBoneLines hand={offHand} color="#22d3ee" />}

      {/* Primary Hand Palm */}
      <GripMarker
        id="primary_palm"
        position={primaryHand.palm}
        color="#f59e0b"
        size={0.014}
        isActive={activeGizmo === 'primary_palm'}
        onSelect={() => setActiveGizmo('primary_palm')}
        onMove={(pos) => setPalmPos('primary', pos)}
      />

      {/* Primary Hand Fingers */}
      {FINGER_KEYS.map((fk) => {
        const id = `primary_${fk}` as ActiveGizmoTarget;
        return (
          <GripMarker
            key={id}
            id={id}
            position={primaryHand.fingers[fk]}
            color="#fbbf24"
            size={0.0085}
            isActive={activeGizmo === id}
            onSelect={() => setActiveGizmo(id)}
            onMove={(pos) => setFingerPos('primary', fk, pos)}
          />
        );
      })}

      {/* Off-Hand (2H) */}
      {handedness === '2H' && (
        <>
          <GripMarker
            id="offhand_palm"
            position={offHand.palm}
            color="#06b6d4"
            size={0.014}
            isActive={activeGizmo === 'offhand_palm'}
            onSelect={() => setActiveGizmo('offhand_palm')}
            onMove={(pos) => setPalmPos('offhand', pos)}
          />
          {FINGER_KEYS.map((fk) => {
            const id = `offhand_${fk}` as ActiveGizmoTarget;
            return (
              <GripMarker
                key={id}
                id={id}
                position={offHand.fingers[fk]}
                color="#22d3ee"
                size={0.0085}
                isActive={activeGizmo === id}
                onSelect={() => setActiveGizmo(id)}
                onMove={(pos) => setFingerPos('offhand', fk, pos)}
              />
            );
          })}
        </>
      )}
    </group>
  );
}
