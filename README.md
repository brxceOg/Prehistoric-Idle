# Prehistoric Idle

A mobile-first prehistoric settlement construction and survival-management game.

**Current milestone:** the construction foundation — seeded world generation, square-grid terrain, touch camera, building placement, and versioned local saves.

## Run locally

Serve this directory over HTTP (ES modules and the service worker require a local server), then open it in a modern browser.

Command: \`python3 -m http.server 8000\`

Visit \`http://localhost:8000\`.

## Controls

- One finger / mouse drag: pan the world.
- Two-finger pinch: zoom.
- Build: choose a structure, then tap an open grid location.
- Press \`R\` on a keyboard to rotate a selected footprint.
- Escape cancels placement.

## Project documents

- [Source of Truth](./SOURCE_OF_TRUTH.md)
- [Art Direction](./ART_DIRECTION.md)
- [Simulation and Interface Design](./SIMULATION_AND_INTERFACE_DESIGN.md)

The original JPEG sprite sheets are preserved as source artwork. Runtime asset slicing is deferred until their frame boundaries and transparency treatment have been inspected.

## Platform direction

The first target is iPhone Safari. The app shell includes a web app manifest and offline cache foundation. A native iOS wrapper (for example, Capacitor) is a later packaging milestone after browser gameplay and persistence are stable.
