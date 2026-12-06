import { create } from 'zustand';
import * as THREE from 'three';
import { countObjectTriangles } from '../cad/geometryUtils';
import { enumerateMeshes, setPartVisibility, validateMeleeSiBounds } from '../import/assetTools';
import type {
  ActiveGizmoTarget,
  FingerPoints,
  GlbImportState,
  Handedness,
  HandGrip,
  KolmoParams,
  PreviewAction,
  SourceMode,
  Vec3,
  WorkspaceMode,
} from '../types/melee';

export interface MeleePreset {
  id: string;
  label: string;
  handedness: Handedness;
  params: KolmoParams;
}

const BASE_PARAMS: KolmoParams = {
  kind: 'short_sword',
  pommelStyle: 'disk',
  pommelSize: 0.03,
  gripLength: 0.17,
  gripRadius: 0.02,
  gripRibs: 6,
  gripSides: 12,
  guardStyle: 'cross',
  guardWidth: 0.14,
  guardHeight: 0.018,
  guardDepth: 0.035,
  bladeStyle: 'slab_broadsword',
  bladeLength: 0.62,
  bladeWidth: 0.065,
  bladeThickness: 0.016,
  bladeBevel: 0.014,
  bladeTaper: 0.42,
  bladeCurve: 0,
  tipLength: 0.11,
  bladeSegments: 6,
  shaftLength: 0.45,
  maceRadius: 0.105,
  spikeLength: 0.055,
  saberColor: '#55e6f5',
  saberIgnited: true,
  chainsawLinks: 30,
};

function preset(
  id: string,
  label: string,
  handedness: Handedness,
  kind: KolmoParams['kind'],
  overrides: Partial<KolmoParams> = {},
): MeleePreset {
  return { id, label, handedness, params: { ...BASE_PARAMS, kind, ...overrides } };
}

export const MELEE_PRESETS: MeleePreset[] = [
  preset('short_sword', 'Short Sword', '1H', 'short_sword'),
  preset('long_sword', 'Long Sword', '1H', 'long_sword', {
    gripLength: 0.22,
    bladeLength: 0.94,
    bladeWidth: 0.072,
    bladeSegments: 8,
    pommelStyle: 'ring',
  }),
  preset('heavy_sword', 'Heavy Two-Hander', '2H', 'heavy_sword', {
    gripLength: 0.32,
    gripRadius: 0.023,
    gripRibs: 9,
    guardWidth: 0.2,
    bladeLength: 1.24,
    bladeWidth: 0.115,
    bladeThickness: 0.024,
    bladeBevel: 0.025,
    bladeTaper: 0.72,
    bladeSegments: 8,
    pommelStyle: 'ring',
    pommelSize: 0.038,
  }),
  preset('scimitar', 'Curve Scimitar', '1H', 'scimitar', {
    bladeStyle: 'scimitar',
    bladeLength: 0.8,
    bladeWidth: 0.078,
    bladeThickness: 0.014,
    bladeCurve: 0.19,
    bladeTaper: 0.55,
    bladeSegments: 10,
    tipLength: 0.14,
  }),
  preset('dagger', 'Compact Dagger', '1H', 'dagger', {
    bladeStyle: 'dagger',
    gripLength: 0.125,
    gripRadius: 0.017,
    guardStyle: 'slab',
    guardWidth: 0.09,
    bladeLength: 0.29,
    bladeWidth: 0.042,
    bladeThickness: 0.012,
    bladeTaper: 0.25,
    tipLength: 0.085,
    bladeSegments: 5,
    pommelStyle: 'ball',
    pommelSize: 0.025,
  }),
  preset('spear', 'Long Spear', '2H', 'spear', {
    guardStyle: 'none',
    pommelStyle: 'disk',
    pommelSize: 0.018,
    gripLength: 0.25,
    gripRadius: 0.016,
    gripRibs: 5,
    shaftLength: 1.2,
    bladeLength: 0.28,
    bladeWidth: 0.085,
    bladeThickness: 0.018,
    bladeTaper: 0.3,
    bladeSegments: 4,
  }),
  preset('cane', 'Hook Cane', '1H', 'cane', {
    guardStyle: 'none',
    pommelStyle: 'none',
    gripLength: 0.15,
    gripRadius: 0.018,
    gripRibs: 0,
    bladeLength: 0.82,
    bladeCurve: 0.075,
  }),
  preset('crowbar', 'Wrecking Crowbar', '1H', 'crowbar', {
    bladeStyle: 'crowbar',
    guardStyle: 'none',
    pommelStyle: 'hook',
    pommelSize: 0.028,
    gripLength: 0.25,
    gripRadius: 0.016,
    gripRibs: 0,
    gripSides: 8,
    bladeLength: 0.46,
    bladeThickness: 0.018,
  }),
  preset('tire_iron', 'Tire Iron', '1H', 'tire_iron', {
    guardStyle: 'none',
    pommelStyle: 'none',
    gripLength: 0.2,
    gripRadius: 0.018,
    gripRibs: 3,
    gripSides: 8,
    bladeLength: 0.38,
  }),
  preset('mace', 'Twenty-Spike Mace', '1H', 'mace', {
    guardStyle: 'none',
    pommelStyle: 'disk',
    gripLength: 0.2,
    gripRadius: 0.021,
    gripRibs: 6,
    shaftLength: 0.36,
    maceRadius: 0.105,
    spikeLength: 0.06,
  }),
  preset('hatchet', 'Salvage Hatchet', '1H', 'hatchet', {
    bladeStyle: 'hatchet',
    guardStyle: 'none',
    gripLength: 0.24,
    gripRadius: 0.019,
    gripRibs: 4,
    shaftLength: 0.25,
    bladeLength: 0.16,
    bladeWidth: 0.14,
    bladeThickness: 0.026,
    bladeBevel: 0.02,
  }),
  preset('chainsaw', 'Jointed Chainsaw', '2H', 'chainsaw', {
    guardStyle: 'none',
    pommelStyle: 'none',
    gripLength: 0.18,
    gripRadius: 0.022,
    gripRibs: 5,
    bladeLength: 0.62,
    chainsawLinks: 30,
  }),
  preset('bright_saber', 'Bright Saber', '1H', 'bright_saber', {
    guardStyle: 'disk',
    guardWidth: 0.065,
    guardHeight: 0.025,
    guardDepth: 0.04,
    pommelStyle: 'none',
    gripLength: 0.24,
    gripRadius: 0.019,
    gripRibs: 8,
    bladeLength: 0.92,
    bladeWidth: 0.065,
    saberColor: '#55e6f5',
    saberIgnited: true,
  }),
];

export function defaultPrimaryHand(gripRadius = 0.02): HandGrip {
  const r = gripRadius;
  return {
    palm: [0, 0, -r],
    fingers: {
      thumb: [r * 0.9, 0.028, r * 0.6],
      index: [-r * 0.85, 0.026, r * 0.75],
      middle: [-r * 0.85, 0.008, r * 0.8],
      ring: [-r * 0.85, -0.01, r * 0.75],
      pinky: [-r * 0.85, -0.028, r * 0.65],
    },
  };
}

export function defaultOffHand(gripRadius = 0.02, yOffset = -0.1): HandGrip {
  const r = gripRadius;
  return {
    palm: [0, yOffset, -r],
    fingers: {
      thumb: [-r * 0.9, yOffset + 0.028, r * 0.6],
      index: [r * 0.85, yOffset + 0.026, r * 0.75],
      middle: [r * 0.85, yOffset + 0.008, r * 0.8],
      ring: [r * 0.85, yOffset - 0.01, r * 0.75],
      pinky: [r * 0.85, yOffset - 0.028, r * 0.65],
    },
  };
}

interface MeleeStore {
  weaponName: string;
  sourceMode: SourceMode;
  handedness: Handedness;
  params: KolmoParams;
  glb: GlbImportState;
  primaryHand: HandGrip;
  offHand: HandGrip;
  activeGizmo: ActiveGizmoTarget;
  showGrid: boolean;
  showAxes: boolean;
  showWireframe: boolean;
  turntable: boolean;
  glbScene: THREE.Group | null;
  triangleCount: number;
  decimateRatio: number;
  notice: string | null;
  workspaceMode: WorkspaceMode;
  previewAction: PreviewAction;
  swingTriggerSeq: number;
  showRangeDummy: boolean;
  siBoundsMessage: string;
  physicsPaused: boolean;
  throttle: number;
  physicsResetKey: number;
  physicsTelemetry: { speed: number; center: Vec3; links: number; hits?: number; damage?: number };
  setWeaponName: (name: string) => void;
  setSourceMode: (mode: SourceMode) => void;
  setHandedness: (handedness: Handedness) => void;
  updateParam: <K extends keyof KolmoParams>(key: K, value: KolmoParams[K]) => void;
  applyPreset: (presetId: string) => void;
  setGlbFile: (url: string | null, name: string | null) => void;
  updateGlb: (patch: Partial<GlbImportState>) => void;
  rotateGlbSnap: (axis: 0 | 1 | 2, deltaDeg: number) => void;
  setActiveGizmo: (target: ActiveGizmoTarget) => void;
  setPalmPos: (hand: 'primary' | 'offhand', pos: Vec3) => void;
  setFingerPos: (hand: 'primary' | 'offhand', finger: keyof FingerPoints, pos: Vec3) => void;
  resetGrips: () => void;
  toggleFlag: (flag: 'showGrid' | 'showAxes' | 'showWireframe' | 'turntable') => void;
  setGlbScene: (scene: THREE.Group, name: string) => void;
  toggleImportedPart: (id: string, key: 'visible' | 'removed' | 'isGrip') => void;
  setTriangleCount: (count: number) => void;
  setDecimateRatio: (ratio: number) => void;
  setNotice: (notice: string | null) => void;
  setWorkspaceMode: (mode: WorkspaceMode) => void;
  setPreviewAction: (action: PreviewAction) => void;
  triggerSwing: () => void;
  toggleRangeDummy: () => void;
  setSiBoundsMessage: (message: string) => void;
  setThrottle: (throttle: number) => void;
  togglePhysicsPaused: () => void;
  resetPhysics: () => void;
  setPhysicsTelemetry: (telemetry: { speed: number; center: Vec3; links: number; hits?: number; damage?: number }) => void;
}

function visibleTriangles(root: THREE.Object3D | null): number {
  if (!root) return 0;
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

const initialPreset = MELEE_PRESETS[1];

export const useMeleeStore = create<MeleeStore>((set) => ({
  weaponName: initialPreset.label,
  sourceMode: 'kolmo',
  handedness: initialPreset.handedness,
  params: { ...initialPreset.params },
  glb: {
    url: null,
    name: null,
    offset: [0, 0, 0],
    rotationDeg: [0, 0, 0],
    scale: 1,
    parts: [],
    originalTriangles: 0,
    status: '',
    error: null,
  },
  primaryHand: defaultPrimaryHand(initialPreset.params.gripRadius),
  offHand: defaultOffHand(initialPreset.params.gripRadius, -0.1),
  activeGizmo: 'none',
  showGrid: true,
  showAxes: true,
  showWireframe: false,
  turntable: false,
  glbScene: null,
  triangleCount: 0,
  decimateRatio: 0.5,
  notice: null,
  workspaceMode: 'cad',
  previewAction: 'idle',
  swingTriggerSeq: 0,
  showRangeDummy: true,
  siBoundsMessage: '',
  physicsPaused: false,
  throttle: 0.55,
  physicsResetKey: 0,
  physicsTelemetry: { speed: 0, center: [0, 0, 0], links: 0, hits: 0, damage: 0 },
  setWeaponName: (weaponName) => set({ weaponName }),
  setSourceMode: (sourceMode) => set({ sourceMode }),
  setHandedness: (handedness) => set({ handedness }),
  updateParam: (key, value) => set((state) => ({ params: { ...state.params, [key]: value } })),
  applyPreset: (presetId) => {
    const found = MELEE_PRESETS.find((entry) => entry.id === presetId);
    if (!found) return;
    set({
      weaponName: found.label,
      sourceMode: 'kolmo',
      workspaceMode: 'cad',
      handedness: found.handedness,
      params: { ...found.params },
      primaryHand: defaultPrimaryHand(found.params.gripRadius),
      offHand: found.params.kind === 'chainsaw'
        ? { ...defaultOffHand(found.params.gripRadius, 0.14), palm: [0, 0.14, 0.075] }
        : defaultOffHand(found.params.gripRadius, -Math.min(0.11, found.params.gripLength * 0.42)),
    });
  },
  setGlbFile: (url, name) => set((state) => ({
    sourceMode: url ? 'glb' : state.sourceMode,
    weaponName: name ? name.replace(/\.(glb|gltf)$/i, '') : state.weaponName,
    glb: {
      ...state.glb,
      url,
      name,
      offset: [0, 0, 0],
      rotationDeg: [0, 0, 0],
      scale: 1,
      parts: [],
      originalTriangles: 0,
      status: '',
      error: null,
    },
  })),
  updateGlb: (patch) => set((state) => ({ glb: { ...state.glb, ...patch } })),
  rotateGlbSnap: (axis, deltaDeg) => set((state) => {
    const next: Vec3 = [...state.glb.rotationDeg];
    next[axis] = (next[axis] + deltaDeg + 360) % 360;
    return { glb: { ...state.glb, rotationDeg: next } };
  }),
  setActiveGizmo: (activeGizmo) => set({ activeGizmo }),
  setPalmPos: (hand, pos) => set((state) => hand === 'primary'
    ? { primaryHand: { ...state.primaryHand, palm: pos } }
    : { offHand: { ...state.offHand, palm: pos } }),
  setFingerPos: (hand, finger, pos) => set((state) => hand === 'primary'
    ? { primaryHand: { ...state.primaryHand, fingers: { ...state.primaryHand.fingers, [finger]: pos } } }
    : { offHand: { ...state.offHand, fingers: { ...state.offHand.fingers, [finger]: pos } } }),
  resetGrips: () => set((state) => ({
    primaryHand: defaultPrimaryHand(state.params.gripRadius),
    offHand: defaultOffHand(state.params.gripRadius, -0.1),
  })),
  toggleFlag: (flag) => set((state) => ({ [flag]: !state[flag] })),
  setGlbScene: (glbScene, name) => {
    const parts = enumerateMeshes(glbScene);
    const siReport = validateMeleeSiBounds(glbScene, 0.15, 2.2);
    const normScale = !siReport.passed && siReport.lengthM > 0
      ? Number((0.9 / siReport.lengthM).toFixed(3))
      : 1;
    set({
      glbScene,
      sourceMode: 'glb',
      weaponName: name.replace(/\.(glb|gltf)$/i, ''),
      triangleCount: visibleTriangles(glbScene),
      siBoundsMessage: siReport.message,
      notice: null,
      glb: {
        url: null,
        name,
        offset: [0, 0, 0],
        rotationDeg: [0, 0, 0],
        scale: normScale,
        parts,
        originalTriangles: countObjectTriangles(glbScene),
        status: `${parts.length} mesh parts · ${siReport.message}${normScale !== 1 ? ` · auto-scaled ×${normScale}` : ''}`,
        error: null,
      },
    });
  },
  toggleImportedPart: (id, key) => set((state) => {
    const parts = state.glb.parts.map((part) => {
      if (part.id !== id) return part;
      const next = { ...part, [key]: !part[key] };
      if (key === 'removed') next.visible = next.removed ? false : true;
      if (key === 'isGrip') next.visible = next.isGrip ? false : !next.removed;
      if (key === 'visible' && (next.removed || next.isGrip)) next.visible = false;
      if (state.glbScene) setPartVisibility(state.glbScene, [id], next.visible);
      return next;
    });
    return {
      glb: { ...state.glb, parts },
      triangleCount: visibleTriangles(state.glbScene),
    };
  }),
  setTriangleCount: (triangleCount) => set({ triangleCount }),
  setDecimateRatio: (decimateRatio) => set({ decimateRatio }),
  setNotice: (notice) => set({ notice }),
  setWorkspaceMode: (workspaceMode) => set({ workspaceMode }),
  setPreviewAction: (previewAction) => set({ previewAction }),
  triggerSwing: () => set((state) => ({
    previewAction: 'swing',
    swingTriggerSeq: state.swingTriggerSeq + 1,
  })),
  toggleRangeDummy: () => set((state) => ({ showRangeDummy: !state.showRangeDummy })),
  setSiBoundsMessage: (siBoundsMessage) => set({ siBoundsMessage }),
  setThrottle: (throttle) => set({ throttle: THREE.MathUtils.clamp(throttle, 0, 1) }),
  togglePhysicsPaused: () => set((state) => ({ physicsPaused: !state.physicsPaused })),
  resetPhysics: () => set((state) => ({ physicsResetKey: state.physicsResetKey + 1, physicsPaused: false })),
  setPhysicsTelemetry: (physicsTelemetry) => set({ physicsTelemetry }),
}));
