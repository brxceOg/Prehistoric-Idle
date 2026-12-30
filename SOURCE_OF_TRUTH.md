# Prehistoric Idle — Source of Truth

**Status:** Foundational design baseline  
**Genre:** Prehistoric colony, settlement construction, and survival management  
**Platform priority:** iPhone Safari first; native iOS packaging may follow  
**View:** Top-down orthographic, square grid; never isometric  
**References:** Prison Architect for construction/management structure; Dinosystem for pixel-art atmosphere (not for copying assets).

This document governs the game's premise, systems, scope, and non-negotiable principles. Update it deliberately when a design decision changes.

## 1. High concept

Lead a small tribe of early humans in a dangerous dinosaur-filled wilderness. Establish a camp, gather resources, build shelter, assign work, develop tools and knowledge, and grow toward a sprawling prehistoric civilization.

The wilderness is an active system. Dinosaurs roam, forage, defend territory, threaten exposed villagers and supplies, and can devastate an unprepared camp. The tribe can eventually organize defenses, train warriors, hunt suitable species, and domesticate selected dinosaurs.

**Core fantasy:** Begin as a fragile group trying to survive; eventually build a civilization capable of shaping its relationship with the prehistoric world.

**Tone:** Serious survival, strange discoveries, moments of wonder, and occasional emergent humor.

## 2. Design pillars

1. **Living people:** Villagers are individual agents with needs, skills, jobs, routines, and visible behavior.
2. **Physical construction:** Structures occupy real grid footprints and follow designate → deliver → build → use.
3. **Dangerous wilderness:** Terrain, resources, wildlife, weather, and dinosaurs matter strategically.
4. **Recoverable adversity:** Losses matter, but setbacks should create decisions and stories rather than arbitrary dead ends.
5. **Long-term growth:** New buildings, roles, technologies, defense, taming, territories, and biomes provide meaningful progression.
6. **Mobile-first quality:** Touch, readability, performance, safe areas, and responsive UI are foundational.

## 3. Scope and expansion

The first playable foundation is deliberately small: one starting biome, one camp region, a limited terrain/resource set, and a construction engine. Do not build the entire civilization simulation before proving the world and construction foundations.

The architecture must not assume the starting camp is the whole game. Future expansion may include new biomes, distant territories, outposts, new species, and encounters with other tribes. Biomes should be data/configuration-driven where practical so adding one does not require rewriting the grid or placement engine.

## 4. World presentation and controls

- Top-down orthographic view on a square grid.
- World is the focus; UI is compact and context-sensitive.
- One-finger drag pans; two-finger pinch zooms.
- Disable native browser/page zoom (including iOS Safari pinch and double-tap zoom) while preserving the canvas-owned two-finger camera pinch; do not globally cancel touch movement or interfere with scrollable UI panels.
- Tap selects villagers, buildings, resources, wildlife, and plans.
- Selection and placement must remain accurate at every zoom level.
- Prevent browser page scrolling, text selection, and native scrollbars from interfering with play.
- Respect iPhone safe areas and viewport changes.
- Prototype portrait and landscape before locking the primary orientation.
- Interior floors, walls, doors, furniture, and occupants must be legible when roofs are hidden; do not use an opaque interior overlay or separate interior scene as a substitute for the actual map.

## 5. Core loop

Observe the camp and wilderness → set priorities and construction plans → villagers perform work → resources are gathered, stored, consumed, and transformed → environmental events create opportunities and threats → player adapts and invests → tribe grows and unlocks new capabilities.

The simulation should create understandable stories through interacting systems, not rely entirely on scripted quests or static upgrade screens.

## 6. Villagers and control model

Use a **hybrid control model**:
- Villagers autonomously handle routine needs and assigned work.
- The player can select individuals or groups and issue direct commands.
- Direct commands temporarily take precedence over ordinary work.
- Critical survival and safety behavior may interrupt an order.
- Every blocked, rejected, interrupted, or completed order should have an understandable status/reason.
- When a direct order ends, the villager returns to normal priorities.

Villagers have identity, health/condition, hunger, rest, skills, role/job, current task, destination, and individual traits/relationships. Avoid opaque behavior: explain why someone is idle, delayed, unsafe, or unable to work.

Each cave person receives an individual **Rest Tendency** when spawned: Heavy Sleeper (25%), Light Sleeper (25%), or Average (50%). Heavy Sleepers lose rest 30% faster and recover it 25% slower while sleeping; Light Sleepers lose rest 25% slower and recover it 30% faster; Average settlers use the baseline rates. These modifiers apply to both mat-assisted and floor sleeping. Sleeping mats remain the stronger recovery option, but are not required to survive. Store each spawned villager's tendency in the settlement save so it remains consistent across reloads; older saves receive a tendency the first time their villagers are initialized.

Tapping a cave person selects them, draws a clear world-space selection marker, smoothly centers and follows them with the camera, and opens a compact bottom-left inspection panel. While the selected cave person is following an active task path, show a faint route line from their current position through the remaining waypoints; hide it when unselected or when no route is active. Manual pan and pinch gestures temporarily suspend camera follow, then follow resumes. Tapping empty terrain deselects. The first Needs tab shows hunger and rest; Stats and Gear are reserved future tabs. Hunger and rest decline with simulation time (and respect pause/speed); rest recovers during the night sleeping routine, with sleeping mats providing a stronger recovery rate.

Cave people autonomously eat when hunger reaches 25% or lower. A berry is one food unit and restores 32 hunger points (about one-third of the bar). Food is consumed from the loose food pool first, then from an available food stack in an operational Storage Room. If neither contains food, cave people seek the nearest available berry bush, harvest one berry, and eat it directly; each bush yields up to three berries before its depleted visual stage. The selected settler's manual Eat command enters a food-picking mode that highlights occupied food storage tiles. The player must tap a specific stored food stack in an operational Storage Room; the settler paths to that exact tile, reserves and consumes that stack one berry at a time, and repeats the eating animation until hunger reaches 100% or the chosen stack is empty. It does not silently substitute another stack for a manually selected order. Eating is a short, stationary action that plays the matching directional animation before the villager resumes autonomous job selection. If no food is available, hunger remains low and automatic attempts retry after a short cooldown; no food is created by the eating system.

## 7. Construction

Construction follows **designate → deliver materials → build → use**.
- Buildings and plans have explicit grid footprints, rotation, access/entrance rules, costs, and requirements.
- Default foundations use the woven hay/thatch flooring from the second row of `IMG_1659.jpeg`, not the plank flooring. The cached terrain canvas is composited to the camera viewport with high-quality image smoothing to prevent fine woven materials (especially thatch) from aliasing and shimmering during zoom-out. Smoothing is restored to off immediately afterward so dynamic pixel-art sprites and construction remain crisp. The same thatch surface is used for under-construction foundations, completed foundations, demolition previews, and wall-edge aprons so the crude starter flooring stays visually consistent.
- Wall blueprints occupy individual full grid tiles and may be placed on any suitable, unoccupied buildable tile; they do not require an adjacent or completed foundation. This allows complete wall outlines, corners, and rooms to be planned before floors are constructed. Built walls use the complete 4 × 4 connection atlas, selecting artwork from all four cardinal neighbors so straight runs, corners, T-junctions, and crossings connect. The active source is `Wooden Wall Tileset Sprite Sheet.png`, a 1536 × 1024 RGBA sheet with transparent background. Extract the measured component regions for the isolated post, horizontal and vertical straights, four corner orientations, horizontal and vertical T-junctions, and cross junction. Preserve the source alpha; do not color-key or remove timber pixels. Trim only transparent padding, then fit each silhouette proportionally into a fixed 256 × 256 tile canvas with a shared center anchor and a 240-pixel maximum silhouette span. Map the 16 cardinal-neighbor combinations through the existing lookup. The sheet lacks a west-branch vertical T, so bake a horizontal mirror of the east-branch T into that one atlas cell during extraction; never rotate or transform completed wall art in the renderer. Keep the one-tile wall footprint and draw one component per cell. Alternate decorative details are not used as automatic connections. Draw one composed wall component per tile—never duplicate the same wall art as a backing layer. Orthogonally adjacent foundation/floor tiles render as one continuous woven surface: share a component-wide thatch image stretched across the connected run and clip it to the occupied tile union instead of repeating independent split squares. This is presentation-only; each tile keeps its own occupancy, construction state, cost, and room/storage identity. Completed foundation/floor surfaces extend beneath the inner half of adjacent wall tiles, eliminating exposed grass between room flooring and the wall.
- Doors are independent wall-line components placed in the empty gap between opposing wall tiles; they never replace wall tiles. The current build catalog offers one one-tile Timber Swing Door, requiring opposing walls immediately beside the opening. It costs 4 wood and is built as its own passable wall-line construction job. The supplied IMG_1690.jpeg sheet is a 1024 × 1024 JPEG with a magenta matte and a 4 × 4 grid of 256 × 256 cells: rows select the four hinge/orientation directions (horizontal hinge-left, horizontal hinge-right, vertical hinge-top, vertical hinge-bottom), and columns provide the closed-to-open swing animation. Keep each full square source cell after matte removal and draw it into one square grid tile without stretching. The gate remains closed when no villager is approaching and plays its swing frames while a villager nears the doorway. The player places the supporting wall tiles first, then places the door in the gap; corner-adjacent support walls determine the hinge side so the gate meets the correct wall end. Door placement accepts existing wall tiles or wall blueprints as supports and validates again when confirmed. Doors retain their own Build category and demolition tool. Existing hide-curtain records remain readable with their legacy curtain artwork and two-tile footprint. Previously saved woven-gate records keep their one-tile footprint but now render with the new Timber Swing Door atlas. Neither old type is offered for new construction.
- Placement previews show valid and invalid cells and explain rejection reasons.
- Prevent overlap and invalid terrain placement.
- Workers deliver materials and build over time; incomplete states remain visible.
- Planned blueprints can be removed directly from the Build menu using Clear Blueprint mode: tapping any tile within a planned footprint removes that plan, releases its occupied cells, and saves immediately. Completed structures are never removed by this tool.
- Plans can be inspected, prioritized, paused, cancelled, repaired, or dismantled with clear consequences.
- Rooms are designations applied to an enclosed interior by selecting a tile inside it from the Rooms category. Room records retain their interior grid cells and perimeter wall IDs, and their requirements are recalculated as construction changes. The first room type is Storage Room. It requires every perimeter wall to be completed, at least one completed doorway on that perimeter, and a completed foundation on every interior tile. Until all requirements are met, the designation remains visible with a checklist explaining missing requirements.
- An operational Storage Room turns each completed interior floor tile into one storage slot. Each slot holds one item type and up to 50 units. Cave people autonomously carry spare wood, stone, and food from the loose resource pool into available slots; occupied stacks accept only the same item type. Construction workers can retrieve stored timber when building foundations or walls, so stored materials remain part of the usable settlement inventory. The top resource counters include both loose and stored totals, and ground stacks render without count labels; tapping an occupied tile opens the ground-item inspection dock with its item type and count out of 50. Storage stacks use physical resource sprites from the 4 × 4 `IMG_1670.jpeg` item atlas: bundled logs for wood, a stone block for stone, and a berry cluster for food. Preserve the original sheet, key its magenta matte per cell, trim transparent bounds, and draw each sprite proportionally within the storage tile above its count label. Storage designations, slot contents, and room boundaries persist in saves; transient worker reservations are cleared on load.
- Grid/collision/occupancy dimensions are independent of sprite dimensions.
- Touch placement must be deliberate; camera gestures must not accidentally place objects.

Initial building families may include shelter, storage, food preparation, gathering/production, community, defense, military, and later animal-handling facilities.


Construction work reservations (`workerId` fields on foundations, walls, storage stacks, and resource nodes) must never permanently block work after a reload or interrupted job. Villager jobs are runtime state; at the start of each simulation update, reconcile reservations against live villagers and their matching active jobs, clearing orphaned reservations so blueprints and demolition orders can be reassigned.
## 8. Resources

Start with a small, legible economy: food, wood, stone, fibers/hides/bone, and knowledge/discoveries. Each resource must have a clear source, use, storage rule, and scarcity signal. Avoid adding currencies without distinct gameplay purpose. Storage Rooms are the first physical storage system: one item type per floor-tile slot, 50 units per slot.

Resource nodes are seeded world objects, not terrain decoration. The first resource pool includes trees (wood), rock formations (stone), and berry bushes (food). Their grid occupancy and movement/buildability metadata are independent of their larger visual sprite bounds. Resource varieties and initial visual stages are deterministic from the world seed. Chopping a tree yields its wood in stages and leaves a solid stump on the original resource cell. Idle cave people autonomously path to nearby stumps and spend time clearing them; only after the stump is removed does the cell become walkable and buildable and the tree node leave the world. Stump clearing yields no extra wood. Save loading restores depleted-tree stumps as blocking resource nodes so existing settlements receive the same cleanup behavior without losing resource progress.

## 9. Dinosaurs and wilderness

Dinosaurs are core gameplay, not background decoration or generic reskinned enemies. Species need distinct ecology and behavior: scavengers, territorial predators, herd animals, large threats, and rare species. They may forage, rest, roam, defend territory, investigate noise, or pursue prey.

Attacks can be unpredictable but must be fair and contextual. Severity can depend on habitat, exposure, food/noise, settlement growth, and difficulty. Provide warning when plausible. Damage and casualties should be meaningful but recoverable.

Later progression:
- Warriors defend the camp and join hunting expeditions against appropriate species.
- Expeditions require people, equipment, supplies, time, and risk assessment.
- Taming is selective and species-specific. Not every species is tameable or suitable for every role.
- Domesticated animals may eventually serve as mounts, defenders, scouts, haulers, or hunting companions when appropriate.

## 10. Technical and quality principles

Keep simulation rules separate from rendering, input, and UI. Keep grid coordinates, world coordinates, and screen coordinates explicit and independently testable. Use deterministic seeded generation so bugs and maps can be reproduced. Use versioned saves and migration paths before persistent gameplay becomes substantial. Legacy settlements must migrate into current visual and simulation states without losing their seed, structure footprints, IDs, or occupancy. The v3 save migration converts all pre-v3 structures (including v2 saves produced by the earlier migration) into visible planned blueprints with their current material costs; it preserves world seed, building IDs, footprints, next ID, and rebuilt grid occupancy. Future migrations must preserve genuinely completed structures from v3 onward.

**Performance is a permanent top-level priority and a release requirement.** CRAGHOLD should feel immediate and consistently smooth, especially on iPhone Safari. Target a stable 60 FPS presentation on supported devices, avoid long main-thread tasks and visible hitching, and never knowingly ship avoidable frame-time spikes. A literal guarantee of zero dropped frames on every device is impossible, but performance regressions are defects—not an acceptable trade-off for adding features. The dedicated performance baseline goal is a measured 60 FPS presentation with a 16.7 ms frame budget across idle, camera movement, villager activity, construction, and lighting stress cases. It remains a target—not a certified achievement—until measured on real iPhone Safari hardware and recorded in `docs/PERFORMANCE.md`.

Render at device-appropriate resolution without blurry sprite stretching. Cache static terrain and other immutable layers rather than rebuilding them during camera movement; cull offscreen objects; render on demand where possible and throttle decorative animation. Keep rendering, simulation, UI refresh, and lighting on separate cadences: animation/camera presentation may follow requestAnimationFrame, but AI/pathfinding and needs updates must use a bounded simulation step, execute at most one expensive simulation step per display frame, and interpolate visual positions between simulation ticks for smooth display-rate movement; inspection DOM should update only when its displayed values change; dynamic lighting is a cached visual overlay refreshed independently at roughly 10 Hz and must never run as part of villager/simulation updates. Its directional cast-shadow ray uses a modest vertical compression so shadows occupy less vertical screen space without similarly reducing their horizontal reach. Keep its lower-resolution buffer modest, avoid per-pixel allocations, precompute frame-wide constants, and bound raycast work so shadows cannot freeze agents or camera interaction. Profile on real iPhones early and test dense settlements and active construction. Every new feature must account for its CPU, memory, draw-call, and battery cost; preserve existing features while optimizing their implementation. Avoid synchronous full-world serialization during simulation/render frames, duplicate render scheduling, and per-object full-array neighbor scans; use idle autosaves and spatial indexes where appropriate. Avoid expensive per-frame simulation; simulation time must be controlled independently from render frames. Delayed-session performance must also be tested: keep the game running for multiple minutes, then repeat sustained pan/zoom and active-settlement scenarios to detect accumulating work, memory growth, or thermal-related frame-time degradation. The opt-in `?perf=1` console diagnostics in `docs/PERFORMANCE.md` are the standard first step when a slowdown appears.

## 11. First milestone — construction foundation

Build only:
1. World/grid coordinate model and renderer.
2. Camera pan, pinch zoom, and accurate touch-to-world mapping.
3. Seeded starting-area generation with a clearing, surrounding vegetation, terrain variation, and static resource nodes.
4. Grid occupancy, terrain/buildability/movement metadata.
5. Building footprints, rotation, placement validation, preview, confirm, and cancel.
6. Basic structure representation and persistence.

Do not add full villager AI, dinosaur combat, technology progression, multiple biomes, or complex economy until this foundation is stable.

## 12. Definition of done

A feature is not done merely because it works with a mouse on desktop. It must be understandable, touch-friendly, visually coherent, performant on iPhone Safari, and must not corrupt existing saves or unrelated systems. Never claim testing that was not actually performed.


## 13. Binary image asset inspection workflow

GitHub's text-oriented file reader can confirm that a binary image exists without displaying its artwork. Do not treat file existence, filenames, or guessed dimensions as visual inspection. When a sprite sheet must be inspected, use the GitHub connector's binary retrieval and image-display path:

1. Locate the exact repository path from the current main tree. Record the filename and path; do not infer a path from an old chat or a filename guess.
2. Retrieve the repository file with mcp__GitHub__fetch_file, passing the repository full name, exact path, current ref, and encoding: base64.
3. Use the returned Base64 content unchanged to construct a data URI with the correct MIME type, for example data:image/png;base64,... or data:image/jpeg;base64,....
4. Pass that data URI to the image() helper inside functions.exec so the actual image is displayed for visual inspection. Do not paste a Base64 string into ordinary chat text or claim that an image was inspected unless it was displayed.
5. Before integration, inspect and record the source pixel dimensions, transparency/alpha or matte background, frame count, cell dimensions and boundaries, row/column arrangement, orientation of every direction, animation/pose order, and any irregular spacing. If any of these are ambiguous, inspect individual crops or request clarification rather than guessing.
6. Choose crop bounds from the measured source layout, not assumptions based only on another atlas. Check transparent cutouts against light and dark backgrounds for matte fringes, enclosed background pockets, and damaged outlines. Preserve original source sheets unchanged.
7. Document the verified layout, crop mapping, pivot/anchor, and animation behavior alongside the runtime asset loader and art direction notes. Update the service-worker cache list/version when adding runtime source assets.

### Current door sprite atlases

The current Timber Swing Door uses `IMG_1690.jpeg`, visually inspected as a 1024 × 1024 JPEG with a magenta matte and sixteen 256 × 256 cells. The four rows select hinge/orientation (horizontal hinge-left, horizontal hinge-right, vertical hinge-top, vertical hinge-bottom); the four columns show the gate swinging from closed through intermediate angles to fully open. The runtime removes the magenta matte while preserving the complete square cell. The renderer draws the square frame without distortion and selects the hinge row from nearby perpendicular corner-wall geometry. The swing animation plays while a villager approaches the doorway. `IMG_1674.jpeg` remains loaded only to render already-saved two-tile hide-curtain doors. The old woven-gate sheet is no longer loaded; saved one-tile woven-gate records use the new swing-door atlas. Existing construction footprints and save records are preserved.

### Rear-facing villager movement art

The replacement rear-view atlases `IMG_1751.jpeg` (male) and `IMG_1752.jpeg` (female) are 1152 × 864 JPEGs with a magenta matte, arranged as sixteen 288 × 216 cells. Rows map south/front, north/back, west profile, and east profile; columns are four movement poses. The runtime uses the north/back row as the walk/idle animation whenever a villager faces north (away from the camera), preserving full cell bounds and the established character center anchor. Carry, work, and eating continue to use their dedicated action atlases. Original source images are preserved unchanged.


### Sleeping-mat furniture

The Furniture build category initially offers Sleeping Mat, using the four-cell, one-row atlas `IMG_1753.jpeg`. Each placed mat is a persistent one-tile furniture record with a deterministic atlas variant. Mats are walkable floor furniture and do not block villager movement or overwrite building/foundation occupancy. A villager constructs each planned mat on site without consuming a resource that the current economy does not yet produce. The dedicated Destroy Furniture tool removes unbuilt plans immediately or marks completed/in-progress mats for villager demolition; demolition can be cancelled. Furniture records and worker reservations persist with the construction layer, and orphaned reservations are reconciled after villager recreation.


Sleeping mats are two-tile furniture objects: horizontal placement occupies 2 × 1 tiles, and rotated placement occupies 1 × 2 tiles. Both occupied cells are validated against terrain, buildings, walls, other furniture, and villagers. The Furniture placement preview shows the full two-tile sprite and a high-contrast footprint outline; the Rotate control and R key switch orientation. Existing one-tile sleeping-mat saves are migrated to a horizontal two-tile footprint without discarding their furniture records. The dedicated destroy tool recognizes taps on either occupied tile.


## Blueprint presentation standard

All placed construction plans preview the recognizable finished object in world space, not only a generic footprint or dashed rectangle. Render the correct sprite, material, footprint, and orientation as a translucent ghost so terrain and nearby objects remain visible through it. Keep a restrained cyan/sea-glass plan tint and fine outline as a secondary state cue. Wall plans resolve the same 16-variant primitive timber connection set against adjacent planned, draft, building, and completed wall segments (and door openings) so straight runs, corners, T-junctions, and room joins preview as a continuous structure before materials arrive. Door plans show their actual orientation/hinge artwork between supporting walls. Foundation plans show the actual thatch surface. Larger building plans show their real floor and perimeter structure. Under-construction objects retain the same recognizable silhouette while a restrained progress mask communicates unfinished work. Cursor previews use the same ghost renderer and connection logic as placed plans. Keep collision and footprint validation independent from sprite dimensions and preserve all existing save records.


## Blueprint ghost presentation acceptance

Construction plans and live placement previews must show translucent versions of the actual planned objects, not generic tinted rectangles. Buildings use their floor/wall silhouette; walls use the 16-variant primitive timber connection set with planned and draft neighbors included; doors use their real oriented gate artwork; foundations use the thatch surface; and furniture uses its full proportional sprite and footprint. The ghost layer must preserve terrain, villagers, completed structures, camera behavior, construction jobs, and existing saves. Keep completed-object rendering as the stable fallback and implement ghost presentation additively.


Blueprint visual rule: the ghosted planned object is the blueprint. Do not layer large tile/footprint outlines or translucent grid rectangles over it. Keep the actual sprite/silhouette readable and translucent; invalid previews may tint or fade the ghost itself without adding a separate tile frame.


## Simulation clock and day/night cycle

- Settlement time is a persistent simulation clock, independent of render-frame count and advanced only while unpaused.
- Use a RimWorld-style tick model: 60 simulation ticks per real second at 1×, 2,500 ticks per in-game hour, and 60,000 ticks per 24-hour day. Existing 1×/2×/3× controls scale simulation ticks.
- New settlements begin at 06:00 on Day 01. Existing saves migrate without losing settlement data and initialize the clock at this starting time; subsequent saves persist elapsed game ticks.
- The world lighting follows the settlement clock: dawn transitions from 05:00–07:00, daylight holds through the afternoon, and dusk transitions from 18:00–20:00 into a darker blue-toned night. Apply lighting as a final screen-space tint over the map only; HTML controls remain legible and interactive.
- Show only the settlement day and its 12-hour game clock (with AM/PM) in the bottom bar. Do not show a separate real-world clock. The settlement clock advances at 60 simulation ticks per real second at 1×, scaled by the selected game speed and stopped by pause; it must use elapsed active time rather than render-frame count or an artificially capped render delta. Start the simulation loop independently of sprite-loading completion so a delayed or failed art asset cannot freeze settlement time.
- Keep the clock update independent from rendering performance; persist elapsed game time periodically and on pause, page hide, and save events.


## Ambient lighting and nighttime routine

- Ambient world lighting is driven exclusively by the persistent settlement clock. Preserve the smooth dawn/day/dusk/night cycle and apply it as a final map-only screen-space pass; never darken the HTML interface or blur pixel art.
- The ambient pass may add restrained warm light falloff around completed campfires. Keep it inexpensive and camera-aware, with a small cap on visible light sources; do not introduce per-tile lighting calculations.
- Night begins at 8:00 PM and ends at 6:00 AM settlement time. At night, cave people finish any material they are already carrying, then stop ordinary work and seek an available completed sleeping mat. If no mat is available or reachable, they sleep where they are at a slower recovery rate.
- Sleeping settlers visibly rest on the mat, recover rest, and consume hunger more slowly. Hunger remains a survival priority and can interrupt sleep when critical. At 6:00 AM they wake and resume autonomous work. Sleeping-mat reservations are transient and must be cleared on load; do not change save compatibility or persist villager runtime jobs.

- Use the species-specific 4 × 4 directional sleeping atlases IMG_1755.jpeg (male) and IMG_1756.jpeg (female). Crop all four facing rows and animate their four sleep frames; remove the magenta matte with the existing connected-background cleanup and trim transparent bounds. Match the sprite's long axis to the sleeping mat footprint, preserve pixel sharpness, and keep the original JPEG sheets untouched.
- When every cave person is fully asleep (not merely walking to a mat), automatically advance settlement time and sleep needs at 4× the selected game speed. The acceleration ends immediately if anyone wakes, eats, or otherwise stops sleeping; normal player-selected speed controls remain unchanged.


Sleep animation poses are cropped to a shared visible-pixel union across all four frames in each directional row. Never trim each pose independently: every frame in a row must retain identical canvas dimensions and center anchor. This removes excess transparent atlas padding so the sleeping character fills the mat at a substantial, consistent scale without growing, shrinking, or drifting between frames.


## Sleeping comfort and housing needs

Sleeping on open ground provides the baseline rest recovery. A completed sleeping mat improves recovery, and a completed sleeping mat inside a fully completed room provides the maximum base sleep-recovery rate. A qualifying room has completed perimeter walls, at least one completed doorway, and completed foundation tiles across its interior. The selected cave-person inspection panel shows red NEEDS A BED and/or NEEDS A ROOM warnings when the settlement lacks a completed mat or lacks a completed mat inside a qualifying room. Rest Tendency multipliers continue to apply to all three sleep-quality levels. These comfort requirements never prevent settlers from sleeping or recovering on the ground.


## 14. Cave-person movement overhaul

Villagers retain grid-based pathfinding and occupancy rules, but their visual travel is continuous world-space locomotion. Use velocity-driven acceleration, cruise and braking; a short path look-ahead to soften right-angle waypoint changes; and smooth settling at work, food, and sleeping destinations. Facing is derived from actual movement velocity. Idle wandering uses the same motion language at a slower speed. Collision checks remain authoritative and are sampled in small world-space increments to prevent tunneling. Keep all job phases, reservations, work/eating/sleeping transitions, route visualization, camera follow, selection, and save compatibility intact. Movement state is runtime-only and must not alter persistent world coordinates or save migration semantics.

## 15. Continuous route locomotion refinement

Grid pathfinding determines traversable corridors only. Villagers follow a continuous world-space route derived from the grid path, with rounded corner arcs and forward look-ahead steering; they must not visibly stop, pivot, and re-accelerate at each tile center. Movement is frame-rate independent, collision checked in small increments, and settles at the original job destination. Walking sprites remain grounded without a periodic vertical bob.

## 16. Stable continuous villager route following

Grid pathfinding remains authoritative for walkability and route selection, but it must not dictate tile-by-tile physical movement. When a path is assigned, build one fixed rounded world-space route from the current position and its grid waypoints. Follow that immutable route with monotonic progress, a forward look-ahead target, continuous velocity, and small collision-safe integration steps. Do not regenerate the curve from the pawn's moving position each frame or snap the pawn to each tile center. Clear route state when the path completes or is replaced. The intended feel is RimWorld-like continuous pawn movement, not softened grid stepping.

## 17. Replacement cave-person base sprites

The final male and female character visuals now use `IMG_1766.jpeg` and `IMG_1767.jpeg`; these supersede the previous draft sheets. Each atlas has four cardinal-direction rows with repeated static columns. Load one keyed full-cell crop per direction, preserving the cell pivot and deriving crop dimensions from the decoded sheet. The replacement bodies are the only character artwork; do not load or render legacy movement, carry, work, eat, rear-view, or sleep animation atlases. Keep villager movement, work, carry, eat, and sleep simulation behavior intact, but represent those actions without the obsolete animated body sheets.


## 18. Physical carried-item rendering

A villager with `action === "carry"` displays the matching existing ground/storage item sprite (`wood`, `stone`, or `food`) floating close to the hand side of the body. Use the same keyed sprite assets as ground stacks, preserve aspect ratio, and adjust the small screen-space offset for the villager's cardinal facing. This is presentation only: do not alter job phases, reservations, resource counts, save data, or carry timing. Legacy carrying animation atlases remain unused.


## 19. Sleeping-mat rendering correction and tucked-in sleep presentation

The sleeping-mat artwork (`IMG_1753.jpeg`) is a four-column, single-row atlas. Each cell uses one quarter of the decoded width and the entire decoded height. Asset loading must preserve this full cell height; the former quarter-height crop removed nearly all of the mat artwork. Keep all four variants and the saved furniture variant/rotation behavior intact. Furniture remains walkable and non-colliding.

Settlers sleeping on a completed mat render only a head cutout from the corresponding directional row of their current static base-body sheet. The head is positioned at the appropriate end of the mat along its long axis, and its direction follows the mat's horizontal or vertical orientation. Do not render the old full-body sleeping animation or load obsolete sleep atlases. Settlers sleeping without a mat retain the compact static-body representation. This is a renderer/asset change only: preserve sleep job assignment, mat reservations, automatic night routine, rest tendencies, hunger behavior, recovery rates, room bonuses, and all existing save records.


Sleeping head orientation refinement: the mat head cutout is drawn rotated 90 degrees from its upright character presentation, with opposite rotation at opposite ends so the crown points inward along the bedding. This is a render-only adjustment and does not change sleep simulation or furniture data.


## Desktop camera controls and settler scale refinement

Desktop camera navigation supports mouse-wheel zoom anchored at the pointer, trackpad pinch/zoom wheel events, click-drag panning, and keyboard zoom (`+`/`=` to zoom in, `-` to zoom out, `0` to restore 1×). Normalize wheel deltas across pixel, line, and page modes. Keep canvas pointer-based one-finger pan and two-finger pinch for touch devices, and keep browser page zoom/scroll from taking over the game surface. Camera zoom limits are 0.45×–2.8×. Settler body rendering uses a 48 px reference height instead of 52 px; this is visual only and does not alter grid occupancy, pathfinding, collision, selection logic, or simulation.


## 14. Dynamic lighting foundation

The world renderer owns a separate, throttled lighting pass. The first implementation derives a low-resolution screen-space normal field from the luminance gradients of the already-rendered scene, so existing terrain, resource, furniture, wall, structure, and character artwork receives restrained directional form without changing source sprites or save data. A tile-aware blocker grid is built from solid trees, rocks, completed buildings, and wall/door tiles. Directional daylight ray-tests toward the current sun direction; completed campfires provide warm local point lights with tile-raycast occlusion and distance falloff. The pass is downsampled and refreshed at roughly 10 Hz while the base world remains full-rate. Cast shadows use a shorter ray reach and thinner opacity; ray tests skip the sample's own occupied tile so shadows originate immediately beyond the casting object's footprint rather than appearing detached. Keep the presentation RimWorld-like: subtle material definition, grounded readable shadows, restrained warmth, no glossy specular highlights, no exaggerated bloom, and no cinematic contrast. Treat this as the foundation: future work may add authored per-material normal maps, more exact wall/door occluder geometry, and cached shadow maps. Lighting is presentation-only and must not affect pathfinding, occupancy, construction, or saves.


## Runtime stability note — dynamic lighting reintroduced

The dynamic-lighting renderer is active in the live world renderer as a cached overlay refreshed independently at roughly 10 Hz. Keep its work bounded and separate from simulation updates; do not allow lighting readback or raycasts to stall villager behavior or camera interaction. The base world remains full-rate.


## Wall outline rendering

The renderer adds a thin near-black silhouette around each extracted primitive timber wall component using its alpha, before drawing the original sprite. This is a presentation-only pass: it must not alter wall connectivity, placement, collision, door gaps, or save data. The component-selected corner/end/junction shape remains authoritative.


## Ground and carried item presentation

Loose/storage item sprites use a shared thin near-black silhouette outline generated from their keyed alpha, matching the wall-outline treatment without drawing rectangular tile borders. Ground stacks are horizontally centered and share a lower-tile baseline so they visually rest on the floor. Berry/food and stone sprites use a modestly smaller proportional fit than wood bundles. Carried items reuse the same ground/storage sprite assets and silhouette outline, remain offset toward the villager's hand according to facing, and are sized independently from ground stacks. These are rendering-only adjustments: storage counts, resource quantities, carry jobs, movement, saves, and collision are unchanged.


## 20. Gradual cast-shadow transition

Directional cast shadows use a dedicated dawn/dusk fade envelope, separate from the global daylight/night overlay. Shadows retain full strength through early dusk, then smoothly fade beginning around 19:30 and reach darkness by 21:00; they gradually return from 04:30 to 06:00. Do not gate cast-shadow ray evaluation on the global daylight cutoff. Keep the existing shadow reach, vertical compression, restrained opacity, ambient night transition, and campfire lighting unchanged. This is a rendering-only adjustment with no effect on simulation or saves.


## 21. Cave-person ground shadows

Visible cave people cast directional shadows through the same cached, low-resolution ray-cast lighting pass used by trees, rocks, buildings, and walls. Ray tests use each pawn's continuous world-space position (with a ground-level offset), so the cast shadow glides with movement instead of snapping to tile cells. Keep the ray compact and thin, aligned away from the sun, and governed by the existing dawn/dusk shadow fade. Use broad, multi-pixel feather zones along both sides and across the full length: the root should ease in, the sides should dissolve gradually, and the far end should taper over a long section of roughly 1.15 world tiles so it visibly dissolves rather than ending abruptly. The fades must remain visibly smooth after the 1/5-resolution lighting buffer is enlarged; narrow sub-pixel fades are not sufficient. Never leave a hard, jagged cutoff. Do not cast a body shadow for a settler tucked beneath a sleeping mat when only the head is visible. Remove any separate screen-space oval/contact shadow; pawn shadows must use the shared ray-cast system. This is presentation-only: no changes to movement, collision, selection, needs, or saves.
