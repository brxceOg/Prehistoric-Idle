# Craghold

A mobile-first prehistoric settlement construction and survival-management game. Formerly Prehistoric Idle.

**Current milestone:** the construction foundation — seeded world generation, square-grid terrain, touch camera, building placement, and versioned local saves.

## Run locally

Serve this directory over HTTP (ES modules and the service worker require a local server), then open it in a modern browser.

Command: `python3 -m http.server 8000`

Visit `http://localhost:8000`.

## Controls

- One finger / mouse drag: pan the world.
- Two-finger pinch: zoom.
- Build: choose a structure, then tap an open grid location.
- Press `R` on a keyboard to rotate a selected footprint.
- Escape cancels placement.

## Project documents

- [Source of Truth](./SOURCE_OF_TRUTH.md)
- [Art Direction](./ART_DIRECTION.md)
- [Simulation and Interface Design](./SIMULATION_AND_INTERFACE_DESIGN.md)

The original JPEG sprite sheets remain untouched in the repository. `src/assets.js` loads and slices the supplied character, modular timber-wall, material-floor, and grass/earth terrain sheets at runtime, removes the magenta key, and provides crisp frames to the renderer. The 16 tiles from IMG_1662 are selected from each grass cell's neighboring terrain configuration. World generation uses layered smooth noise to create connected grass, dirt, stone, and mud regions, while keeping the starting clearing open. IMG_1659 continues to provide dirt, woven, plank, and stone surfaces. The current scene also draws the two idle character variants and modular wall pieces; working/gathering frames are prepared for later job animation. Static terrain is rasterized once into a world-sized cache, while camera movement redraws only the visible scene. Rendering is requested on input/state changes instead of running an unrestricted full-scene animation loop; idle character frames update at their own slower cadence.

## Platform direction

The first target is iPhone Safari. The app shell includes a web app manifest and offline cache foundation. A native iOS wrapper (for example, Capacitor) is a later packaging milestone after browser gameplay and persistence are stable.
