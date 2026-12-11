# KINETIQ

KINETIQ is an interactive physics and particle playground. Launch particles, place forces, and explore how motion changes as you adjust the simulation. The app runs entirely in the browser using React, TypeScript, Vite, Tailwind CSS, and Canvas 2D.

## Run locally

Use Node.js 22.12 or newer and npm.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. In Windows PowerShell, use `npm.cmd` if the shell blocks `npm.ps1`.

```sh
npm test         # Run the physics and canvas math tests
npm run build    # Type-check and build to dist/
npm run preview  # Serve the production build locally
```

## Explore the chamber

- **Spawn and launch.** Click or tap to spawn a burst. Drag a stroke and release to launch particles along it. With the canvas focused, Space or Enter uses the active tool at the center of the view.
- **Apply forces.** Hold Attract or Repel, place gravity or magnetic sources, or use Explosion to scatter nearby particles. Use Select Particle to inspect radius, mass, and speed.
- **Move the view.** Use the zoom buttons or mouse wheel, and drag with the Pan tool. On touch screens, pinch to zoom and drag with two fingers to pan.
- **Tune the experiment.** Adjust gravity, drag, restitution, particle collisions, spawn parameters, and simulation speed. Pause to inspect the scene, clear all particles, or reset to the preset’s starting conditions.
- **Adjust rendering.** Toggle glow, trails, connections, velocity vectors, speed shading, collision flashes, grid, and field patterns independently. Use Auto, Eco, Balanced, or High to control rendering quality. On phones, open these controls from the floating toolbar’s Settings button.

## Experiments

| Preset | What to explore |
| --- | --- |
| Gravity Well | A cloud of particles orbiting a central gravity source |
| Particle Explosion | An outward burst that spreads, falls, and bounces |
| Solar System | Seven bodies on separate orbits around a central source |
| Magnetic Field | Oppositely charged particles deflecting through stylised fields |
| Swarm Behaviour | Flocking through separation, alignment, and cohesion |
| Zero Gravity | Free motion with adjustable drag and collisions |
| Fluid-like Behaviour | Short-range pressure and velocity smoothing as a fluid approximation |
| Chaos | Multiple force sources and collisions with a seeded starting state |

Resetting Chaos reproduces the same evolution at the same chamber size and timestep before further interaction.

## How it works

- [src/physics/](src/physics/) contains the particle model, force calculations, collision solver, and preset configurations. A spatial grid narrows neighbour searches.
- [src/canvas/](src/canvas/) owns the animation loop, camera, input, visual effects, and quality control. Physics advances at a fixed 120 Hz timestep independently of React. Auto quality adjusts rendering resolution, frame rate, and how many new particles can spawn while preserving existing particles.
- [src/App.tsx](src/App.tsx) and [src/styles.css](src/styles.css) define the desktop controls and mobile settings sheet.
- [tests/physics.test.ts](tests/physics.test.ts) covers motion, collisions, forces, presets, camera transforms, and quality limits.

Desktop browser checks passed in Edge, Firefox, and WebKit. Mobile touch was checked in Edge and WebKit emulation. Physical Android and iOS testing is pending.
