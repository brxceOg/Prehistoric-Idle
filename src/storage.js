import { generateWorld, rebuildOccupancy, ensureConstructionLayer } from "./world.js";
import { START_TIME_TICKS } from "./time.js";

const SAVE_KEY = "prehistoric-idle-save";
const SAVE_VERSION = 12;
const BUILDING_COSTS = {
  "lean-to": { wood: 8 },
  storehouse: { wood: 10 },
  campfire: { wood: 4 }
};

function normalizeBuilding(building, legacy = false) {
  if (!building || !Number.isInteger(building.x) || !Number.isInteger(building.y) || typeof building.type !== "string") return null;
  const copy = { ...building };
  if (legacy) {
    copy.state = "planned";
    copy.requiredMaterials = { ...(BUILDING_COSTS[copy.type] || {}) };
    copy.deliveredMaterials = {};
    copy.constructionProgress = 0;
  } else {
    copy.requiredMaterials = copy.requiredMaterials && typeof copy.requiredMaterials === "object" ? copy.requiredMaterials : { ...(BUILDING_COSTS[copy.type] || {}) };
    copy.deliveredMaterials = copy.deliveredMaterials && typeof copy.deliveredMaterials === "object" ? copy.deliveredMaterials : {};
    copy.constructionProgress = Number.isFinite(copy.constructionProgress) ? Math.max(0, Math.min(1, copy.constructionProgress)) : 0;
    copy.state = copy.state === "completed" ? "completed" : "planned";
  }
  return copy;
}

export function saveWorld(world) {
  const payload = {
    version: SAVE_VERSION,
    seed: world.seed,
    gameTimeTicks: world.gameTimeTicks,
    buildings: world.buildings,
    nextBuildingId: world.nextBuildingId,
    construction: ensureConstructionLayer(world),
    resources: world.resources,
    nodes: world.nodes,
    villagerRestTendencies: world.villagerRestTendencies || {}
  };
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    return true;
  } catch (error) {
    console.warn("Could not save settlement", error);
    return false;
  }
}

export function loadWorld() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || ![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, SAVE_VERSION].includes(data.version) || !Number.isInteger(data.seed) || !Array.isArray(data.buildings)) return null;
    const legacy = data.version < 3;
    const world = generateWorld(data.seed);
    world.buildings = data.buildings.map(building => normalizeBuilding(building, legacy)).filter(Boolean);
    world.villagerRestTendencies = data.villagerRestTendencies && typeof data.villagerRestTendencies === "object" ? Object.fromEntries(Object.entries(data.villagerRestTendencies).filter(([id, tendency]) => /^\d+$/.test(id) && ["heavy", "light", "average"].includes(tendency))) : {};
    world.gameTimeTicks = Number.isFinite(data.gameTimeTicks) ? Math.max(0, data.gameTimeTicks) : START_TIME_TICKS;
    world.resources = data.resources && typeof data.resources === "object"
      ? {
          wood: Math.max(0, Number(data.resources.wood) || 0),
          food: Math.max(0, Number(data.resources.food) || 0),
          stone: Math.max(0, Number(data.resources.stone) || 0)
        }
      : { wood: 0, food: 12, stone: 8 };

    if (Array.isArray(data.nodes)) {
      const savedNodes = new Map(data.nodes.map(node => [node.id, node]));
      world.nodes = world.nodes.map(node => {
        const saved = savedNodes.get(node.id) || {};
        const woodRemaining=node.type==="tree"
          ? Math.max(0,Number(saved.woodRemaining??node.woodRemaining??3))
          : undefined;
        const restored={...node,...saved,woodRemaining};
        // Worker ownership is transient. Reassign stump-clearing work after
        // loading rather than leaving a stump permanently reserved.
        delete restored.stumpWorkerId;
        if(node.type==="tree"){
          restored.stage=Math.min(3,3-woodRemaining);
          const cell=world.cells[node.y*world.width+node.x];
          if(cell){
            // A felled tree remains a solid stump until a villager clears it.
            cell.nodeId=node.id;
            cell.buildable=false;
            cell.movementCost=Infinity;
          }
        }
        return restored;
      });
    }

    world.nextBuildingId = Number.isInteger(data.nextBuildingId) ? data.nextBuildingId : world.buildings.length + 1;
    world.construction = data.version >= 4 && data.construction && typeof data.construction === "object" ? data.construction : null;
    ensureConstructionLayer(world);
    for (const tile of world.construction.foundations) {
      delete tile.workerId;
      if (tile.state === "gathering") tile.state = "planned";
    }
    for (const tile of world.construction.foundationDrafts) delete tile.workerId;
    for (const wall of world.construction.walls) delete wall.workerId;
    for (const wall of world.construction.wallDrafts) delete wall.workerId;
    for (const door of world.construction.doorDrafts) delete door.workerId;
    for (const room of world.construction.rooms) for (const slot of room.storageSlots||[]) delete slot.workerId;
    for (const furniture of world.construction.furniture||[]) delete furniture.sleepingVillagerId;
    rebuildOccupancy(world);
    if (data.version < SAVE_VERSION) saveWorld(world);
    return world;
  } catch (error) {
    console.warn("Could not load settlement save", error);
    return null;
  }
}
