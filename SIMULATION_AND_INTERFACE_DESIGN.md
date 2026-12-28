# Prehistoric Idle — Simulation and Interface Design

**Status:** Supporting design specification  
**Scope:** Defines interaction and simulation boundaries for future implementation. It does not expand the first milestone beyond the construction foundation.

## 1. Hybrid control model

Villagers normally act autonomously according to survival needs, assigned roles, work priorities, and reachable tasks. When an operational Storage Room has free capacity, villagers carry spare loose wood, stone, and food into tile-based stacks, reserving a tile for one item type and stopping at 50 units. Construction workers retrieve stored timber from these stacks when a foundation or wall needs materials. Routine resource work includes clearing felled tree stumps: a stump remains an obstacle until an idle villager reaches it and completes the removal task. The player can issue direct orders to individuals or groups.

Suggested precedence:
1. Immediate life-threatening response (fire, predator contact, critical injury).
2. Critical survival needs.
3. Active direct player order.
4. Assigned job and work priority.
5. Idle/social behavior.

The exact ordering may be tuned, but interruptions must be predictable and explained. Direct orders should not silently disappear. Each order has a lifecycle: requested → validated → accepted → in progress → completed, cancelled, blocked, or interrupted.

A command response should explain failures such as unreachable target, missing tool, invalid target, insufficient materials, or safety interruption.

## 2. Villager needs and work strain

Hunger and rest are remaining-capacity meters (100% is satisfied). They decline with simulation time; active non-eating jobs drain both faster than idle wandering, and travel has an intermediate drain. Current prototype rates per simulation second: idle hunger 0.06 and rest 0.035; movement hunger 0.09 and rest 0.055; active work hunger 0.18 and rest 0.105. Pause and simulation speed apply to these rates. Food recovery remains tied to the existing eating job (one berry restores 32 hunger). Rest recovery/sleeping behavior is a later management feature; do not silently restore rest until a real recovery action is implemented.

## 3. Villager state and jobs

Keep identity and persistent attributes separate from transient activity. A villager may have health, needs, skills, role, equipment, and squad membership; their current task, target, path, and animation are runtime state.

Jobs should be understandable and assignable by role, priority, work zone, or later specialist settings. A villager with no valid work should report why: no reachable task, missing materials, blocked route, unavailable job, or rest/safety need.

## 4. Navigation and access

Navigation must use world-grid data, not sprite bounds. Walls, doors, obstacles, terrain costs, and occupied cells affect movement. Doorways are explicit traversable connections with state and interaction rules. Pathfinding should be deterministic enough to debug and should not recalculate every agent's full route every render frame.

## 5. Construction interaction

Build flow:
1. Open the build catalog.
2. Choose a structure and inspect footprint, cost, function, and requirements.
3. Move a ghost preview over the world.
4. Rotate where supported.
5. Validate every occupied cell and access requirement.
6. Confirm to create a plan, or cancel without changing the world.
7. Inspect the plan's material and construction progress.

Invalid placement should identify the reason: occupied, outside map bounds, unsuitable terrain, blocked entrance, missing adjacency, or other explicit rule.

## 6. World/grid data boundaries

Each cell should have stable coordinates and gameplay metadata such as terrain type, occupancy, buildability, movement cost, resource-node reference, and future elevation/biome identifiers.

Keep three coordinate spaces explicit:
- grid coordinates for cell identity and footprints;
- world coordinates for continuous positions and camera movement;
- screen coordinates for rendering and touch input.

Do not derive collision or placement dimensions from sprite pixels. The art atlas can change without changing save data or construction rules.

## 7. Camera and touch interaction

- One-finger drag pans the world when not interacting with a deliberate UI control.
- Two-finger pinch zooms around the gesture centroid.
- Tap selection maps screen coordinates through camera transform into world/grid coordinates.
- Placement confirmation is separate from merely moving the preview.
- Gesture handling must prevent accidental page scroll, browser zoom, text selection, and native scrollbar appearance.
- Test safe areas, orientation changes, viewport resizing, and Safari touch cancellation.

## 8. Main screen information architecture

The world viewport receives most of the screen. A compact status area may show food, wood, stone, population, capacity warnings, threats, day/time, and simulation speed. A compact action bar exposes Build and later People, Jobs, Resources, Tribe/Technology, Defense, and Expeditions.

Selection opens a contextual inspector. Prefer a bottom sheet on narrow layouts and a side panel on wider layouts. Keep the selected entity visible where possible and put the most common action first.

## 9. Alerts and pacing

Alerts must state what happened, where, who/what is affected, urgency, and a useful next action. Tapping an alert should focus the camera and open the relevant inspector.

Provide pause and simulation-speed controls once simulation is active. Pause should stop simulation while leaving camera and UI interaction available. Rendering and simulation clocks must be separate.

## 10. Orientation testing

Prototype the same small camp in portrait and landscape. Compare visible world area, placement comfort, thumb reach, inspector obstruction, selection accuracy, and gesture conflicts. Choose the primary orientation based on actual iPhone usability rather than assumption.

## 11. Technical separation

Keep these modules independent:
- world generation and seed;
- grid/occupancy/terrain;
- construction rules and plans;
- navigation;
- simulation clock and agent behavior;
- rendering/animation;
- camera and touch input;
- interface state;
- persistence and migrations.

For the first milestone, implement world/grid, generation, camera, placement, basic structure state, and persistence only. Full villager AI, dinosaur ecology, combat, taming, research, and multi-biome expansion are future systems.

## 12. First construction prototype acceptance

- Seeded maps reproduce the same layout.
- Grid/world/screen coordinate conversions remain correct at multiple zoom levels.
- Camera pan and pinch are smooth and do not scroll the browser.
- Terrain and resource nodes are rendered from world data.
- Placement preview snaps exactly to the grid.
- Rotation updates footprint and entrance orientation correctly.
- Overlap, bounds, terrain, and access rules are validated.
- Valid placement creates a persistent plan; cancel creates no world change.
- Original art sheets remain intact and separate from processed assets.
- Prototype is checked on iPhone Safari; report only tests actually performed.
