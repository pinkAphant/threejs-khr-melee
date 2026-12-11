# `threejs-khr-melee`

Procedural Kolmogorov melee CAD, `.glb` Franken-sword guillotine importer, and 1H/2H `IK_Pinky_*` grip & Rapier FPS smash lab for Three.js / React Three Fiber.

## Features

- **13 Watertight Melee Presets (`src/cad/`)** — Positive signed volume, flush tang collars, polyhedral principal inertia, `FrontSide` solid materials, and canonical `IK_Pinky_*` 1H/2H grip sockets in `[1, 1, 1]` SI metres (`+Y` up, `+Z` forward).
- **Franken-Sword `.glb` Guillotine Importer (`src/import/`)** — Inspects arbitrary imported blade `.glb`s, snaps longest axis to `+Y`, non-destructively clips below hilt `Y`, attaches procedural replacement grips/guards + `IK_Pinky_*` sockets, and exports `@khr3/core`-valid `KHR_physics_rigid_bodies` `.glb`s.
- **FPS Smash Arena (`src/components/FpsSmashArena.tsx`, `src/physics/`)** — Stock `@pinkaphant/ecctrl@2.0.4-beta.14` (`<Physics timeStep="vary">`, `useFrame` Rapier stepping), swing-window contact solver, spinning chainsaw link cutter, and destructible physics props.

## Scripts

```bash
npm install
npm run dev     # Start workbench on http://localhost:3002
npm run lint    # TypeScript strict check (tsc --noEmit)
npm test        # Run CAD, inertia, guillotine, and KHR export tests
npm run build   # Production Vite bundle
```
