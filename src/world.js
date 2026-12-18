export const WORLD_SIZE = 64;
export const TILE_SIZE = 32;

function hash(x, y, seed) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smooth(t) { return t * t * (3 - 2 * t); }

function valueNoise(x, y, seed, scale) {
  const px = x * scale, py = y * scale;
  const x0 = Math.floor(px), y0 = Math.floor(py);
  const tx = smooth(px - x0), ty = smooth(py - y0);
  const a = hash(x0, y0, seed), b = hash(x0 + 1, y0, seed);
  const c = hash(x0, y0 + 1, seed), d = hash(x0 + 1, y0 + 1, seed);
  const top = a + (b - a) * tx, bottom = c + (d - c) * tx;
  return top + (bottom - top) * ty;
}

function terrainNoise(x, y, seed) {
  return valueNoise(x, y, seed, 0.075) * 0.58
    + valueNoise(x, y, seed + 173, 0.16) * 0.29
    + valueNoise(x, y, seed + 911, 0.34) * 0.13;
}

export function makeSeed() {
  return Math.floor(Math.random() * 0x7fffffff) >>> 0;
}

export function generateWorld(seed) {
  const cells = new Array(WORLD_SIZE * WORLD_SIZE), nodes = [];
  const center = (WORLD_SIZE - 1) / 2;

  for (let y = 0; y < WORLD_SIZE; y++) {
    for (let x = 0; x < WORLD_SIZE; x++) {
      const distance = Math.hypot(x - center, y - center);
      const broad = terrainNoise(x, y, seed);
      const detail = valueNoise(x, y, seed + 2401, 0.23);
      const wet = terrainNoise(x + 83, y - 47, seed + 521, 1);
      let terrain = "grass";

      // Keep the starting camp open, then let broad noise form connected
      // clearings and earth patches instead of isolated random cells.
      if (distance < 6.8) terrain = detail > 0.73 ? "dirt" : "clearing";
      else if (distance < 9.4) terrain = broad < 0.43 ? "dirt" : "grass";
      else if (distance > 11 && broad < 0.34) terrain = "dirt";

      // Rocky and muddy ground form their own coherent pockets.
      if (distance > 12 && broad > 0.79 && detail > 0.57) terrain = "stone";
      else if (distance > 10 && wet > 0.79 && broad < 0.57) terrain = "mud";

      const cell = {
        x, y, terrain,
        buildable: ["grass", "clearing", "dirt"].includes(terrain),
        movementCost: terrain === "mud" ? 1.7 : 1,
        nodeId: null,
        buildingId: null
      };
      cells[y * WORLD_SIZE + x] = cell;

      // Resource nodes also use clustered noise, avoiding evenly scattered
      // single-cell dots while retaining seeded variation.
      if (distance > 9 && distance < 29) {
        const grove = valueNoise(x + 913, y - 271, seed + 77, 0.19);
        const local = hash(x + 913, y - 271, seed);
        let type = null;
        if (terrain !== "stone" && grove > 0.68 && local > 0.80) type = "tree";
        else if (terrain === "stone" && local > 0.88) type = "rock";
        else if (terrain !== "stone" && grove > 0.58 && grove <= 0.68 && local > 0.91) type = "berry";

        if (type) {
          const variant = Math.floor(hash(x + 177, y - 319, seed + 991) * 4);
          const node = { id: nodes.length + 1, type, x, y, variant, stage: 0, ...(type === "tree" ? { woodRemaining: 3 } : {}) };
          nodes.push(node);
          cell.nodeId = node.id;
          cell.buildable = false;
          cell.movementCost = type === "berry" ? 1.2 : Infinity;
        }
      }
    }
  }

  return { seed: seed >>> 0, width: WORLD_SIZE, height: WORLD_SIZE, cells, nodes, buildings: [], nextBuildingId: 1, resources: { wood: 0, food: 12, stone: 8 }, construction: createConstructionLayer() };
}

export function createConstructionLayer() {
  return { foundationDrafts: [], foundations: [], floors: [], wallEdges: [], doors: [], rooms: [], nextId: 1 };
}

export function ensureConstructionLayer(world) {
  const current = world.construction && typeof world.construction === "object" ? world.construction : {};
  world.construction = {
    foundationDrafts: Array.isArray(current.foundationDrafts) ? current.foundationDrafts : [],
    foundations: Array.isArray(current.foundations) ? current.foundations : [],
    floors: Array.isArray(current.floors) ? current.floors : [],
    wallEdges: Array.isArray(current.wallEdges) ? current.wallEdges : [],
    doors: Array.isArray(current.doors) ? current.doors : [],
    rooms: Array.isArray(current.rooms) ? current.rooms : [],
    nextId: Number.isInteger(current.nextId) && current.nextId > 0 ? current.nextId : 1
  };
  for (const tile of [...world.construction.foundationDrafts, ...world.construction.foundations]) {
    if (!tile.requiredMaterials || typeof tile.requiredMaterials !== "object") tile.requiredMaterials = { wood: 2 };
    if (!tile.deliveredMaterials || typeof tile.deliveredMaterials !== "object") tile.deliveredMaterials = { wood: 0 };
    if (!Number.isFinite(tile.constructionProgress)) tile.constructionProgress = tile.state === "completed" ? 1 : 0;
  }
  world.resources = world.resources || { wood: 0, food: 12, stone: 8 };
  return world.construction;
}

export function foundationAt(world, x, y) {
  return world.construction?.foundations?.find(tile => tile.x === x && tile.y === y) || world.construction?.foundationDrafts?.find(tile => tile.x === x && tile.y === y) || null;
}

export function placeFoundationDraft(world, x, y, agents = []) {
  const cell = cellAt(world, x, y);
  if (!cell) return { valid: false, reason: "Outside the explored map" };
  if (!cell.buildable || cell.nodeId) return { valid: false, reason: "Unsuitable ground" };
  if (cell.buildingId) return { valid: false, reason: "Occupied by an existing structure" };
  const layer = ensureConstructionLayer(world);
  if (layer.foundations.some(tile => tile.x === x && tile.y === y) ||
      layer.foundationDrafts.some(tile => tile.x === x && tile.y === y)) return { valid: false, reason: "Blueprint already exists" };
  if (agents.some(agent => Math.floor(agent.x) === x && Math.floor(agent.y) === y)) return { valid: false, reason: "Villagers need to move clear of the site" };
  const draft = { id: layer.nextId++, x, y, type: "rough-wood", state: "draft" };
  layer.foundationDrafts.push(draft);
  return { valid: true, foundation: draft };
}

export function confirmFoundationDrafts(world) {
  const layer = ensureConstructionLayer(world), confirmed = [];
  for (const draft of layer.foundationDrafts) {
    const cell = cellAt(world, draft.x, draft.y);
    if (!cell || !cell.buildable || cell.nodeId || cell.buildingId) continue;
    const plan = { ...draft, state: "planned", requiredMaterials: { wood: 2 }, deliveredMaterials: { wood: 0 }, constructionProgress: 0 };
    layer.foundations.push(plan);
    confirmed.push(plan);
  }
  layer.foundationDrafts = [];
  return confirmed;
}

export function removeFoundationOrMarkDemolitionAt(world, x, y) {
  const layer = ensureConstructionLayer(world);
  let index = layer.foundationDrafts.findIndex(tile => tile.x === x && tile.y === y);
  if (index >= 0) { layer.foundationDrafts.splice(index, 1); return { action: "removed-blueprint" }; }
  index = layer.foundations.findIndex(tile => tile.x === x && tile.y === y);
  if (index < 0) return null;
  const tile = layer.foundations[index];
  if (tile.state === "planned") { layer.foundations.splice(index, 1); return { action: "removed-blueprint" }; }
  if (tile.state === "demolition-planned") { tile.state = tile.demolitionPreviousState || "completed"; delete tile.demolitionPreviousState; delete tile.workerId; return { action: "cancelled-demolition" }; }
  tile.demolitionPreviousState = tile.state || "completed"; tile.state = "demolition-planned"; delete tile.workerId;
  return { action: "marked-demolition" };
}

export function cellAt(world, x, y) {
  if (x < 0 || y < 0 || x >= world.width || y >= world.height) return null;
  return world.cells[y * world.width + x] || null;
}

export function validateFootprint(world, definition, originX, originY, rotation = 0, agents = []) {
  const rotated = rotation % 2 === 1;
  const width = rotated ? definition.height : definition.width;
  const height = rotated ? definition.width : definition.height;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const cell = cellAt(world, originX + x, originY + y);
    if (!cell) return { valid: false, reason: "Outside the explored map" };
    if (!cell.buildable || cell.nodeId) return { valid: false, reason: "Unsuitable ground" };
    if (cell.buildingId) return { valid: false, reason: "Already occupied" };
    if (foundationAt(world, originX + x, originY + y)) return { valid: false, reason: "Overlaps a foundation plan" };
    if (agents.some(agent => Math.floor(agent.x) === originX + x && Math.floor(agent.y) === originY + y)) return { valid: false, reason: "Villagers need to move clear of the site" };
  }
  const entrance = rotated
    ? { x: originX + width, y: originY + Math.floor(height / 2) }
    : { x: originX + Math.floor(width / 2), y: originY + height };
  const access = cellAt(world, entrance.x, entrance.y);
  if (!access || access.nodeId || access.buildingId || access.movementCost === Infinity) {
    return { valid: false, reason: "Entrance needs open ground" };
  }
  return { valid: true, width, height, entrance };
}

export function placeBuilding(world, definition, x, y, rotation = 0, agents = []) {
  const check = validateFootprint(world, definition, x, y, rotation, agents);
  if (!check.valid) return check;
  const building = {
    id: world.nextBuildingId++, type: definition.id, x, y,
    width: check.width, height: check.height, rotation, state: "planned", requiredMaterials: { ...definition.cost }, deliveredMaterials: {}, constructionProgress: 0
  };
  world.buildings.push(building);
  for (let cy = y; cy < y + check.height; cy++) {
    for (let cx = x; cx < x + check.width; cx++) cellAt(world, cx, cy).buildingId = building.id;
  }
  return { valid: true, building };
}

export function removeBlueprintAt(world, x, y) {
  const index = world.buildings.findIndex(building =>
    building.state !== "completed" &&
    x >= building.x && x < building.x + building.width &&
    y >= building.y && y < building.y + building.height
  );
  if (index < 0) return null;
  const [removed] = world.buildings.splice(index, 1);
  rebuildOccupancy(world);
  return removed;
}

export function rebuildOccupancy(world) {
  for (const cell of world.cells) cell.buildingId = null;
  for (const building of world.buildings) {
    for (let y = building.y; y < building.y + building.height; y++) {
      for (let x = building.x; x < building.x + building.width; x++) {
        const cell = cellAt(world, x, y);
        if (cell) cell.buildingId = building.id;
      }
    }
  }
}
