import { START_TIME_TICKS } from "./time.js";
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

  return { seed: seed >>> 0, width: WORLD_SIZE, height: WORLD_SIZE, cells, nodes, buildings: [], nextBuildingId: 1, gameTimeTicks: START_TIME_TICKS, resources: { wood: 0, food: 12, stone: 8 }, construction: createConstructionLayer() };
}

export function createConstructionLayer() {
  return { foundationDrafts: [], foundations: [], floors: [], wallDrafts: [], walls: [], wallEdges: [], doorDrafts: [], doors: [], furniture: [], rooms: [], nextId: 1 };
}

export function ensureConstructionLayer(world) {
  const current = world.construction && typeof world.construction === "object" ? world.construction : {};
  world.construction = {
    foundationDrafts: Array.isArray(current.foundationDrafts) ? current.foundationDrafts : [],
    foundations: Array.isArray(current.foundations) ? current.foundations : [],
    floors: Array.isArray(current.floors) ? current.floors : [],
    wallDrafts: Array.isArray(current.wallDrafts) ? current.wallDrafts : [],
    walls: Array.isArray(current.walls) ? current.walls : [],
    wallEdges: Array.isArray(current.wallEdges) ? current.wallEdges : [],
    doorDrafts: Array.isArray(current.doorDrafts) ? current.doorDrafts : [],
    doors: Array.isArray(current.doors) ? current.doors : [],
    furniture: Array.isArray(current.furniture) ? current.furniture.map(item=>{if(item.type!=="sleeping-mat")return item;if(!item.width||!item.height){item.rotation=item.rotation===1?1:0;item.width=item.rotation?1:2;item.height=item.rotation?2:1;item.variant=(item.rotation?0:2)+((item.variant||0)%2);}return item;}) : [],
    rooms: Array.isArray(current.rooms) ? current.rooms : [],
    nextId: Number.isInteger(current.nextId) && current.nextId > 0 ? current.nextId : 1
  };
  const legacyToTile = wall => {
    if (!wall || !wall.orientation) return wall;
    let x=wall.x,y=wall.y;
    if (wall.orientation === "h") {
      if (foundationAt(world,x,y-1)?.state === "completed") y=y;
      else if (foundationAt(world,x,y)?.state === "completed") y=y-1;
    } else {
      if (foundationAt(world,x-1,y)?.state === "completed") x=x;
      else if (foundationAt(world,x,y)?.state === "completed") x=x-1;
    }
    const {orientation,...tile}=wall;
    return {...tile,x,y};
  };
  if (world.construction.wallEdges.length) {
    world.construction.walls.push(...world.construction.wallEdges.map(legacyToTile));
    world.construction.wallEdges=[];
  }
  if (world.construction.wallDrafts.some(wall=>wall.orientation)) {
    world.construction.wallDrafts=world.construction.wallDrafts.map(legacyToTile);
  }
  for (const tile of [...world.construction.foundationDrafts, ...world.construction.foundations]) {
    if (!tile.requiredMaterials || typeof tile.requiredMaterials !== "object") tile.requiredMaterials = { wood: 2 };
    if (!tile.deliveredMaterials || typeof tile.deliveredMaterials !== "object") tile.deliveredMaterials = { wood: 0 };
    if (!Number.isFinite(tile.constructionProgress)) tile.constructionProgress = tile.state === "completed" ? 1 : 0;
  }
  for (const wall of [...world.construction.wallDrafts, ...world.construction.walls]) {
    if (!wall.requiredMaterials || typeof wall.requiredMaterials !== "object") wall.requiredMaterials = { wood: 3 };
    if (!wall.deliveredMaterials || typeof wall.deliveredMaterials !== "object") wall.deliveredMaterials = { wood: 0 };
    if (!Number.isFinite(wall.constructionProgress)) wall.constructionProgress = wall.state === "completed" ? 1 : 0;
  }
  world.resources = world.resources || { wood: 0, food: 12, stone: 8 };
  return world.construction;
}

export function findEnclosedRoomAt(world,x,y){
 const layer=ensureConstructionLayer(world),walls=[...layer.walls,...layer.wallDrafts].filter(wall=>wall.state!=="demolition-planned");
 const wallByCell=new Map(walls.map(wall=>[wall.x+","+wall.y,wall]));
 if(wallByCell.has(x+","+y))return null;
 const start=cellAt(world,x,y);if(!start)return null;
 const queue=[{x,y}],seen=new Set([y*world.width+x]),cells=[],boundary=new Map();
 let touchesMapEdge=false;
 for(let head=0;head<queue.length;head++){
  const point=queue[head];cells.push(point);
  if(point.x===0||point.y===0||point.x===world.width-1||point.y===world.height-1)touchesMapEdge=true;
  for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0]]){
   const nx=point.x+dx,ny=point.y+dy,key=nx+","+ny,wall=wallByCell.get(key);
   if(wall){boundary.set(wall.id,wall);continue;}
   if(nx<0||ny<0||nx>=world.width||ny>=world.height){touchesMapEdge=true;continue;}
   const index=ny*world.width+nx;if(seen.has(index))continue;
   seen.add(index);queue.push({x:nx,y:ny});
  }
 }
 if(touchesMapEdge||!boundary.size)return null;
 return {cells,boundaryWalls:[...boundary.values()]};
}

export function isCompletedRoomAt(world,x,y){
 const enclosure=findEnclosedRoomAt(world,x,y);
 if(!enclosure)return false;
 const boundary=enclosure.boundaryWalls||[];
 return boundary.length>0&&boundary.every(wall=>wall.state==="completed")&&boundary.some(wall=>wall.type==="door"&&wall.state==="completed")&&enclosure.cells.every(point=>foundationAt(world,point.x,point.y)?.state==="completed");
}

export function getRoomStatus(world,room){
 const layer=ensureConstructionLayer(world),inside=new Set((room.cells||[]).map(point=>point.x+","+point.y)),perimeter=new Map();
 for(const point of room.cells||[])for(const [dx,dy] of [[0,1],[0,-1],[1,0],[-1,0]]){
  const x=point.x+dx,y=point.y+dy,key=x+","+y;
  if(!inside.has(key))perimeter.set(key,{x,y});
 }
 const allWalls=[...layer.walls,...layer.wallDrafts].filter(wall=>wall.state!=="demolition-planned");
 const wallByCell=new Map(allWalls.map(wall=>[wall.x+","+wall.y,wall]));
 const boundary=[...perimeter.keys()].map(key=>wallByCell.get(key)).filter(Boolean);
 const wallCount=perimeter.size,completedWalls=boundary.filter(wall=>wall.state==="completed").length;
 const doors=boundary.filter(wall=>wall.type==="door"),completedDoors=doors.filter(door=>door.state==="completed").length;
 const completedFloors=(room.cells||[]).filter(point=>foundationAt(world,point.x,point.y)?.state==="completed");
 const floorCount=room.cells?.length||0;
 const requirements=[
  {key:"walls",label:"Enclosed walls",met:wallCount>0&&completedWalls===wallCount,detail:completedWalls+"/"+wallCount+" perimeter tiles completed"},
  {key:"door",label:"Completed doorway",met:completedDoors>0,detail:completedDoors>0?"Doorway built":doors.length?"Doorway awaiting construction":"Add a door to the room boundary"},
  {key:"floor",label:"Finished floor tiles",met:floorCount>0&&completedFloors.length===floorCount,detail:completedFloors.length+"/"+floorCount+" floor tiles completed"}
 ];
 const active=requirements.every(item=>item.met);
 if(!Array.isArray(room.storageSlots))room.storageSlots=[];
 if(active){
  const existing=new Set(room.storageSlots.map(slot=>slot.x+","+slot.y));
  for(const point of completedFloors)if(!existing.has(point.x+","+point.y))room.storageSlots.push({x:point.x,y:point.y,item:null,count:0});
  room.storageSlots=room.storageSlots.filter(slot=>completedFloors.some(point=>point.x===slot.x&&point.y===slot.y));
 }
 return {active,requirements,wallCount,completedWalls,doorCount:doors.length,completedDoors,floorCount,completedFloors:completedFloors.length,storageSlots:room.storageSlots};
}

export function designateStorageRoomAt(world,x,y){
 const layer=ensureConstructionLayer(world);
 const existing=layer.rooms.find(room=>(room.cells||[]).some(point=>point.x===x&&point.y===y));
 if(existing)return {valid:true,room:existing,status:getRoomStatus(world,existing),existing:true};
 const enclosure=findEnclosedRoomAt(world,x,y);
 if(!enclosure)return {valid:false,reason:"Tap inside a fully enclosed room with walls around its perimeter"};
 const overlap=layer.rooms.find(room=>(room.cells||[]).some(point=>enclosure.cells.some(cell=>cell.x===point.x&&cell.y===point.y)));
 if(overlap)return {valid:false,reason:"This space already belongs to another room"};
 const room={id:layer.nextId++,type:"storage",name:"Storage Room",cells:enclosure.cells,boundaryWallIds:enclosure.boundaryWalls.map(wall=>wall.id),storageSlots:[],state:"designated"};
 layer.rooms.push(room);
 return {valid:true,room,status:getRoomStatus(world,room),existing:false};
}

export function foundationAt(world, x, y) {
  return world.construction?.foundations?.find(tile => tile.x === x && tile.y === y) || world.construction?.foundationDrafts?.find(tile => tile.x === x && tile.y === y) || null;
}

export function placeFoundationDraft(world, x, y, agents = []) {
  const cell = cellAt(world, x, y);
  if (!cell) return { valid: false, reason: "Outside the explored map" };
  if (!cell.buildable || cell.nodeId) return { valid: false, reason: "Unsuitable ground" };
  if (cell.buildingId) return { valid: false, reason: "Occupied by an existing structure" };
  if ([...(world.construction?.wallDrafts||[]),...(world.construction?.walls||[])].some(wall=>wall.x===x&&wall.y===y)) return { valid: false, reason: "A wall occupies this tile" };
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
    if (!cell || !cell.buildable || cell.nodeId || cell.buildingId || [...layer.wallDrafts,...layer.walls].some(wall=>wall.x===draft.x&&wall.y===draft.y)) continue;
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
  if (tile.state === "demolition-planned") {
    tile.state = tile.demolitionPreviousState || "completed";
    delete tile.demolitionPreviousState; delete tile.workerId;
    return { action: "cancelled-demolition" };
  }
  if (tile.state === "planned") { layer.foundations.splice(index, 1); return { action: "removed-blueprint" }; }
  tile.demolitionPreviousState = tile.state || "completed";
  tile.state = "demolition-planned";
  delete tile.workerId;
  return { action: "marked-demolition" };
}

export function validateWallPlacement(world, x, y, agents = []) {
  const cell=cellAt(world,x,y);
  if(!cell)return {valid:false,reason:"Outside the explored map"};
  if(!cell.buildable||cell.nodeId)return {valid:false,reason:"Unsuitable ground"};
  if(cell.buildingId||foundationAt(world,x,y))return {valid:false,reason:"Wall needs its own clear tile"};
  const layer=ensureConstructionLayer(world);
  if([...layer.wallDrafts,...layer.walls].some(wall=>wall.x===x&&wall.y===y))
    return {valid:false,reason:"A wall already occupies this tile"};
    if(agents.some(agent=>Math.floor(agent.x)===x&&Math.floor(agent.y)===y))
    return {valid:false,reason:"Villagers need to move clear of the wall site"};
  return {valid:true};
}

export function placeWallDraft(world, x, y, agents = []) {
  const check=validateWallPlacement(world,x,y,agents);
  if(!check.valid)return check;
  const layer=ensureConstructionLayer(world);
  const draft={id:layer.nextId++,x,y,state:"draft"};
  layer.wallDrafts.push(draft);
  return {valid:true,wall:draft};
}

export function confirmWallDrafts(world) {
  const layer=ensureConstructionLayer(world),confirmed=[];
  for(const draft of layer.wallDrafts){
    const cell=cellAt(world,draft.x,draft.y);
    const occupied=[...layer.foundations,...layer.foundationDrafts].some(tile=>tile.x===draft.x&&tile.y===draft.y);
    if(!cell||!cell.buildable||cell.nodeId||cell.buildingId||occupied)continue;
    layer.walls.push({...draft,state:"planned",requiredMaterials:{wood:3},deliveredMaterials:{wood:0},constructionProgress:0});
    confirmed.push(draft);
  }
  layer.wallDrafts=[];
  return confirmed;
}

export function validateDoorPlacement(world,x,y,agents=[],doorType="timber-swing"){
 const curtain=doorType==="hide-curtain",openingLength=curtain?2:1;
 const layer=ensureConstructionLayer(world);
 const isWall=(wx,wy)=>[...layer.walls,...layer.wallDrafts].some(item=>
  item.x===wx&&item.y===wy&&item.type!=="door"&&item.state!=="demolition-planned"
 );
 const horizontal=isWall(x-1,y)&&isWall(x+openingLength,y);
 const vertical=isWall(x,y-1)&&isWall(x,y+openingLength);
 if(!horizontal&&!vertical)return {valid:false,reason:curtain?"A legacy curtain door needs a two-tile opening between opposing walls":"A swing door needs a one-tile opening between opposing walls"};
 const width=horizontal?openingLength:1,height=horizontal?1:openingLength;
 for(let oy=0;oy<height;oy++)for(let ox=0;ox<width;ox++){
  const cell=cellAt(world,x+ox,y+oy);
  if(!cell)return {valid:false,reason:"Door opening extends outside the explored map"};
  if(!cell.buildable||cell.nodeId)return {valid:false,reason:"Unsuitable ground"};
  if(cell.buildingId||foundationAt(world,x+ox,y+oy))return {valid:false,reason:"Door needs a clear opening in the wall line"};
  if([...layer.walls,...layer.wallDrafts].some(item=>item.x===x+ox&&item.y===y+oy))return {valid:false,reason:"Door opening overlaps a wall tile"};
  if(layer.doorDrafts.some(item=>item.x===x+ox&&item.y===y+oy))return {valid:false,reason:"A door is already planned here"};
  if(agents.some(agent=>Math.floor(agent.x)===x+ox&&Math.floor(agent.y)===y+oy))return {valid:false,reason:"Villagers need to move clear of the doorway"};
 }
 return {valid:true,orientation:horizontal?"horizontal":"vertical",width,height};
}
export function placeDoorDraft(world,x,y,agents=[],doorType="timber-swing"){
 const check=validateDoorPlacement(world,x,y,agents,doorType);
 if(!check.valid)return check;
 const layer=ensureConstructionLayer(world);
 const draft={id:layer.nextId++,x,y,state:"draft",orientation:check.orientation,width:check.width,height:check.height,doorType:doorType==="hide-curtain"?"hide-curtain":"timber-swing"};
 layer.doorDrafts.push(draft);return {valid:true,door:draft};
}
export function confirmDoorDrafts(world){
 const layer=ensureConstructionLayer(world),confirmed=[],drafts=[...layer.doorDrafts];
 layer.doorDrafts=[];
 for(const draft of drafts){
  // Preserve pending door blueprints from older saves that used wall replacement.
  if(draft.replacesWallId!==undefined){
   const legacyWall=layer.walls.find(item=>item.id===draft.replacesWallId&&item.x===draft.x&&item.y===draft.y);
   if(!legacyWall||legacyWall.state==="demolition-planned")continue;
   Object.assign(legacyWall,{type:"door",state:"planned",requiredMaterials:{wood:4},deliveredMaterials:{wood:0},constructionProgress:0,
    doorId:draft.id,doorType:draft.doorType==="hide-curtain"?"hide-curtain":"timber-swing"});
   delete legacyWall.workerId;confirmed.push(legacyWall);continue;
  }
  const check=validateDoorPlacement(world,draft.x,draft.y,[],draft.doorType);
  if(!check.valid)continue;
  const door={id:draft.id,x:draft.x,y:draft.y,type:"door",state:"planned",orientation:check.orientation,width:check.width,height:check.height,
   requiredMaterials:{wood:4},deliveredMaterials:{wood:0},constructionProgress:0,
   doorType:draft.doorType==="hide-curtain"?"hide-curtain":"timber-swing"};
  layer.walls.push(door);confirmed.push(door);
 }
 return confirmed;
}
export function removeDoorOrMarkDemolitionAt(world,x,y){
 const layer=ensureConstructionLayer(world);
 let index=layer.doorDrafts.findIndex(item=>x>=item.x&&x<item.x+(item.width||1)&&y>=item.y&&y<item.y+(item.height||1));
 if(index>=0){layer.doorDrafts.splice(index,1);return {action:"removed-blueprint"};}
 index=layer.walls.findIndex(item=>item.type==="door"&&x>=item.x&&x<item.x+(item.width||1)&&y>=item.y&&y<item.y+(item.height||1));
 if(index<0)return null;
 const door=layer.walls[index];
 if(door.state==="planned"){layer.walls.splice(index,1);return {action:"removed-blueprint"};}
 if(door.state==="demolition-planned"){door.state=door.demolitionPreviousState||"completed";delete door.demolitionPreviousState;delete door.workerId;return {action:"cancelled-demolition"};}
 door.demolitionPreviousState=door.state||"completed";door.state="demolition-planned";delete door.workerId;return {action:"marked-demolition"};
}

export function removeWallOrMarkDemolitionAt(world,x,y) {
  const layer=ensureConstructionLayer(world);
  let index=layer.wallDrafts.findIndex(wall=>wall.x===x&&wall.y===y);
  if(index>=0){layer.wallDrafts.splice(index,1);return {action:"removed-blueprint"};}
  index=layer.walls.findIndex(wall=>wall.x===x&&wall.y===y);
  if(index<0)return null;
  const wall=layer.walls[index];
  if(wall.state==="planned"){layer.walls.splice(index,1);return {action:"removed-blueprint"};}
  if(wall.state==="demolition-planned"){
    wall.state=wall.demolitionPreviousState||"completed";
    delete wall.demolitionPreviousState;delete wall.workerId;
    return {action:"cancelled-demolition"};
  }
  wall.demolitionPreviousState=wall.state||"completed";
  wall.state="demolition-planned";
  delete wall.workerId;
  return {action:"marked-demolition"};
}



export function validateFurniturePlacement(world,x,y,agents=[],rotation=0){
 const vertical=rotation%2===1,width=vertical?1:2,height=vertical?2:1,layer=ensureConstructionLayer(world);
 for(let oy=0;oy<height;oy++)for(let ox=0;ox<width;ox++){
  const tx=x+ox,ty=y+oy,cell=cellAt(world,tx,ty);
  if(!cell)return {valid:false,reason:"The sleeping mat must fit inside the explored map"};
  if(!cell.buildable||cell.nodeId)return {valid:false,reason:"Unsuitable ground"};
  if(cell.buildingId)return {valid:false,reason:"A building occupies part of this sleeping mat"};
  if([...layer.walls,...layer.wallDrafts].some(item=>item.x===tx&&item.y===ty))return {valid:false,reason:"A wall occupies part of this sleeping mat"};
  if(layer.furniture.some(item=>tx>=item.x&&tx<item.x+(item.width||2)&&ty>=item.y&&ty<item.y+(item.height||1)))return {valid:false,reason:"Another piece of furniture occupies this space"};
  if(agents.some(agent=>Math.floor(agent.x)===tx&&Math.floor(agent.y)===ty))return {valid:false,reason:"Villagers need to move clear of the site"};
 }
 return {valid:true,width,height,rotation:rotation%2};
}
export function placeFurniture(world,x,y,agents=[],rotation=0){
 const check=validateFurniturePlacement(world,x,y,agents,rotation);if(!check.valid)return check;
 const layer=ensureConstructionLayer(world),variant=(rotation%2===1?0:2)+(((x*7+y*13+world.seed)>>>0)%2);
 const furniture={id:layer.nextId++,type:"sleeping-mat",x,y,width:check.width,height:check.height,rotation:rotation%2,variant,state:"planned",constructionProgress:0};
 layer.furniture.push(furniture);return {valid:true,furniture};
}
export function removeFurnitureOrMarkDemolitionAt(world,x,y){
 const layer=ensureConstructionLayer(world),index=layer.furniture.findIndex(item=>x>=item.x&&x<item.x+(item.width||2)&&y>=item.y&&y<item.y+(item.height||1));
 if(index<0)return null;
 const furniture=layer.furniture[index];
 if(furniture.state==="planned"){layer.furniture.splice(index,1);return {action:"removed-blueprint"};}
 if(furniture.state==="demolition-planned"){
  furniture.state=furniture.demolitionPreviousState||"completed";delete furniture.demolitionPreviousState;delete furniture.workerId;
  return {action:"cancelled-demolition"};
 }
 furniture.demolitionPreviousState=furniture.state||"completed";furniture.state="demolition-planned";delete furniture.workerId;
 return {action:"marked-demolition"};
}

export function destroyResourceNode(world,nodeId){
 const index=(world.nodes||[]).findIndex(node=>node.id===nodeId);
 if(index<0)return null;
 const node=world.nodes[index];
 if(node.foodWorkerId||node.stumpWorkerId)return {blocked:true,reason:"A cave person is already working on this resource"};
 const resource=node.type==="tree"?"wood":node.type==="rock"?"stone":node.type==="berry"?"food":null;
 if(!resource)return null;
 const amount=node.type==="tree"?Math.max(0,node.woodRemaining??3):node.type==="berry"?Math.max(0,node.foodRemaining??3):3;
 const cell=cellAt(world,node.x,node.y);
 if(cell&&cell.nodeId===node.id){
  cell.nodeId=null;
  cell.buildable=["grass","clearing","dirt"].includes(cell.terrain);
  cell.movementCost=cell.terrain==="mud"?1.7:1;
 }
 world.resources=world.resources||{wood:0,food:12,stone:8};
 world.resources[resource]=(world.resources[resource]||0)+amount;
 world.nodes.splice(index,1);
 return {node,resource,amount};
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
    if ([...(world.construction?.wallDrafts||[]),...(world.construction?.walls||[])].some(wall=>wall.x===originX+x&&wall.y===originY+y)) return { valid: false, reason: "Overlaps a wall tile" };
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
