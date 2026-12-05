import { lazy, Suspense, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Grid, OrbitControls } from '@react-three/drei';
import { useMeleeStore } from '../store/useMeleeStore';
import { getWeaponFrame } from '../cad/frame';
import { KolmoWeaponMesh } from './KolmoWeaponMesh';
import { GlbWeaponMesh } from './GlbWeaponMesh';
import { GripRigOverlay } from './GripRigOverlay';

const ChainsawPhysicsYard = lazy(() => import('./ChainsawPhysicsYard').then((module) => ({ default: module.ChainsawPhysicsYard })));

function CameraRig({ physicsActive }: { physicsActive: boolean }) {
  const params = useMeleeStore((state) => state.params);
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls) as { target: THREE.Vector3; update: () => void } | null;

  useEffect(() => {
    const frame = getWeaponFrame(params);
    const centerY = physicsActive ? 0.55 : frame.centerY;
    const distance = physicsActive ? 1.8 : frame.distance;
    camera.position.set(distance * 0.72, centerY + 0.28, distance);
    camera.lookAt(0, centerY, 0);
    if (controls) {
      controls.target.set(0, centerY, 0);
      controls.update();
    }
  }, [camera, controls, params, physicsActive]);
  return null;
}

function WeaponStage({ exportGroupRef }: { exportGroupRef: React.RefObject<THREE.Group | null> }) {
  const sourceMode = useMeleeStore((s) => s.sourceMode);
  const turntable = useMeleeStore((s) => s.turntable);
  const stageRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (turntable && stageRef.current) {
      stageRef.current.rotation.y += delta * 0.65;
    }
  });

  return (
    <group ref={stageRef}>
      <group ref={exportGroupRef}>
        {sourceMode === 'kolmo' ? <KolmoWeaponMesh /> : <GlbWeaponMesh />}
      </group>
      <GripRigOverlay />
    </group>
  );
}

export function Viewport3D({ exportGroupRef }: { exportGroupRef: React.RefObject<THREE.Group | null> }) {
  const showGrid = useMeleeStore((s) => s.showGrid);
  const showAxes = useMeleeStore((s) => s.showAxes);
  const setActiveGizmo = useMeleeStore((s) => s.setActiveGizmo);
  const physicsActive = useMeleeStore((s) => s.params.kind === 'chainsaw' && s.workspaceMode === 'physics');
  const physicsResetKey = useMeleeStore((s) => s.physicsResetKey);

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [1.05, 0.6, 1.35], fov: 42, near: 0.01, far: 50 }}
      onPointerMissed={() => setActiveGizmo('none')}
      className="h-full w-full bg-zinc-950"
    >
      <color attach="background" args={['#050810']} />

      {/* Crisp 3-point studio lighting */}
      <ambientLight intensity={0.85} />
      <hemisphereLight args={['#dbeafe', '#334155', 0.75]} />
      <directionalLight position={[2.5, 4, 2.5]} intensity={2.2} castShadow />
      <directionalLight position={[-2.5, 1.5, -2]} intensity={0.75} color="#a5b4fc" />
      <directionalLight position={[0, -2, 2]} intensity={0.45} color="#fde68a" />

      {physicsActive ? (
        <Suspense fallback={null}>
          <ChainsawPhysicsYard key={physicsResetKey} />
        </Suspense>
      ) : (
        <WeaponStage exportGroupRef={exportGroupRef} />
      )}

      {!physicsActive && showGrid && (
        <Grid
          position={[0, -0.25, 0]}
          args={[4, 4]}
          cellSize={0.1}
          cellThickness={0.6}
          cellColor="#1a2540"
          sectionSize={0.5}
          sectionThickness={1}
          sectionColor="#273b5a"
          fadeDistance={6}
        />
      )}

      {!physicsActive && showAxes && <axesHelper args={[0.35]} />}

      <OrbitControls makeDefault target={physicsActive ? [0, 0.55, 0] : [0, 0.25, 0]} />
      <CameraRig physicsActive={physicsActive} />
    </Canvas>
  );
}
