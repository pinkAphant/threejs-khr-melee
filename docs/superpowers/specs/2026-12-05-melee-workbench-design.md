# KHR Melee Workbench Design

## Purpose

Finish the existing React Three Fiber melee workbench as a brandless, low-poly parametric weapon maker, static GLB import gate, palm/finger attachment editor, and interactive chainsaw physics lab. Preserve the useful existing store, viewport, grip gizmos, and export flow.

## Coordinate and attachment contract

- Units are meters.
- The primary palm socket is the local origin.
- `+Y` points toward the tip or working end; `-Y` points down the grip.
- `+Z` is the cutting-edge or forward-bias direction; blade flats face `±X`.
- A scimitar therefore curves toward `+Z` while its tip remains biased toward `+Y`.
- Export named `IK_Palm_Primary`, `IK_Palm_Secondary`, and ten finger contact nodes. Keep visible gizmos outside the exported mesh hierarchy.
- The launcher convention remains `+Z` muzzle forward in the armory project; melee does not silently adopt that different convention.

## Architecture

Keep Zustand for UI state and split geometry and asset operations into pure or mostly pure TypeScript modules:

- `cad/kolmoMelee.ts`: shared blade, shaft, guard, grip, pommel, spearhead, crowbar, tire-iron, mace, saber, and chainsaw geometry builders.
- `cad/buildMeleeWeapon.ts`: assembles named, editable `THREE.Group` parts and attachment sockets from parameters.
- `import/assetTools.ts`: scene traversal, statistics, connected-part metadata, visibility/removal, selected grip replacement, degenerate-face cleanup, and simplification.
- `physics/chainPath.ts`: deterministic capsule-loop sampling used to initialize chain links and calculate drive directions.
- React components: rendering, controls, gizmos, import UI, and the physics yard. Components do not contain geometry algorithms.

## Parametric catalog

Provide presets for scimitar, short sword, long sword, two-handed heavy sword, spear, cane, crowbar, tire iron, mace, chainsaw, and Bright Saber. Retain dagger and hatchet as existing bonus presets.

Shared controls cover grip length, grip radius, 5–20 radial grip sides, wrap ribs, guard dimensions, working-end length/width/thickness, curve, taper, and blade segments. Archetype builders use only relevant controls. The mace uses a 20-face icosahedral core and one triangular pyramid spike per face. The Bright Saber uses a low-sided emissive core, additive outer glow, and a real point light with an ignition control. The chainsaw has a named chassis, guide bar, two grips, sprockets, and repeated medium-low-poly chain links.

## Import gate and mesh cleanup

Accept static `.glb` and self-contained `.gltf` files. Report mesh and triangle counts and enumerate mesh parts. Each part can be hidden, removed, or marked as the imported grip. Replacing the grip hides/removes the selected original parts and installs the current parametric grip at the palm origin.

Provide a simplification ratio and apply simplification to a clone, preserving the original scene for restore. Skip unsupported skinned meshes with a visible warning. Remove zero-area triangles after simplification and recompute normals/bounds. Show success or error status in the import panel rather than only logging to the console. Apply orientation, scale, and offset through the existing root transform.

## Chainsaw physics yard

When the chainsaw preset is active, offer a physics-yard mode alongside the CAD stage. Use Rapier dynamic rigid bodies for individual chain links, revolute joints between neighboring links including loop closure, fixed chassis/guide-bar colliders, and dynamic test blocks. A velocity servo applies tangential linear velocity and sprocket angular velocity to dynamic links, with radial guide-rail damping, so chain motion is solved by Rapier rather than played back as a texture or transform animation. Keep the chassis fixed for a stable bench test. Include pause, throttle, and reset controls plus a clear explanation that this is a velocity-servo jointed-chain model with live link-speed and center telemetry.

Export the chainsaw CAD assembly in its deterministic rest pose. Physics bodies are a preview/runtime concern and are not claimed to be a complete `KHR_physics_rigid_bodies` export.

## UI and rendering

Retain the dense engineering-workbench layout: central viewport, right control dock, compact preset grid, contextual controls, and bottom export actions. Add a triangle-count badge, import status, part list, and physics controls without hiding the axis contract. Use flat-shaded PBR materials, restrained retro-console-era color accents, studio lighting, and accessible labeled controls.

## Error handling and resource lifecycle

Validate numeric parameters at geometry boundaries. Reject empty or invalid imports with readable errors. Revoke obsolete object URLs if any are used, dispose replaced geometries and textures, and remove Rapier bodies/joints through component lifecycle cleanup. Simplification never mutates the saved original. Removing an imported part is reversible until a new file is loaded.

## Verification

- TypeScript strict check and production Vite build must pass.
- Unit tests cover coordinate bounds, preset finiteness, mace face/spike counts, capsule-loop sampling, grip-socket export metadata, degenerate-triangle cleanup, and simplification/statistics behavior.
- Browser verification covers preset switching, grip-side slider, saber ignition, import/decimate controls, palm/finger dragging, GLB/JSON export, chainsaw throttle/reset, and responsive layout.
- The development server used for verification is stopped before delivery; Kimi Work owns the persistent preview lifecycle.
