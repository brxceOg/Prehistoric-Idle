# CRAGHOLD Performance Standard

**Priority:** Permanent top-level priority and release requirement  
**Primary target:** iPhone Safari; desktop remains supported where practical

CRAGHOLD should feel immediate and consistently smooth. Performance is part of the core game experience, not optional polish. A literal promise of zero dropped frames on every device is not technically possible, but avoidable lag, long main-thread stalls, and performance regressions are defects that must be addressed before a feature is considered complete.

## Non-negotiable rules

- Aim for a stable 60 FPS presentation on supported devices, with responsive pan, pinch, selection, and placement.
- Keep simulation cadence independent from render cadence. AI, pathfinding, needs, and job assignment must not run more often than gameplay requires.
- Keep camera presentation and sprite animation responsive without making every subsystem run at display refresh rate.
- Cache static terrain, immutable artwork composites, and derived data. Never rebuild static layers during ordinary camera movement.
- Cull off-screen world objects before drawing or processing them.
- Keep dynamic lighting independent from simulation, cached, and bounded to its intended refresh cadence (about 10 Hz). Never run a full lighting pass from villager updates.
- Avoid allocations inside per-pixel and other high-frequency loops. Precompute constants shared by an entire frame.
- Bound raycasts, pathfinding, scans, and other work over world-sized collections. Reuse indexes/caches where practical.
- Update DOM inspection panels and resource counters only when displayed values change; never serialize the full settlement synchronously from a simulation tick.
- Avoid duplicate canvas renders: while the main animation loop is active, input/UI invalidations must not schedule a second full render in parallel.
- Use frame-local spatial indexes for repeated world-object neighbor lookups instead of scanning all construction arrays for every wall, door, or floor tile.
- Pause expensive work when the document is hidden. Resume without a catch-up spike.
- Preserve approved art, shadows, construction, animations, controls, save compatibility, and gameplay behavior while optimizing implementation. Do not solve performance by silently removing features or lowering visual quality.
- Consider CPU, memory, battery, device temperature, and garbage-collection pressure for every new feature.

## Current optimization pass

The code-path audit found that the main loop was running villager AI/pathfinding and inspection-panel updates on every animation frame, while the lighting pass also allocated sample arrays and repeated frame-wide calculations inside its per-pixel loop.

This pass:
- Moves villager simulation to a bounded 30 Hz fixed step, processes at most one AI/pathfinding step per display frame, and keeps camera follow and world rendering on requestAnimationFrame; interpolates villager sprites, selected route origins, camera follow, and pawn-shadow casters between steps to avoid visible 30 Hz movement on a 60 Hz display.
- Limits selected-villager and selected-storage inspection DOM refreshes to 4 Hz; values still update when their displayed rounded values change.
- Removes per-pixel sample-array and RGB-tint-array allocations from the lighting pass, plus recurring per-object render arrays/temporary copies in the construction renderer; construction indexes are now cached across frames.
- Reduces object-shadow ray oversampling while retaining three weighted parallel samples and the existing 1/5-resolution lighting surface.
- Calculates sun direction, ambient light, and the dawn/dusk shadow envelope once per lighting refresh instead of once per output pixel.
- Keeps the lighting overlay cached and independently refreshed; existing shadows, light sources, and visual systems remain enabled.

## Validation checklist for every performance-sensitive change

1. Compare before/after frame-time behavior on a representative iPhone Safari device, not only desktop.
2. Test camera pan, pinch zoom, selection/follow, construction previews, dense vegetation, storage rooms, multiple villagers, and lighting/shadows together.
3. Check both a quiet settlement and a worst-case dense/active scene.
4. Confirm that simulation speed, pause, sleeping time acceleration, needs, work progress, and save behavior remain correct.
5. Confirm no new long tasks, runaway allocations, unbounded loops, or background-tab catch-up spikes.
6. Record what was actually tested. Never claim a device/browser performance test that was not performed.

## Ongoing policy

Every future CRAGHOLD task must treat performance as a first-class constraint. If a feature introduces lag, optimize it before adding more complexity. Revisit hot paths as the world, villager count, construction count, and visual effects grow.


## Follow-up jitter optimization pass

A second source audit found that:
- Simulation changes triggered an immediate synchronous localStorage serialization of the entire settlement, potentially from inside a frame.
- Pointer and UI invalidations could queue an extra full canvas render even though the always-running animation loop was already rendering.
- Wall connections, door hinge selection, and foundation wall aprons repeatedly scanned construction arrays per rendered object, producing avoidable quadratic work in dense builds.

This pass also caps simulation catch-up to one AI/pathfinding step per rendered frame, carrying only a bounded backlog forward instead of executing several expensive updates in a single frame. It defers periodic autosaves to browser idle time (with a bounded timeout), throttles resource-counter DOM refreshes, prevents duplicate render scheduling while the main loop is active, and reuses a cached wall/door spatial index for constant-time neighbor checks, rebuilding it only when construction structure changes. It also interpolates villager positions, selected route origins, camera follow, and pawn-shadow casters between fixed simulation steps so 30 Hz simulation no longer appears as 30 Hz movement on a 60 Hz display. Explicit player actions and page-hide saves remain immediate.


## Final jitter-removal pass

The dynamic-lighting cache previously included live camera coordinates and interpolated pawn positions in its cache key. During camera panning or active villager movement, that invalidated the 1/5-resolution per-pixel lighting pass on nearly every display frame, defeating its intended 10 Hz cadence. The cache now refreshes on a fixed 95 ms interval, viewport/DPR changes, or construction/world-structure count changes. Between refreshes, the cached lighting surface is reprojected using the camera delta and zoom ratio, with edge-pixel extension to avoid transparent seams. Camera and pawn movement no longer independently trigger a full lighting recalculation. Shadow geometry, lighting strength, source art, and gameplay behavior are retained.

## Dedicated performance baseline goal (not yet device-certified)

- Presentation target: stable 60 FPS on supported iPhone Safari devices, with a 16.7 ms frame budget.
- Measure 60-second samples for idle settlement, continuous pan, pinch zoom, selected-villager follow, active villagers, dense vegetation, active construction, and full daylight/shadow conditions.
- Record average, median, 95th-percentile, and 99th-percentile frame times, plus long tasks and lighting refresh duration. Treat recurring frames over 16.7 ms and any repeated long tasks as optimization targets; isolated device/browser scheduling outliers are not a guarantee of failure.
- Repeat on the target iPhone Safari device and a representative desktop browser after thermal stabilization. Compare like-for-like scene seeds, camera positions, zoom, villager counts, and time of day.
- This is the acceptance goal, not a claim that the current build has already passed device profiling. Do not mark the baseline as achieved until real-device measurements are recorded.


## Delayed-session jitter investigation

A follow-up audit targeted performance degradation that appears only after the simulation has been running for several minutes. Villager reservation reconciliation previously scanned every world node on every 30 Hz simulation tick and repeatedly searched the villager list for matching reservations. It now runs once per second and builds reservation lookup sets in one pass. Tree and berry resource searches now use a cached type index keyed to the world's node array; berry selection uses a single nearest-candidate scan, and construction tree searches maintain only the nearest 18 candidates rather than filtering and sorting the entire world-node collection. Stump clearing still considers all available stumps, but searches only the cached tree subset. Job eligibility, pathfinding, resource reservations, and work priorities remain unchanged.

### Opt-in performance diagnostics

Append `?perf=1` to the game URL to enable console-only 10-second performance summaries. The report includes frame interval p95/p99/max, total render p95/p99/max, simulation-update p95, maximum dynamic-lighting refresh time, and (where supported by the browser) JavaScript heap usage. No visible debug UI is added. Use the same scene and camera movement for multiple consecutive reports: if render time rises while simulation time stays flat, investigate rendering/lighting; if simulation time rises, investigate AI/pathfinding; if heap usage climbs continuously, investigate retained allocations. Disable diagnostics by removing `?perf=1`.

This instrumentation is opt-in and is intended to identify the remaining delayed-session bottleneck. It does not itself certify the performance baseline.

## Delayed-session lighting resource-churn correction

The latest source audit found that every approximately 95 ms lighting refresh reassigned the sample and output canvas width and height even when their dimensions were unchanged. Assigning canvas dimensions resets the rendering context and reallocates the backing store; doing this continuously creates avoidable graphics-resource churn during long sessions. The refresh now resizes those canvases only when their actual buffer dimensions change. Its output ImageData and luminance buffer are also reused until the viewport buffer size changes, and the blocker set and pawn-caster list are retained and repopulated rather than recreated on every refresh. Lighting frequency, resolution, ray geometry, shadow strength, and visual output calculations are unchanged. This is a source-level correction to a confirmed unnecessary allocation path, not a claim of measured iPhone Safari performance improvement; extended real-device validation remains required.
