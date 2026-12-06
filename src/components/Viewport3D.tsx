import { lazy, Suspense, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bvh, Grid, OrbitControls } from '@react-three/drei';
import { easing } from 'maath';
import { useMeleeStore } from '../store/useMeleeStore';
import { getWeaponFrame } from '../cad/frame';
import { KolmoWeaponMesh } from './KolmoWeaponMesh';
import { GlbWeaponMesh } from './GlbWeaponMesh';
import { GripRigOverlay } from './GripRigOverlay';

const ChainsawPhysicsYard = lazy(() => import('./ChainsawPhysicsYard').then((module) => ({ default: module.ChainsawPhysicsYard })));

function CameraRig({
  physicsActive,
  orbitDraggingRef,
}: {
  physicsActive: boolean;
  orbitDraggingRef: React.RefObject<boolean>;
}) {
  const params = useMeleeStore((state) => state.params);
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls) as { target: THREE.Vector3; update: () => void } | null;
  const targetCamPosRef = useRef(new THREE.Vector3(1.05, 0.6, 1.35));
  const targetFocusRef = useRef(new THREE.Vector3(0, 0.25, 0));
  const transitioningRef = useRef(false);

  useEffect(() => {
    const frame = getWeaponFrame(params);
    const centerY = physicsActive ? 0.55 : frame.centerY;
    const distance = physicsActive ? 1.8 : frame.distance;
    targetCamPosRef.current.set(distance * 0.72, centerY + 0.28, distance);
    targetFocusRef.current.set(0, centerY, 0);
    transitioningRef.current = true;
  }, [params, physicsActive]);

  useFrame((_, rawDelta) => {
    if (!transitioningRef.current || orbitDraggingRef.current) {
      if (orbitDraggingRef.current) transitioningRef.current = false;
      return;
    }
    const dt = Math.min(rawDelta, 0.05);
    easing.damp3(camera.position, targetCamPosRef.current, 0.14, dt);
    if (controls) {
      easing.damp3(controls.target, targetFocusRef.current, 0.14, dt);
      controls.update();
    }
    if (
      camera.position.distanceTo(targetCamPosRef.current) < 0.002 &&
      (!controls || controls.target.distanceTo(targetFocusRef.current) < 0.002)
    ) {
      transitioningRef.current = false;
    }
  });
  return null;
}

const _swingTargetRot = new THREE.Euler();
const _swingTargetPos = new THREE.Vector3();

function WeaponStage({ exportGroupRef }: { exportGroupRef: React.RefObject<THREE.Group | null> }) {
  const sourceMode = useMeleeStore((s) => s.sourceMode);
  const showRangeDummy = useMeleeStore((s) => s.showRangeDummy);
  const stageRef = useRef<THREE.Group>(null);
  const swingPivotRef = useRef<THREE.Group>(null);
  const dummyPivotRef = useRef<THREE.Group>(null);
  const dummyCoreMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const lastSwingSeqRef = useRef(0);
  const swingActiveRef = useRef(false);
  const swingClockRef = useRef(0);
  const swingHitFiredRef = useRef(false);
  const hitstopRef = useRef(0);
  const dummyTiltRef = useRef(0);
  const dummyFlashRef = useRef(0);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const state = useMeleeStore.getState();

    if (state.turntable && stageRef.current) {
      stageRef.current.rotation.y += dt * 0.65;
    }

    if (state.swingTriggerSeq !== lastSwingSeqRef.current) {
      lastSwingSeqRef.current = state.swingTriggerSeq;
      swingActiveRef.current = true;
      swingClockRef.current = 0;
      swingHitFiredRef.current = false;
    }

    if (hitstopRef.current > 0) {
      hitstopRef.current = Math.max(0, hitstopRef.current - dt);
    } else if (swingPivotRef.current) {
      let smoothTime = 0.09;
      if (swingActiveRef.current) {
        swingClockRef.current += dt;
        const t = swingClockRef.current;
        if (t < 0.14) {
          _swingTargetRot.set(-0.55, 0.35, 0.45);
          _swingTargetPos.set(-0.08, 0.08, -0.1);
          smoothTime = 0.055;
        } else if (t < 0.38) {
          _swingTargetRot.set(1.18, -0.32, -0.68);
          _swingTargetPos.set(0.04, -0.02, 0.24);
          smoothTime = 0.038;
          if (t >= 0.22 && state.showRangeDummy && !swingHitFiredRef.current) {
            swingHitFiredRef.current = true;
            hitstopRef.current = 0.065;
            dummyTiltRef.current = 0.46;
            dummyFlashRef.current = 1.0;
          }
        } else {
          swingActiveRef.current = false;
          _swingTargetRot.set(0, 0, 0);
          _swingTargetPos.set(0, 0, 0);
        }
      } else if (state.previewAction === 'parry') {
        _swingTargetRot.set(0.32, 0.46, -0.76);
        _swingTargetPos.set(-0.08, 0.05, 0.14);
        smoothTime = 0.085;
      } else {
        _swingTargetRot.set(0, 0, 0);
        _swingTargetPos.set(0, 0, 0);
        smoothTime = 0.11;
      }

      easing.dampE(swingPivotRef.current.rotation, _swingTargetRot, smoothTime, dt);
      easing.damp3(swingPivotRef.current.position, _swingTargetPos, smoothTime, dt);
    }

    easing.damp(dummyTiltRef, 'current', 0, 0.16, dt);
    easing.damp(dummyFlashRef, 'current', 0, 0.12, dt);
    if (dummyPivotRef.current) {
      dummyPivotRef.current.rotation.x = dummyTiltRef.current;
    }
    if (dummyCoreMatRef.current) {
      dummyCoreMatRef.current.emissiveIntensity = dummyFlashRef.current * 1.4;
    }
  });

  return (
    <Bvh firstHitOnly>
      <group ref={stageRef}>
        <group ref={swingPivotRef}>
          <group ref={exportGroupRef}>
            {sourceMode === 'kolmo' ? <KolmoWeaponMesh /> : <GlbWeaponMesh />}
          </group>
          <GripRigOverlay />
        </group>

        {showRangeDummy && (
          <group name="Melee_Range_Dummy" position={[0, -0.25, 0.46]}>
            <mesh position={[0, 0.015, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.14, 0.16, 0.03, 12]} />
              <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.45} flatShading />
            </mesh>
            <group ref={dummyPivotRef} position={[0, 0.03, 0]}>
              <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[0.025, 0.03, 0.44, 8]} />
                <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.35} flatShading />
              </mesh>
              <mesh position={[0, 0.52, 0]} castShadow receiveShadow>
                <boxGeometry args={[0.2, 0.34, 0.11]} />
                <meshStandardMaterial
                  ref={dummyCoreMatRef}
                  color="#334155"
                  emissive="#38bdf8"
                  emissiveIntensity={0}
                  metalness={0.25}
                  roughness={0.65}
                  flatShading
                />
              </mesh>
            </group>
          </group>
        )}
      </group>
    </Bvh>
  );
}

export function Viewport3D({ exportGroupRef }: { exportGroupRef: React.RefObject<THREE.Group | null> }) {
  const showGrid = useMeleeStore((s) => s.showGrid);
  const showAxes = useMeleeStore((s) => s.showAxes);
  const setActiveGizmo = useMeleeStore((s) => s.setActiveGizmo);
  const physicsActive = useMeleeStore((s) => s.params.kind === 'chainsaw' && s.workspaceMode === 'physics');
  const physicsResetKey = useMeleeStore((s) => s.physicsResetKey);
  const orbitDraggingRef = useRef(false);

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

      <OrbitControls
        makeDefault
        target={physicsActive ? [0, 0.55, 0] : [0, 0.25, 0]}
        onStart={() => {
          orbitDraggingRef.current = true;
        }}
        onEnd={() => {
          orbitDraggingRef.current = false;
        }}
      />
      <CameraRig physicsActive={physicsActive} orbitDraggingRef={orbitDraggingRef} />
    </Canvas>
  );
}
