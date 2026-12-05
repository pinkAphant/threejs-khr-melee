import { createRef, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  CuboidCollider,
  Physics,
  RigidBody,
  useBeforePhysicsStep,
  useRevoluteJoint,
  type RapierRigidBody,
} from '@react-three/rapier';
import { useMeleeStore } from '../store/useMeleeStore';
import { buildMeleeWeapon } from '../cad/buildMeleeWeapon';
import { disposeObjectTree } from '../cad/geometryUtils';
import { getChainDriveTangent, getChainGuideCorrection, getChainServoMotion, sampleChainPath } from '../physics/chainPath';

const BAR_RADIUS = 0.047;
const STAGE_Y = 0.35;
type BodyRef = React.RefObject<RapierRigidBody | null>;

function ChainJoint({ bodyA, bodyB, length }: { bodyA: BodyRef; bodyB: BodyRef; length: number }) {
  // R3R 2.2 types predate React 19's nullable RefObject; the hook handles null at runtime.
  useRevoluteJoint(bodyA as React.RefObject<RapierRigidBody>, bodyB as React.RefObject<RapierRigidBody>, [
    [0, length * 0.5, 0],
    [0, -length * 0.5, 0],
    [1, 0, 0],
  ]);
  return null;
}

function ChainDrive({ bodies, straightLength, centerY }: { bodies: BodyRef[]; straightLength: number; centerY: number }) {
  const throttle = useMeleeStore((state) => state.throttle);
  const telemetryStep = useRef(0);
  useBeforePhysicsStep(() => {
    let averageY = 0;
    let averageZ = 0;
    let speedTotal = 0;
    let count = 0;

    for (const ref of bodies) {
      const body = ref.current;
      if (!body) continue;
      const position = body.translation();
      const relative: [number, number, number] = [0, position.y - centerY, position.z];
      const velocity = body.linvel();
      const tangent = getChainDriveTangent(relative, straightLength, BAR_RADIUS);
      const tangentSpeed = velocity.y * tangent[1] + velocity.z * tangent[2];
      const servo = getChainServoMotion(relative, throttle * 1.2, straightLength, BAR_RADIUS);
      const guide = getChainGuideCorrection(relative, [0, velocity.y, velocity.z], straightLength, BAR_RADIUS);
      body.setLinvel({
        x: 0,
        y: servo.linear[1] + guide[1] * 8,
        z: servo.linear[2] + guide[2] * 8,
      }, true);
      body.setAngvel({ x: servo.angularX, y: 0, z: 0 }, true);
      averageY += position.y;
      averageZ += position.z;
      speedTotal += Math.abs(tangentSpeed);
      count++;
    }
    if (!count) return;
    telemetryStep.current++;
    if (telemetryStep.current % 15 === 0) {
      useMeleeStore.getState().setPhysicsTelemetry({
        speed: speedTotal / count,
        center: [0, averageY / count, averageZ / count],
        links: count,
      });
    }
  });
  return null;
}

function JointedChain({ straightLength, centerY }: { straightLength: number; centerY: number }) {
  const linkCount = useMeleeStore((state) => state.params.chainsawLinks);
  const samples = useMemo(() => sampleChainPath(linkCount, straightLength, BAR_RADIUS), [linkCount, straightLength]);
  const bodies = useMemo(() => samples.map(() => createRef<RapierRigidBody>()), [samples]);
  const pitch = samples[0]?.pitch ?? 0.04;

  return (
    <>
      {samples.map((sample, index) => (
        <RigidBody
          key={index}
          ref={bodies[index]}
          colliders={false}
          position={[0, centerY + sample.position[1], sample.position[2]]}
          rotation={[sample.angleX, 0, 0]}
          enabledTranslations={[false, true, true]}
          enabledRotations={[true, false, false]}
          linearDamping={0.65}
          angularDamping={1.2}
          additionalSolverIterations={4}
          ccd
        >
          <CuboidCollider args={[0.021, Math.min(0.02, pitch * 0.32), 0.006]} mass={0.025} friction={0.35} restitution={0.03} />
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.042, Math.min(0.04, pitch * 0.68), 0.012]} />
            <meshStandardMaterial color={index % 2 ? '#aab6c3' : '#64748b'} metalness={0.85} roughness={0.32} flatShading />
          </mesh>
          {index % 2 === 0 && <mesh position={[0, 0, 0.015]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <coneGeometry args={[0.011, 0.025, 3]} />
            <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.38} flatShading />
          </mesh>}
        </RigidBody>
      ))}
      {samples.map((sample, index) => {
        const next = samples[(index + 1) % samples.length];
        const length = Math.hypot(...next.position.map((value, axis) => value - sample.position[axis]));
        return <ChainJoint key={`joint-${index}`} bodyA={bodies[index]} bodyB={bodies[(index + 1) % samples.length]} length={length} />;
      })}
      <ChainDrive bodies={bodies} straightLength={straightLength} centerY={centerY} />
    </>
  );
}

function TestBlocks() {
  const blocks = useMemo(() => [
    { position: [0.02, 1.35, 0.25] as [number, number, number], size: [0.09, 0.09, 0.09] as [number, number, number], color: '#d59a27' },
    { position: [-0.03, 1.48, 0.34] as [number, number, number], size: [0.07, 0.12, 0.07] as [number, number, number], color: '#22d3ee' },
    { position: [0.04, 1.28, -0.23] as [number, number, number], size: [0.11, 0.07, 0.08] as [number, number, number], color: '#94a3b8' },
    { position: [0.28, 0.15, 0.18] as [number, number, number], size: [0.12, 0.12, 0.12] as [number, number, number], color: '#475569' },
  ], []);
  return (
    <>
      {blocks.map((block, index) => <RigidBody key={index} colliders="cuboid" position={block.position} rotation={[0.1 * index, 0.2 * index, 0.08 * index]} linearDamping={0.2} angularDamping={0.25}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={block.size} />
          <meshStandardMaterial color={block.color} roughness={0.65} metalness={0.12} flatShading />
        </mesh>
      </RigidBody>)}
    </>
  );
}

export function ChainsawPhysicsYard() {
  const params = useMeleeStore((state) => state.params);
  const primaryHand = useMeleeStore((state) => state.primaryHand);
  const offHand = useMeleeStore((state) => state.offHand);
  const paused = useMeleeStore((state) => state.physicsPaused);
  const barLength = THREE.MathUtils.clamp(params.bladeLength, 0.3, 1);
  const bladeBase = params.gripLength * 0.5;
  const barBase = bladeBase + 0.12;
  const localCenterY = barBase + barLength * 0.5;
  const centerY = STAGE_Y + localCenterY;
  const model = useMemo(() => {
    const built = buildMeleeWeapon(params, primaryHand, offHand);
    const chain = built.getObjectByName('Chain_Links');
    if (chain) {
      built.remove(chain);
      disposeObjectTree(chain);
    }
    for (const child of [...built.children]) {
      if (child.name.startsWith('IK_')) built.remove(child);
    }
    return built;
  }, [params]);

  useEffect(() => () => disposeObjectTree(model), [model]);

  return (
    <Physics paused={paused} gravity={[0, -9.81, 0]} timeStep={1 / 60} numSolverIterations={8}>
      <RigidBody type="fixed" colliders={false} position={[0, STAGE_Y, 0]}>
        <primitive object={model} />
        <CuboidCollider args={[0.065, 0.08, 0.095]} position={[0, bladeBase + 0.075, 0]} friction={0.65} />
        <CuboidCollider args={[0.013, barLength * 0.5, 0.034]} position={[0, localCenterY, 0]} friction={0.25} />
      </RigidBody>

      <JointedChain straightLength={barLength} centerY={centerY} />
      <TestBlocks />

      <RigidBody type="fixed" colliders={false} position={[0, -0.28, 0]}>
        <CuboidCollider args={[1.5, 0.04, 1.5]} friction={0.75} restitution={0.08} />
        <mesh receiveShadow>
          <boxGeometry args={[3, 0.08, 3]} />
          <meshStandardMaterial color="#0c1220" roughness={0.9} metalness={0.05} />
        </mesh>
        <gridHelper args={[3, 30, '#22d3ee', '#1a2540']} position={[0, 0.041, 0]} />
      </RigidBody>
    </Physics>
  );
}
