# KHR Melee Workbench Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the parametric low-poly melee maker, import cleanup gate, attachment exporter, Bright Saber, and jointed-chain physics yard.

**Architecture:** Pure Three.js geometry and import modules sit below a small Zustand UI store. React Three Fiber renders named assembly groups and sockets; React Three Rapier owns only the interactive chainsaw preview.

**Tech Stack:** React 19, TypeScript, Three.js 0.184, React Three Fiber 9, Drei 10, Zustand 5, Rapier/`@react-three/rapier`, Vite 8, `tsx --test`.

## Global Constraints

- Units are meters; primary palm is origin; `+Y` tip/working end, `-Y` grip, `+Z` edge/forward bias, flats `±X`.
- Keep the visual style brandless and medium-low poly; grip radial sides are adjustable from 5 through 20.
- Never claim that runtime Rapier preview is a complete `KHR_physics_rigid_bodies` export.
- The project is not a Git repository: use test/build checkpoints and do not run Git mutations.
- Stop temporary development servers before delivery.

---

### Task 1: Parametric geometry, presets, and attachment sockets

**Files:**
- Modify: `src/types/melee.ts`
- Create: `src/cad/geometryUtils.ts`
- Modify: `src/cad/kolmoMelee.ts`
- Create: `src/cad/buildMeleeWeapon.ts`
- Replace: `src/store/useMeleeStore.ts`
- Test: `src/cad/kolmoMelee.test.ts`

**Interfaces:**
- Produces: `WeaponKind`, `KolmoParams`, `MELEE_PRESETS`, `buildMeleeWeapon(params, primaryHand, offHand): THREE.Group`, `countObjectTriangles(root): number`.
- Every preset produces finite vertex coordinates and named `IK_Palm_Primary` / finger sockets.

- [ ] **Step 1: Write failing geometry tests**

Use Node tests that iterate `MELEE_PRESETS`, call `buildMeleeWeapon`, traverse meshes, assert all position values are finite, assert the primary socket exists, and assert the mace spike group has 20 children. Add a capsule-blade test for saber and a `gripSides = 12` radial-count assertion.

- [ ] **Step 2: Run tests and verify the missing builder failure**

Run: `npm test`
Expected: failure because `buildMeleeWeapon` and the expanded catalog do not exist.

- [ ] **Step 3: Implement focused geometry helpers**

Implement indexed/non-indexed triangle counting, profile-ring construction, mesh creation, and disposal-safe geometry helpers. Build sword/dagger/scimitar blades with the existing `+Y/+Z` contract; shafts and canes from low-sided cylinders; spearheads from a diamond section; crowbar/tire iron from faceted ring sweeps; mace from `IcosahedronGeometry(radius, 0)` plus one triangular pyramid per face; saber from 12-sided cylinders; chainsaw from named chassis/bar/grip/sprocket/link groups.

- [ ] **Step 4: Add complete presets and named sockets**

Define defaults with 12-sided grips and per-preset 1H/2H values. `buildMeleeWeapon` creates separate `Grip`, `Guard`, `Head`, `Pommel`, and optional `Chain` groups plus `Object3D` sockets copied from both `HandGrip` records. Use names `IK_Palm_Primary`, `IK_Palm_Secondary`, `IK_Index_Primary`, `IK_Thumb_Primary`, and equivalent secondary/finger names.

- [ ] **Step 5: Run geometry tests and strict checking**

Run: `npm test && npm run lint`
Expected: all geometry tests pass and TypeScript reports no errors.

### Task 2: Import statistics, part editing, cleanup, and decimation

**Files:**
- Create: `src/import/assetTools.ts`
- Test: `src/import/assetTools.test.ts`
- Modify: `src/types/melee.ts`

**Interfaces:**
- Produces: `enumerateMeshes(root): ImportedPart[]`, `cleanDegenerateTriangles(geometry): THREE.BufferGeometry`, `simplifyStaticScene(root, ratio): SimplifyReport`, `restoreOriginalScene(root): void`, `setPartVisibility(root, ids, visible): void`.

- [ ] **Step 1: Write failing import-tool tests**

Construct a geometry with one valid and one zero-area triangle and assert cleanup leaves one triangle. Build nested meshes and assert stable part IDs and triangle totals. Assert unsupported skinned meshes are reported and original geometry can be restored.

- [ ] **Step 2: Run tests to verify failure**

Run: `npm test`
Expected: failure because `assetTools.ts` does not exist.

- [ ] **Step 3: Implement non-destructive asset tools**

Store original geometry in `mesh.userData.khrOriginalGeometry`; clone before simplification with Three's `SimplifyModifier`, remove degenerate triangles, recompute normals and bounds, and dispose replaced clones only. Enumerate meshes deterministically with IDs such as `part_0`, display names, visibility, tri counts, and bounding-box sizes. Mark `SkinnedMesh` entries unsupported rather than destroying their skin data.

- [ ] **Step 4: Run import tests**

Run: `npm test`
Expected: cleanup, enumeration, unsupported-mesh reporting, simplification, and restore tests pass.

### Task 3: Workbench UI, import gate, rendering, and exports

**Files:**
- Replace: `src/components/KolmoWeaponMesh.tsx`
- Replace: `src/components/GlbWeaponMesh.tsx`
- Modify: `src/components/GripRigOverlay.tsx`
- Replace: `src/components/ControlPanel.tsx`
- Modify: `src/components/Viewport3D.tsx`
- Modify: `src/App.tsx`
- Modify: `src/index.css`
- Modify: `src/main.tsx`

**Interfaces:**
- Consumes: Tasks 1–2 builders and asset tools.
- Produces: working preset/slider/import/part/decimate/grip/export controls and a live triangle badge.

- [ ] **Step 1: Render procedural assemblies and imported scenes**

Use `useMemo` for procedural builds and dispose obsolete geometry/material resources in effect cleanup. Load user files through `GLTFLoader.parseAsync`, surface readable failures, retain the original scene, and apply root orientation/scale/offset. Install the parametric replacement grip when imported parts are tagged as grips.

- [ ] **Step 2: Build the compact control dock**

Add all presets, relevant sliders, 5–20 grip sides, ignition, import status, part visibility/removal/grip actions, simplification ratio/apply/restore, and current/original triangle counts. Keep palm/finger controls and 1H/2H selection accessible by label and keyboard.

- [ ] **Step 3: Export the current assembly and manifest**

Export only visible mesh parts plus named sockets. Keep manifest convention `khr-melee/v1`, include source parameters and handedness, and sanitize download filenames. Show export errors in the dock.

- [ ] **Step 4: Verify typecheck and production build**

Run: `npm run lint && npm run build`
Expected: strict TypeScript and Vite production build both pass.

### Task 4: Jointed chainsaw physics yard

**Files:**
- Create: `src/physics/chainPath.ts`
- Test: `src/physics/chainPath.test.ts`
- Create: `src/components/ChainsawPhysicsYard.tsx`
- Modify: `src/components/Viewport3D.tsx`
- Modify: `src/components/ControlPanel.tsx`
- Modify: `package.json`

**Interfaces:**
- Produces: `sampleChainPath(count, straightLength, radius): ChainSample[]`, where each sample contains `position: Vec3`, `tangent: Vec3`, and `angleX: number`.
- Consumes: the chainsaw preset and Rapier physics dependencies.

- [ ] **Step 1: Write failing path tests**

Assert exact sample count, finite positions/tangents, approximately unit tangents, closure between last and first samples, and mirror symmetry across the bar center.

- [ ] **Step 2: Implement capsule-loop sampling**

Sample two straight segments and two semicircles by equal arc length. Return positions in the `YZ` plane and rotations about `X`; normalize every tangent and use a stable tangent at joins.

- [ ] **Step 3: Add Rapier rigid links and collidable props**

Create dynamic cuboid links constrained to `X` rotation, revolute joints between every neighbor including closure, fixed chassis/bar colliders, and dynamic blocks. Apply throttle-controlled tangential velocity and sprocket angular velocity with radial guide damping. Add pause, throttle, reset, and live speed/center telemetry. Keep the CAD assembly/export independent of runtime bodies.

- [ ] **Step 4: Verify path tests, typecheck, and build**

Run: `npm test && npm run lint && npm run build`
Expected: all checks pass.

### Task 5: End-to-end verification and delivery

**Files:**
- Modify only files with defects discovered during verification.

- [ ] **Step 1: Run the complete automated gate**

Run: `npm test && npm run lint && npm run build`
Expected: all tests pass, strict TypeScript passes, and Vite emits a production bundle.

- [ ] **Step 2: Exercise browser workflows**

Start a bounded Vite server and verify every preset, 5/12/20-sided grips, saber ignition/light color, import error state, part tagging/removal, simplification/restore, gizmo dragging, GLB/JSON downloads, and chainsaw throttle/pause/reset. Check a narrow viewport for usable scrolling and controls.

- [ ] **Step 3: Stop verification processes and inspect final files**

Stop the Vite server and confirm no Node/Vite descendant remains. Confirm the project root is `/Users/nate/Documents/GitHub/threejs-khr-melee` and deliver its preview card.
