import { cellAt, ensureConstructionLayer, getRoomStatus, isCompletedRoomAt } from "./world.js";
import { getClockParts } from "./time.js";

const DIRECTIONS = ["south", "north", "west", "east"];
const STEP_DIRS = [[0,1],[0,-1],[-1,0],[1,0]];
const resourceNodeIndexes=new WeakMap();
let lastReservationReconcileAt=-Infinity;
function getResourceNodeIndex(world){
 const nodes=world.nodes||[],cached=resourceNodeIndexes.get(world);
 if(cached?.nodes===nodes)return cached;
 const trees=[],berries=[];
 for(const node of nodes){if(node.type==="tree")trees.push(node);else if(node.type==="berry")berries.push(node);}
 const index={nodes,trees,berries};resourceNodeIndexes.set(world,index);return index;
}
function nearestTreeCandidates(world,x,y,limit=18){
 const nearest=[];
 for(const node of getResourceNodeIndex(world).trees){
  if((node.woodRemaining??3)<=0)continue;
  const distance=Math.abs(node.x-x)+Math.abs(node.y-y);let at=nearest.length;
  if(at===limit&&distance>=nearest[at-1].distance)continue;
  while(at>0&&distance<nearest[at-1].distance)at--;
  if(at<limit){nearest.splice(at,0,{node,distance});if(nearest.length>limit)nearest.pop();}
 }
 return nearest.map(entry=>entry.node);
}

function wallTileAt(world,x,y){
  return (world.construction?.walls||[]).some(wall=>wall.x===x&&wall.y===y&&
    wall.type!=="door"&&(wall.state==="completed"||wall.state==="demolition-planned"));
}

function wallBlocksPoint(world,x,y){
  return (world.construction?.walls||[]).some(wall=>
    wall.type!=="door"&&(wall.state==="completed"||wall.state==="demolition-planned")&&
    x>=wall.x-0.02&&x<=wall.x+1.02&&y>=wall.y-0.02&&y<=wall.y+1.02
  );
}

function canOccupy(world, x, y) {
  const radius = 0.18;
  for (const [ox, oy] of [[0, 0], [-radius, 0], [radius, 0], [0, -radius], [0, radius]]) {
    const px=x+ox,py=y+oy,cell = cellAt(world, Math.floor(px), Math.floor(py));
    if (!cell || cell.movementCost === Infinity || cell.buildingId || wallBlocksPoint(world,px,py)) return false;
  }
  return true;
}

function isNight(world) { const hour=getClockParts(world.gameTimeTicks).hour; return hour>=20||hour<6; }

const REST_TENDENCIES = {
  heavy: { label: "Heavy Sleeper", depletion: 1.3, recovery: 0.75 },
  light: { label: "Light Sleeper", depletion: 0.75, recovery: 1.3 },
  average: { label: "Average", depletion: 1, recovery: 1 }
};

export function getHousingNeeds(world){
 const mats=ensureConstructionLayer(world).furniture.filter(item=>item.type==="sleeping-mat"&&item.state==="completed");
 const hasBed=mats.length>0;
 const hasRoom=mats.some(mat=>isCompletedRoomAt(world,mat.x+Math.floor((mat.width||2)/2),mat.y+Math.floor((mat.height||1)/2)));
 return {bed:hasBed,room:hasRoom};
}

function rollRestTendency() {
  const roll = Math.random();
  return roll < 0.25 ? "heavy" : roll < 0.5 ? "light" : "average";
}

function makeVillager(id, species, x, y, phase, restTendency = "average") {
  return { id, species, x, y, homeX: x, homeY: y, vx: 0, vy: 0, target: null,
    path: [], job: null, state: "idle", action: null, carryType: null, facing: "south",
    phase, restTendency, nextDecision: 0, animationTime: 0, needs: { hunger: 100, rest: 100 }, selected: false };
}

export function spawnVillager(world, id, species, x, y, phase = 0) {
  world.villagerRestTendencies ||= {};
  const key = String(id);
  const tendency = REST_TENDENCIES[world.villagerRestTendencies[key]]
    ? world.villagerRestTendencies[key]
    : rollRestTendency();
  world.villagerRestTendencies[key] = tendency;
  return makeVillager(id, species, x, y, phase, tendency);
}

export function createVillagers(world = {}) {
  return [
    spawnVillager(world, 1, "male", 31.15, 31.1, 0),
    spawnVillager(world, 2, "female", 32.45, 31.5, 1.7)
  ];
}

function findPathToAdjacent(world, startX, startY, targetX, targetY) {
  const width = world.width, height = world.height, total = width * height;
  const sx = Math.max(0, Math.min(width - 1, Math.floor(startX)));
  const sy = Math.max(0, Math.min(height - 1, Math.floor(startY)));
  const start = sy * width + sx;
  const goals = new Set();
  for (const [dx,dy] of STEP_DIRS) {
    const x=targetX+dx,y=targetY+dy,cell=cellAt(world,x,y);
    if(cell&&cell.movementCost!==Infinity&&!cell.buildingId&&!wallTileAt(world,x,y))goals.add(y*width+x);
  }
  if(!goals.size)return null;
  const parent=new Int32Array(total);parent.fill(-2);
  const queue=new Int32Array(total);let head=0,tail=0;
  queue[tail++]=start;parent[start]=-1;
  let found=-1;
  while(head<tail){
    const index=queue[head++];
    if(goals.has(index)){found=index;break;}
    const x=index%width,y=(index/width)|0;
    for(const [dx,dy] of STEP_DIRS){
      const nx=x+dx,ny=y+dy,cell=cellAt(world,nx,ny);
      if(!cell||cell.movementCost===Infinity||cell.buildingId||wallTileAt(world,nx,ny))continue;
      const next=ny*width+nx;
      if(parent[next]!==-2)continue;
      parent[next]=index;queue[tail++]=next;
    }
  }
  if(found<0)return null;
  const path=[];
  for(let at=found;at!==start&&at>=0;at=parent[at])path.push({x:at%width,y:(at/width)|0});
  path.reverse();
  return path;
}

function findPathToTile(world,startX,startY,targetX,targetY){
 const width=world.width,height=world.height,total=width*height,goalCell=cellAt(world,targetX,targetY);
 if(!goalCell||goalCell.movementCost===Infinity||goalCell.buildingId||wallTileAt(world,targetX,targetY))return null;
 const sx=Math.max(0,Math.min(width-1,Math.floor(startX))),sy=Math.max(0,Math.min(height-1,Math.floor(startY)));
 const start=sy*width+sx,goal=targetY*width+targetX,parent=new Int32Array(total);parent.fill(-2);
 const queue=new Int32Array(total);let head=0,tail=0;queue[tail++]=start;parent[start]=-1;
 while(head<tail){
  const index=queue[head++];if(index===goal)break;
  const x=index%width,y=(index/width)|0;
  for(const [dx,dy] of STEP_DIRS){
   const nx=x+dx,ny=y+dy,cell=cellAt(world,nx,ny);
   if(!cell||cell.movementCost===Infinity||cell.buildingId||wallTileAt(world,nx,ny))continue;
   const next=ny*width+nx;if(parent[next]!==-2)continue;parent[next]=index;queue[tail++]=next;
  }
 }
 if(parent[goal]===-2)return null;
 const path=[];for(let at=goal;at!==start&&at>=0;at=parent[at])path.push({x:at%width,y:(at/width)|0});
 path.reverse();return path;
}

// Continuous, velocity-driven locomotion. Grid paths remain authoritative for
// navigation, while a short look-ahead point rounds each turn into a smooth arc.
function steerMovement(villager, world, targetX, targetY, dt, maxSpeed=0.92) {
  const dx=targetX-villager.x,dy=targetY-villager.y,distance=Math.hypot(dx,dy);
  const brakingSpeed=Math.sqrt(Math.max(0,2*2.7*Math.max(0,distance-0.035)));
  const speed=Math.min(maxSpeed,brakingSpeed);
  const desiredX=distance>0.0001?dx/distance*speed:0;
  const desiredY=distance>0.0001?dy/distance*speed:0;
  const blend=1-Math.exp(-3.7*dt);
  const vx=villager.vx+(desiredX-villager.vx)*blend;
  const vy=villager.vy+(desiredY-villager.vy)*blend;
  const travel=Math.hypot(vx*dt,vy*dt);
  const steps=Math.max(1,Math.ceil(travel/0.075));
  let moved=false;
  for(let i=0;i<steps;i++){
    const nx=villager.x+vx*dt/steps,ny=villager.y+vy*dt/steps;
    if(!canOccupy(world,nx,ny)){villager.vx=0;villager.vy=0;return false;}
    villager.x=nx;villager.y=ny;moved=true;
  }
  villager.vx=vx;villager.vy=vy;
  const velocity=Math.hypot(vx,vy);
  if(velocity>0.035){
    villager.state="move";
    villager.facing=Math.abs(vx)>Math.abs(vy)?(vx<0?"west":"east"):(vy>0?"south":"north");
  }else villager.state="idle";
  if(moved&&velocity>0.055)villager.animationTime+=dt;
  return true;
}

function buildMotionRoute(villager, path) {
  // Build this route once when a grid path is assigned. Rebuilding it every
  // simulation tick makes the curve's origin chase the pawn and subtly shifts
  // every corner, which reads as jitter even with velocity smoothing.
  const corners=[{x:villager.x,y:villager.y},...path.map(p=>({x:p.x+0.5,y:p.y+0.5}))];
  const points=[corners[0]];
  for(let i=1;i<corners.length-1;i++){
    const prev=corners[i-1],corner=corners[i],next=corners[i+1];
    const inLen=Math.hypot(corner.x-prev.x,corner.y-prev.y);
    const outLen=Math.hypot(next.x-corner.x,next.y-corner.y);
    if(inLen<0.001||outLen<0.001)continue;
    const cut=Math.min(0.38,inLen*0.42,outLen*0.42);
    const entry={x:corner.x+(prev.x-corner.x)/inLen*cut,y:corner.y+(prev.y-corner.y)/inLen*cut};
    const exit={x:corner.x+(next.x-corner.x)/outLen*cut,y:corner.y+(next.y-corner.y)/outLen*cut};
    points.push(entry);
    for(let sample=1;sample<=8;sample++){
      const t=sample/8,u=1-t;
      points.push({x:u*u*entry.x+2*u*t*corner.x+t*t*exit.x,y:u*u*entry.y+2*u*t*corner.y+t*t*exit.y});
    }
  }
  points.push(corners[corners.length-1]);
  const segments=[];let length=0;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],span=Math.hypot(b.x-a.x,b.y-a.y);
    if(span<0.0001)continue;
    segments.push({a,b,start:length,end:length+span,length:span});
    length+=span;
  }
  return {path,segments,length,end:corners[corners.length-1]};
}

function pointOnMotionRoute(route,distance){
  const segments=route.segments;
  if(!segments.length)return route.end;
  const d=Math.max(0,Math.min(route.length,distance));
  let segment=segments[segments.length-1];
  for(const candidate of segments){if(d<=candidate.end){segment=candidate;break;}}
  const t=Math.max(0,Math.min(1,(d-segment.start)/segment.length));
  return {x:segment.a.x+(segment.b.x-segment.a.x)*t,y:segment.a.y+(segment.b.y-segment.a.y)*t};
}

function moveAlongPath(villager, world, dt) {
  const raw=villager.path;
  if(!raw?.length){
    villager.motionRoute=null;villager.motionPathRef=null;villager.motionProgress=0;
    const drag=1-Math.exp(-4.5*dt);
    villager.vx+=(0-villager.vx)*drag;villager.vy+=(0-villager.vy)*drag;
    if(Math.hypot(villager.vx,villager.vy)<0.025){villager.vx=0;villager.vy=0;villager.state="idle";return true;}
    const nx=villager.x+villager.vx*dt,ny=villager.y+villager.vy*dt;
    if(canOccupy(world,nx,ny)){villager.x=nx;villager.y=ny;}else{villager.vx=0;villager.vy=0;}
    return false;
  }

  if(villager.motionPathRef!==raw||!villager.motionRoute){
    villager.motionPathRef=raw;
    villager.motionRoute=buildMotionRoute(villager,raw);
    villager.motionProgress=0;
  }
  const route=villager.motionRoute;
  // Project onto the fixed route, but never let progress move backwards.
  // This keeps the look-ahead target stable as the pawn travels through it.
  let nearestProgress=villager.motionProgress||0,nearestDistance=Infinity;
  for(const segment of route.segments){
    if(segment.end<nearestProgress-0.06)continue;
    const dx=segment.b.x-segment.a.x,dy=segment.b.y-segment.a.y;
    const denom=dx*dx+dy*dy;
    const t=denom?Math.max(0,Math.min(1,((villager.x-segment.a.x)*dx+(villager.y-segment.a.y)*dy)/denom)):0;
    const px=segment.a.x+dx*t,py=segment.a.y+dy*t;
    const distance=Math.hypot(villager.x-px,villager.y-py);
    const progress=segment.start+segment.length*t;
    if(progress>=nearestProgress-0.06&&distance<nearestDistance){nearestDistance=distance;nearestProgress=Math.max(nearestProgress,progress);}
  }
  villager.motionProgress=Math.min(route.length,nearestProgress);
  const remaining=Math.max(0,route.length-villager.motionProgress);
  const lookAhead=Math.min(0.72,Math.max(0.42,Math.hypot(villager.vx,villager.vy)*0.32+0.42));
  const aim=pointOnMotionRoute(route,Math.min(route.length,villager.motionProgress+lookAhead));
  const dx=aim.x-villager.x,dy=aim.y-villager.y,dist=Math.hypot(dx,dy);
  const maxSpeed=1.12;
  const desiredSpeed=Math.min(maxSpeed,Math.sqrt(Math.max(0,2*2.8*Math.max(0,remaining-0.025))));
  const desiredX=dist>0.0001?dx/dist*desiredSpeed:0,desiredY=dist>0.0001?dy/dist*desiredSpeed:0;
  const response=1-Math.exp(-5.2*dt);
  const vx=villager.vx+(desiredX-villager.vx)*response,vy=villager.vy+(desiredY-villager.vy)*response;
  const travel=Math.hypot(vx*dt,vy*dt),steps=Math.max(1,Math.ceil(travel/0.035));
  for(let i=0;i<steps;i++){
    const nx=villager.x+vx*dt/steps,ny=villager.y+vy*dt/steps;
    if(!canOccupy(world,nx,ny)){villager.vx=0;villager.vy=0;return false;}
    villager.x=nx;villager.y=ny;
  }
  villager.vx=vx;villager.vy=vy;
  const speed=Math.hypot(vx,vy);
  if(speed>0.025){
    villager.state="move";
    villager.facing=Math.abs(vx)>Math.abs(vy)?(vx<0?"west":"east"):(vy>0?"south":"north");
  }else villager.state="idle";
  villager.animationTime+=dt;
  if(remaining<0.055&&speed<0.14){
    villager.x=route.end.x;villager.y=route.end.y;
    villager.path=[];villager.motionRoute=null;villager.motionPathRef=null;villager.motionProgress=0;
    villager.vx=0;villager.vy=0;villager.state="idle";return true;
  }
  return false;
}

function releaseJob(villager, world) {
  if(villager.job?.sleepingMatId){
    const mat=ensureConstructionLayer(world).furniture.find(item=>item.id===villager.job.sleepingMatId);
    if(mat?.sleepingVillagerId===villager.id)delete mat.sleepingVillagerId;
  }
  if(villager.job?.furnitureId){
    const furniture=ensureConstructionLayer(world).furniture.find(item=>item.id===villager.job.furnitureId);
    if(furniture?.workerId===villager.id)delete furniture.workerId;
  }
  if(villager.job?.wallId){
    const wall=ensureConstructionLayer(world).walls.find(item=>item.id===villager.job.wallId);
    if(wall?.workerId===villager.id)delete wall.workerId;
  }
  if(villager.job?.foundationId){
    const tile=ensureConstructionLayer(world).foundations.find(item=>item.id===villager.job.foundationId);
    if(tile?.workerId===villager.id)delete tile.workerId;
  }
  if(villager.job?.type==="resource-demolish"){
    const node=world.nodes.find(item=>item.id===villager.job.nodeId);
    if(node?.demolitionWorkerId===villager.id)delete node.demolitionWorkerId;
  }
  if(villager.job?.stumpNodeId){
    const node=world.nodes.find(item=>item.id===villager.job.stumpNodeId);
    if(node?.stumpWorkerId===villager.id)delete node.stumpWorkerId;
  }
  if(villager.job?.foodNodeId){
    const node=world.nodes.find(item=>item.id===villager.job.foodNodeId);
    if(node?.foodWorkerId===villager.id)delete node.foodWorkerId;
  }
  if(villager.job?.storageRoomId){
    const room=ensureConstructionLayer(world).rooms.find(item=>item.id===villager.job.storageRoomId);
    const slot=room?.storageSlots?.find(item=>item.x===villager.job.slotX&&item.y===villager.job.slotY);
    if(slot?.workerId===villager.id)delete slot.workerId;
  }
  villager.job=null;villager.path=[];villager.action=null;villager.carryType=null;
  villager.state="idle";villager.vx=0;villager.vy=0;
}

function findPathToWall(world,startX,startY,wall){
  const width=world.width,height=world.height,total=width*height;
  const sx=Math.max(0,Math.min(width-1,Math.floor(startX))),sy=Math.max(0,Math.min(height-1,Math.floor(startY)));
  const start=sy*width+sx,goals=new Set();
  for(const [dx,dy] of STEP_DIRS){
    const x=wall.x+dx,y=wall.y+dy,cell=cellAt(world,x,y);
    if(cell&&cell.movementCost!==Infinity&&!cell.buildingId&&!wallTileAt(world,x,y))goals.add(y*width+x);
  }
  if(!goals.size)return null;
  const parent=new Int32Array(total);parent.fill(-2);
  const queue=new Int32Array(total);let head=0,tail=0;queue[tail++]=start;parent[start]=-1;
  let found=-1;
  while(head<tail){
    const index=queue[head++];if(goals.has(index)){found=index;break;}
    const x=index%width,y=(index/width)|0;
    for(const [dx,dy] of STEP_DIRS){
      const nx=x+dx,ny=y+dy,cell=cellAt(world,nx,ny);
      if(!cell||cell.movementCost===Infinity||cell.buildingId||wallTileAt(world,nx,ny))continue;
      const next=ny*width+nx;if(parent[next]!==-2)continue;parent[next]=index;queue[tail++]=next;
    }
  }
  if(found<0)return null;
  const path=[];for(let at=found;at!==start&&at>=0;at=parent[at])path.push({x:at%width,y:(at/width)|0});
  path.reverse();return path;
}

function findStoredResourceSlot(world,item){
 const layer=ensureConstructionLayer(world);
 for(const room of layer.rooms.filter(entry=>entry.type==="storage")){
  if(!getRoomStatus(world,room).active)continue;
  const slot=(room.storageSlots||[]).find(entry=>entry.item===item&&entry.count>0&&!entry.workerId);
  if(slot)return {room,slot};
 }
 return null;
}
function findBerryFoodNode(world,x=0,y=0){
 let nearest=null,best=Infinity;
 for(const node of getResourceNodeIndex(world).berries){
  if((node.foodRemaining??3)<=0||node.foodWorkerId)continue;
  const distance=Math.abs(node.x-x)+Math.abs(node.y-y);
  if(distance<best){best=distance;nearest=node;}
 }
 return nearest;
}
function findStoredFoodSlot(world){
 const layer=ensureConstructionLayer(world);
 for(const room of layer.rooms.filter(entry=>entry.type==="storage")){
  if(!getRoomStatus(world,room).active)continue;
  const slot=(room.storageSlots||[]).find(entry=>entry.item==="food"&&entry.count>0&&!entry.workerId);
  if(slot)return {room,slot};
 }
 return null;
}
export function requestVillagerEatFromStorage(villager,world,x,y){
 if(!villager)return {valid:false,reason:"Select a cave person first"};
 if((villager.needs?.hunger??100)>=100)return {valid:false,reason:"This cave person is already full"};
 if(villager.carryType)return {valid:false,reason:"Wait until this cave person finishes carrying their materials"};
 const layer=ensureConstructionLayer(world);
 const room=layer.rooms.find(entry=>entry.type==="storage"&&(entry.cells||[]).some(cell=>cell.x===x&&cell.y===y));
 if(!room||!getRoomStatus(world,room).active)return {valid:false,reason:"That tile is not inside an operational Storage Room"};
 const slot=(room.storageSlots||[]).find(entry=>entry.x===x&&entry.y===y);
 if(!slot||slot.item!=="food"||slot.count<=0)return {valid:false,reason:"Select a floor tile containing stored food"};
 if(slot.workerId&&slot.workerId!==villager.id)return {valid:false,reason:"That food stack is already reserved"};
 if(villager.job)releaseJob(villager,world);
 slot.workerId=villager.id;
 const path=findPathToTile(world,villager.x,villager.y,x,y);
 if(!path){delete slot.workerId;return {valid:false,reason:"The selected food cannot be reached"};}
 villager.job={type:"eat",phase:"to-food-storage",storageRoomId:room.id,slotX:x,slotY:y,path,foodValue:32,workTime:0,manualUntilFull:true};
 villager.eatRequested=false;villager.path=path;villager.target=null;villager.action=null;villager.carryType=null;
 return {valid:true};
}
function assignEatJob(villager,world){
 const resources=world.resources||(world.resources={wood:0,food:0,stone:0});
 if((resources.food||0)>0){
  resources.food--;
  villager.job={type:"eat",phase:"eating",workTime:0,foodValue:32};
  villager.path=[];villager.target=null;villager.vx=0;villager.vy=0;
  villager.state="idle";villager.action="eat";villager.animationTime=0;
  return true;
 }
 const found=findStoredFoodSlot(world);
 if(found){
  const path=findPathToTile(world,villager.x,villager.y,found.slot.x,found.slot.y);
  if(path){
   found.slot.workerId=villager.id;
   villager.job={type:"eat",phase:"to-food-storage",storageRoomId:found.room.id,slotX:found.slot.x,slotY:found.slot.y,path,foodValue:32,workTime:0};
   villager.path=path;villager.target=null;villager.action=null;villager.carryType=null;
   return true;
  }
 }
 const bush=findBerryFoodNode(world,villager.x,villager.y);if(!bush)return false;
 const path=findPathToAdjacent(world,villager.x,villager.y,bush.x,bush.y);if(!path)return false;
 bush.foodWorkerId=villager.id;
 villager.job={type:"eat",phase:"to-berry",foodNodeId:bush.id,path,foodValue:32,workTime:0};
 villager.path=path;villager.target=null;villager.action=null;villager.carryType=null;
 return true;
}
function updateEatJob(villager,world,dt,now){
 const job=villager.job;
 if(job.phase==="to-berry"){
  const node=world.nodes.find(item=>item.id===job.foodNodeId);
  if(!node||node.type!=="berry"||node.foodWorkerId!==villager.id||(node.foodRemaining??3)<=0){releaseJob(villager,world);return true;}
  if(!moveAlongPath(villager,world,dt))return false;
  job.phase="harvest-berry";job.workTime=0;villager.action="work";villager.state="idle";
  return true;
 }
 if(job.phase==="harvest-berry"){
  const node=world.nodes.find(item=>item.id===job.foodNodeId);
  if(!node||node.foodWorkerId!==villager.id||(node.foodRemaining??3)<=0){releaseJob(villager,world);return true;}
  villager.action="work";villager.state="idle";villager.animationTime+=dt;job.workTime+=dt;
  if(job.workTime<0.9)return false;
  node.foodRemaining=Math.max(0,(node.foodRemaining??3)-1);
  node.stage=Math.min(3,3-node.foodRemaining);delete node.foodWorkerId;
  job.phase="eating";job.workTime=0;villager.action="eat";villager.animationTime=0;
  return true;
 }
 if(job.phase==="to-food-storage"){
  const room=ensureConstructionLayer(world).rooms.find(item=>item.id===job.storageRoomId);
  const slot=room?.storageSlots?.find(item=>item.x===job.slotX&&item.y===job.slotY);
  if(!slot||slot.workerId!==villager.id||slot.item!=="food"||slot.count<=0||!getRoomStatus(world,room).active){
   releaseJob(villager,world);return true;
  }
  if(!moveAlongPath(villager,world,dt))return false;
  slot.count--;if(slot.count===0)slot.item=null;if(!job.manualUntilFull)delete slot.workerId;
  job.phase="eating";job.workTime=0;villager.path=[];villager.action="eat";villager.state="idle";villager.animationTime=0;
  return true;
 }
 if(job.phase==="eating"){
  villager.action="eat";villager.state="idle";villager.animationTime+=dt;job.workTime+=dt;
  if(job.workTime<1.25)return false;
  villager.needs||={hunger:100,rest:100};
  villager.needs.hunger=Math.min(100,(villager.needs.hunger??100)+(job.foodValue||32));
  if(job.manualUntilFull&&villager.needs.hunger<100){
   const room=ensureConstructionLayer(world).rooms.find(item=>item.id===job.storageRoomId);
   const slot=room?.storageSlots?.find(item=>item.x===job.slotX&&item.y===job.slotY);
   if(slot&&slot.workerId===villager.id&&slot.item==="food"&&slot.count>0){
    slot.count--;if(slot.count===0)slot.item=null;
    job.phase="eating";job.workTime=0;villager.action="eat";villager.animationTime=0;villager.state="idle";return true;
   }
  }
  if(job.manualUntilFull){
   const room=ensureConstructionLayer(world).rooms.find(item=>item.id===job.storageRoomId);
   const slot=room?.storageSlots?.find(item=>item.x===job.slotX&&item.y===job.slotY);
   if(slot?.workerId===villager.id)delete slot.workerId;
  }
  villager.job=null;villager.path=[];villager.action=null;villager.carryType=null;
  villager.state="idle";villager.nextDecision=now+650;villager.nextEatAttempt=0;
  return true;
 }
 releaseJob(villager,world);return true;
}

function assignStoredMaterial(villager,world,item,job){
 const found=findStoredResourceSlot(world,item);if(!found)return false;
 const path=findPathToTile(world,villager.x,villager.y,found.slot.x,found.slot.y);
 if(!path)return false;
 found.slot.workerId=villager.id;
 if(job.wallId){const wall=ensureConstructionLayer(world).walls.find(item=>item.id===job.wallId);if(wall)wall.workerId=villager.id;}
 if(job.foundationId){const tile=ensureConstructionLayer(world).foundations.find(item=>item.id===job.foundationId);if(tile)tile.workerId=villager.id;}
 villager.job={...job,storageRoomId:found.room.id,slotX:found.slot.x,slotY:found.slot.y,phase:"to-storage-pickup",path};
 villager.path=path;return true;
}

function assignWallJob(villager, world) {
  const layer=ensureConstructionLayer(world);
  const demolition=layer.walls.find(wall=>wall.state==="demolition-planned"&&!wall.workerId);
  const candidates=demolition?[demolition]:layer.walls.filter(wall=>(wall.state==="planned"||wall.state==="building")&&!wall.workerId);
  for(const wall of candidates){
    const demolish=wall.state==="demolition-planned";
    if(demolish){
      const path=findPathToWall(world,villager.x,villager.y,wall);
      if(path){wall.workerId=villager.id;villager.job={type:"wall-demolish",wallId:wall.id,phase:"to-wall",path};villager.path=path;return true;}
      continue;
    }
    const required=wall.requiredMaterials?.wood??3,delivered=wall.deliveredMaterials?.wood??0;
    if(wall.state==="building"||delivered>=required){
      const path=findPathToWall(world,villager.x,villager.y,wall);
      if(path){wall.workerId=villager.id;wall.state="building";villager.job={type:"wall-build",wallId:wall.id,phase:"to-wall",path,workTime:0,lastSavedBucket:Math.floor((wall.constructionProgress||0)*4)};villager.path=path;return true;}
      continue;
    }
    if(assignStoredMaterial(villager,world,"wood",{type:"wall-build",wallId:wall.id}))return true;
    const sources=nearestTreeCandidates(world,villager.x,villager.y)
    for(const node of sources.slice(0,18)){
      const path=findPathToAdjacent(world,villager.x,villager.y,node.x,node.y);
      if(!path)continue;
      wall.workerId=villager.id;villager.job={type:"wall-build",wallId:wall.id,nodeId:node.id,phase:"to-tree",path,workTime:0};villager.path=path;return true;
    }
  }
  return false;
}

function updateWallJob(villager, world, dt, now) {
  const layer=ensureConstructionLayer(world),job=villager.job;
  const wall=layer.walls.find(item=>item.id===job.wallId);
  if(!wall||wall.workerId!==villager.id||
    (job.type==="wall-build"&&wall.state!=="planned"&&wall.state!=="building")||
    (job.type==="wall-demolish"&&wall.state!=="demolition-planned")){
    releaseJob(villager,world);return true;
  }
  if(job.phase==="to-storage-pickup"){
    if(!moveAlongPath(villager,world,dt))return false;
    const room=layer.rooms.find(item=>item.id===job.storageRoomId),slot=room?.storageSlots?.find(item=>item.x===job.slotX&&item.y===job.slotY);
    if(!slot||slot.workerId!==villager.id||slot.item!=="wood"||slot.count<=0){releaseJob(villager,world);return true;}
    slot.count--;if(slot.count===0)slot.item=null;delete slot.workerId;
    world.resources=world.resources||{wood:0,food:12,stone:8};world.resources.wood=(world.resources.wood||0)+1;
    villager.carryType="wood";villager.action="carry";job.phase="to-wall";job.path=findPathToWall(world,villager.x,villager.y,wall);villager.path=job.path||[];
    if(!job.path){releaseJob(villager,world);return true;}return true;
  }
  if(job.phase==="to-tree"||job.phase==="to-wall"){
    if(!moveAlongPath(villager,world,dt))return false;
    if(job.phase==="to-tree"){job.phase="harvest";job.workTime=0;villager.action="work";villager.state="idle";return true;}
    if(job.type==="wall-demolish"){job.phase="demolish";job.workTime=0;villager.action="work";villager.state="idle";return true;}
    job.phase="deliver";job.workTime=0;villager.state="idle";return true;
  }
  if(job.phase==="harvest"){
    const node=world.nodes.find(item=>item.id===job.nodeId);
    if(!node||(node.woodRemaining??3)<=0){releaseJob(villager,world);return true;}
    villager.action="work";villager.state="idle";job.workTime+=dt;villager.animationTime+=dt;
    if(job.workTime<1.6)return false;
    job.workTime=0;node.woodRemaining=Math.max(0,(node.woodRemaining??3)-1);node.stage=Math.min(3,3-node.woodRemaining);
    world.resources=world.resources||{wood:0,food:12,stone:8};world.resources.wood=(world.resources.wood||0)+1;
    villager.action="carry";villager.carryType="wood";job.phase="to-wall";job.path=findPathToWall(world,villager.x,villager.y,wall);villager.path=job.path||[];
    if(!job.path){releaseJob(villager,world);return true;}return true;
  }
  if(job.phase==="deliver"){
    job.workTime+=dt;villager.state="idle";if(job.workTime<0.75)return false;
    world.resources=world.resources||{wood:0,food:12,stone:8};world.resources.wood=Math.max(0,(world.resources.wood||0)-1);
    wall.deliveredMaterials=wall.deliveredMaterials||{wood:0};wall.deliveredMaterials.wood=(wall.deliveredMaterials.wood||0)+1;
    villager.carryType=null;villager.action=null;job.workTime=0;
    if(wall.deliveredMaterials.wood>=(wall.requiredMaterials?.wood??3)){wall.state="building";job.phase="build";villager.action="work";}
    else{
      const sources=nearestTreeCandidates(world,villager.x,villager.y)
      let found=null;for(const node of sources.slice(0,18)){const path=findPathToAdjacent(world,villager.x,villager.y,node.x,node.y);if(path){found={node,path};break;}}
      if(!found){releaseJob(villager,world);return true;}
      job.nodeId=found.node.id;job.phase="to-tree";job.path=found.path;villager.path=found.path;
    }
    return true;
  }
  if(job.phase==="build"){
    villager.action="work";villager.state="idle";villager.animationTime+=dt;
    wall.state="building";wall.constructionProgress=Math.min(1,(wall.constructionProgress||0)+dt/5.5);
    const bucket=Math.floor(wall.constructionProgress*4);
    if(bucket>job.lastSavedBucket){job.lastSavedBucket=bucket;return true;}
    if(wall.constructionProgress>=1){wall.state="completed";delete wall.workerId;villager.job=null;villager.action=null;villager.carryType=null;villager.state="idle";villager.nextDecision=now+900;return true;}
    return false;
  }
  if(job.phase==="demolish"){
    villager.action="work";villager.state="idle";villager.animationTime+=dt;job.workTime+=dt;
    if(job.workTime<3)return false;
    layer.walls.splice(layer.walls.indexOf(wall),1);
    world.resources=world.resources||{wood:0,food:12,stone:8};world.resources.wood=(world.resources.wood||0)+1;
    villager.job=null;villager.action=null;villager.state="idle";villager.nextDecision=now+900;return true;
  }
  return false;
}

function assignStumpClearJob(villager,world){
  const stumps=getResourceNodeIndex(world).trees.filter(node=>(node.woodRemaining??3)<=0&&!node.stumpWorkerId)
    .sort((a,b)=>(Math.abs(a.x-villager.x)+Math.abs(a.y-villager.y))-(Math.abs(b.x-villager.x)+Math.abs(b.y-villager.y)));
  for(const node of stumps){
    const path=findPathToAdjacent(world,villager.x,villager.y,node.x,node.y);
    if(!path)continue;
    node.stumpWorkerId=villager.id;
    villager.job={type:"stump-clear",stumpNodeId:node.id,phase:"to-stump",path,workTime:0};
    villager.path=path;
    return true;
  }
  return false;
}

function updateStumpClearJob(villager,world,dt,now){
  const job=villager.job,node=world.nodes.find(item=>item.id===job.stumpNodeId);
  if(!node||node.type!=="tree"||(node.woodRemaining??3)>0||node.stumpWorkerId!==villager.id){
    releaseJob(villager,world);return true;
  }
  if(job.phase==="to-stump"){
    if(!moveAlongPath(villager,world,dt))return false;
    job.phase="clear";job.workTime=0;villager.action="work";villager.state="idle";
    return true;
  }
  if(job.phase==="clear"){
    villager.action="work";villager.state="idle";villager.animationTime+=dt;job.workTime+=dt;
    if(job.workTime<3.2)return false;
    const index=world.nodes.findIndex(item=>item.id===node.id);
    if(index>=0)world.nodes.splice(index,1);
    const cell=cellAt(world,node.x,node.y);
    if(cell&&cell.nodeId===node.id){cell.nodeId=null;cell.buildable=true;cell.movementCost=1;}
    villager.job=null;villager.path=[];villager.action=null;villager.carryType=null;
    villager.state="idle";villager.vx=0;villager.vy=0;villager.nextDecision=now+700;
    return true;
  }
  return false;
}

function assignStorageJob(villager,world,villagers){
 const layer=ensureConstructionLayer(world),resources=world.resources||{};
 const reservedFor=item=>(villagers||[]).reduce((sum,agent)=>{
  const job=agent.job;
  if(!job)return sum;
  const constructionCarry=(agent.carryType===item&&(job.phase==="to-site"||job.phase==="to-wall"||job.phase==="deliver")&&(job.type==="build"||job.type==="wall-build"));
  const storageCarry=job.type==="store-resource"&&job.item===item;
  return sum+(constructionCarry||storageCarry?1:0);
 },0);
 for(const room of layer.rooms.filter(item=>item.type==="storage")){
  if(!getRoomStatus(world,room).active)continue;
  const slots=room.storageSlots||[];
  for(const item of ["wood","stone","food"]){
   if((resources[item]||0)-reservedFor(item)<=0)continue;
   const slot=slots.find(entry=>!entry.workerId&&entry.count>0&&entry.item===item&&entry.count<50)
     ||slots.find(entry=>!entry.workerId&&(!entry.item||entry.count===0));
   if(!slot)continue;
   const path=findPathToTile(world,villager.x,villager.y,slot.x,slot.y);
   if(!path)continue;
   slot.workerId=villager.id;
   villager.job={type:"store-resource",storageRoomId:room.id,slotX:slot.x,slotY:slot.y,item,phase:"to-storage",path,workTime:0};
   villager.path=path;return true;
  }
 }
 return false;
}

function updateStorageJob(villager,world,dt,now){
 const job=villager.job,room=ensureConstructionLayer(world).rooms.find(item=>item.id===job.storageRoomId);
 const slot=room?.storageSlots?.find(item=>item.x===job.slotX&&item.y===job.slotY);
 if(!room||!slot||slot.workerId!==villager.id||!getRoomStatus(world,room).active){
  releaseJob(villager,world);return true;
 }
 if(job.phase==="to-storage"){
  if(!moveAlongPath(villager,world,dt))return false;
  job.phase="store";job.workTime=0;villager.action="carry";villager.carryType=job.item;
  return true;
 }
 if(job.phase==="store"){
  villager.action="carry";villager.carryType=job.item;villager.state="idle";job.workTime+=dt;
  if(job.workTime<0.7)return false;
  const available=(world.resources?.[job.item]||0);
  if(available<=0||(slot.item&&slot.item!==job.item)||slot.count>=50){
   releaseJob(villager,world);return true;
  }
  world.resources[job.item]=available-1;
  slot.item=job.item;slot.count=Math.min(50,slot.count+1);delete slot.workerId;
  villager.job=null;villager.path=[];villager.action=null;villager.carryType=null;villager.state="idle";villager.nextDecision=now+600;
  return true;
 }
 releaseJob(villager,world);return true;
}


function assignSleepJob(villager,world){
 const mats=ensureConstructionLayer(world).furniture
  .filter(item=>item.type==="sleeping-mat"&&item.state==="completed"&&!item.sleepingVillagerId)
  .sort((a,b)=>Math.hypot(a.x+1-villager.x,a.y+(a.height||1)/2-villager.y)-Math.hypot(b.x+1-villager.x,b.y+(b.height||1)/2-villager.y));
 for(const mat of mats){
  const targetX=mat.x+Math.floor((mat.width||2)/2),targetY=mat.y+Math.floor((mat.height||1)/2);
  const path=findPathToTile(world,villager.x,villager.y,targetX,targetY);
  if(!path)continue;
  mat.sleepingVillagerId=villager.id;
  villager.job={type:"sleep",phase:"to-mat",sleepingMatId:mat.id,path};
  villager.path=path;villager.target=null;villager.action=null;villager.state=path.length?"move":"sleep";
  villager.sleepingMatVertical=(mat.height||1)>(mat.width||2);
  villager.sleepingFacing=villager.sleepingMatVertical?(villager.facing==="north"?"north":"south"):(villager.facing==="east"?"east":"west");
  villager.sleepingAnchorX=mat.x+(mat.width||2)/2;villager.sleepingAnchorY=mat.y+(mat.height||1)/2;
  if(!path.length){villager.job.phase="sleeping";villager.action="sleep";}
  return true;
 }
 // A mat is a comfort bonus, not a prerequisite for survival. If the tribe
 // has no free/reachable mat, settle down where possible and recover slowly.
 villager.job={type:"sleep",phase:"sleeping",sleepingMatId:null};
 villager.path=[];villager.target=null;villager.action="sleep";villager.state="sleep";villager.sleepingMatVertical=false;
 return true;
}

function updateSleepJob(villager,world,dt,now){
 const job=villager.job;
 if(!isNight(world)){releaseJob(villager,world);villager.nextDecision=now;return true;}
 if(job.sleepingMatId){
  const mat=ensureConstructionLayer(world).furniture.find(item=>item.id===job.sleepingMatId);
  if(!mat||mat.state!=="completed"||mat.sleepingVillagerId!==villager.id){releaseJob(villager,world);return true;}
 }
 if(job.phase==="to-mat"){
  if(!moveAlongPath(villager,world,dt))return false;
  job.phase="sleeping";villager.action="sleep";villager.state="sleep";villager.vx=0;villager.vy=0;
  villager.sleepingFacing=villager.sleepingMatVertical?(villager.facing==="north"?"north":"south"):(villager.facing==="east"?"east":"west");
  villager.animationTime=0;
  return true;
 }
 villager.action="sleep";villager.state="sleep";villager.path=[];villager.target=null;villager.vx=0;villager.vy=0;
 return false;
}

function assignFurnitureJob(villager,world){
 const layer=ensureConstructionLayer(world);
 const demolition=layer.furniture.find(item=>item.state==="demolition-planned"&&!item.workerId);
 const candidates=demolition?[demolition]:layer.furniture.filter(item=>(item.state==="planned"||item.state==="building")&&!item.workerId);
 for(const furniture of candidates){
  const demolish=furniture.state==="demolition-planned",path=findPathToAdjacent(world,villager.x,villager.y,furniture.x,furniture.y);
  if(!path)continue;
  furniture.workerId=villager.id;villager.job={type:demolish?"furniture-demolish":"furniture-build",furnitureId:furniture.id,phase:"to-furniture",path,workTime:0,lastSavedBucket:Math.floor((furniture.constructionProgress||0)*4)};
  villager.path=path;return true;
 }
 return false;
}
function updateFurnitureJob(villager,world,dt,now){
 const layer=ensureConstructionLayer(world),job=villager.job,furniture=layer.furniture.find(item=>item.id===job.furnitureId);
 if(!furniture||furniture.workerId!==villager.id||(job.type==="furniture-build"&&furniture.state!=="planned"&&furniture.state!=="building")||(job.type==="furniture-demolish"&&furniture.state!=="demolition-planned")){releaseJob(villager,world);return true;}
 if(job.phase==="to-furniture"){
  if(!moveAlongPath(villager,world,dt))return false;
  job.phase=job.type==="furniture-demolish"?"demolish":"build";job.workTime=0;villager.action="work";villager.state="idle";
  if(job.type==="furniture-build")furniture.state="building";return true;
 }
 villager.action="work";villager.state="idle";villager.animationTime+=dt;job.workTime+=dt;
 if(job.phase==="build"){
  furniture.constructionProgress=Math.min(1,(furniture.constructionProgress||0)+dt/2.4);
  const bucket=Math.floor(furniture.constructionProgress*4);if(bucket>job.lastSavedBucket){job.lastSavedBucket=bucket;return true;}
  if(furniture.constructionProgress>=1){furniture.state="completed";delete furniture.workerId;villager.job=null;villager.path=[];villager.action=null;villager.state="idle";villager.nextDecision=now+700;return true;}
  return false;
 }
 if(job.phase==="demolish"&&job.workTime>=2.4){const index=layer.furniture.indexOf(furniture);if(index>=0)layer.furniture.splice(index,1);villager.job=null;villager.path=[];villager.action=null;villager.state="idle";villager.nextDecision=now+700;return true;}
 return false;
}

function assignResourceDemolitionJob(villager,world){
 const candidates=(world.nodes||[]).filter(node=>node.demolitionPlanned&&!node.demolitionWorkerId)
  .sort((a,b)=>(Math.abs(a.x-villager.x)+Math.abs(a.y-villager.y))-(Math.abs(b.x-villager.x)+Math.abs(b.y-villager.y)));
 for(const node of candidates){
  const path=findPathToAdjacent(world,villager.x,villager.y,node.x,node.y);
  if(!path)continue;
  node.demolitionWorkerId=villager.id;
  villager.job={type:"resource-demolish",nodeId:node.id,phase:"to-resource",path,workTime:0};
  villager.path=path;villager.target=null;return true;
 }
 return false;
}
function updateResourceDemolitionJob(villager,world,dt,now){
 const job=villager.job,node=(world.nodes||[]).find(item=>item.id===job.nodeId);
 if(!node||!node.demolitionPlanned||node.demolitionWorkerId!==villager.id){
  releaseJob(villager,world);return true;
 }
 if(job.phase==="to-resource"){
  if(!moveAlongPath(villager,world,dt))return false;
  job.phase="demolish";job.workTime=0;villager.action="work";villager.state="idle";return true;
 }
 if(job.phase==="demolish"){
  villager.action="work";villager.state="idle";villager.animationTime+=dt;job.workTime+=dt;
  const required=node.type==="tree"?5.2:node.type==="rock"?4.2:2.8;
  if(job.workTime<required)return false;
  const resource=node.type==="tree"?"wood":node.type==="rock"?"stone":"food";
  const amount=node.type==="tree"?Math.max(0,node.woodRemaining??3):node.type==="berry"?Math.max(0,node.foodRemaining??3):3;
  world.resources=world.resources||{wood:0,food:12,stone:8};
  world.resources[resource]=(world.resources[resource]||0)+amount;
  const index=world.nodes.findIndex(item=>item.id===node.id);
  if(index>=0)world.nodes.splice(index,1);
  const cell=cellAt(world,node.x,node.y);
  if(cell&&cell.nodeId===node.id){cell.nodeId=null;cell.buildable=["grass","clearing","dirt"].includes(cell.terrain);cell.movementCost=cell.terrain==="mud"?1.7:1;}
  villager.job=null;villager.path=[];villager.action=null;villager.carryType=null;
  villager.state="idle";villager.vx=0;villager.vy=0;villager.nextDecision=now+700;
  return true;
 }
 releaseJob(villager,world);return true;
}

function assignJob(villager, world, villagers=[]) {
  if(assignResourceDemolitionJob(villager,world))return true;
  if(assignWallJob(villager,world))return true;
  if(assignFurnitureJob(villager,world))return true;
  if(assignStumpClearJob(villager,world))return true;
  const layer=ensureConstructionLayer(world);
  const demolition=layer.foundations.find(tile=>tile.state==="demolition-planned"&&!tile.workerId);
  if(demolition){
    const path=findPathToAdjacent(world,villager.x,villager.y,demolition.x,demolition.y);
    if(path){demolition.workerId=villager.id;villager.job={type:"demolish",foundationId:demolition.id,phase:"to-site",path};villager.path=path;return true;}
  }
  const candidates=layer.foundations.filter(tile=>
    (tile.state==="planned"||tile.state==="building")&&!tile.workerId
  ).sort((a,b)=>Math.abs(a.x-villager.x)+Math.abs(a.y-villager.y)-Math.abs(b.x-villager.x)-Math.abs(b.y-villager.y));
  for(const tile of candidates){
    const required=tile.requiredMaterials?.wood??2,delivered=tile.deliveredMaterials?.wood??0;
    if(tile.state==="building"||delivered>=required){
      const path=findPathToAdjacent(world,villager.x,villager.y,tile.x,tile.y);
      if(path){tile.workerId=villager.id;tile.state="building";villager.job={type:"build",foundationId:tile.id,phase:"to-build-site",path,workTime:0,lastSavedBucket:Math.floor((tile.constructionProgress||0)*4)};villager.path=path;return true;}
      continue;
    }
    if(assignStoredMaterial(villager,world,"wood",{type:"build",foundationId:tile.id}))return true;
    const sources=nearestTreeCandidates(world,villager.x,villager.y)
    for(const node of sources.slice(0,18)){
      const path=findPathToAdjacent(world,villager.x,villager.y,node.x,node.y);
      if(!path)continue;
      tile.workerId=villager.id;
      villager.job={type:"build",foundationId:tile.id,nodeId:node.id,phase:"to-tree",path,workTime:0};
      villager.path=path;return true;
    }
  }
  if(assignStorageJob(villager,world,villagers))return true;
  return false;
}

function updateJob(villager, world, dt, now) {
  if(villager.job?.type==="sleep")return updateSleepJob(villager,world,dt,now);
  if(villager.job?.type==="eat")return updateEatJob(villager,world,dt,now);
  if(villager.job?.wallId)return updateWallJob(villager,world,dt,now);
  if(villager.job?.furnitureId)return updateFurnitureJob(villager,world,dt,now);
  if(villager.job?.type==="stump-clear")return updateStumpClearJob(villager,world,dt,now);
  if(villager.job?.type==="resource-demolish")return updateResourceDemolitionJob(villager,world,dt,now);
  if(villager.job?.type==="store-resource")return updateStorageJob(villager,world,dt,now);
  const layer=ensureConstructionLayer(world),job=villager.job;
  const tile=layer.foundations.find(item=>item.id===job.foundationId);
  if(!tile||tile.workerId!==villager.id||
    (job.type==="build"&&tile.state!=="planned"&&tile.state!=="building")||
    (job.type==="demolish"&&tile.state!=="demolition-planned")){
    releaseJob(villager,world);return true;
  }
  if(job.phase==="to-storage-pickup"){
    if(!moveAlongPath(villager,world,dt))return false;
    const room=layer.rooms.find(item=>item.id===job.storageRoomId),slot=room?.storageSlots?.find(item=>item.x===job.slotX&&item.y===job.slotY);
    if(!slot||slot.workerId!==villager.id||slot.item!=="wood"||slot.count<=0){releaseJob(villager,world);return true;}
    slot.count--;if(slot.count===0)slot.item=null;delete slot.workerId;
    world.resources=world.resources||{wood:0,food:12,stone:8};world.resources.wood=(world.resources.wood||0)+1;
    villager.carryType="wood";villager.action="carry";job.phase="to-site";job.path=findPathToAdjacent(world,villager.x,villager.y,tile.x,tile.y);villager.path=job.path||[];
    if(!job.path){releaseJob(villager,world);return true;}return true;
  }
  if(job.phase==="to-tree"||job.phase==="to-site"||job.phase==="to-build-site"){
    if(!moveAlongPath(villager,world,dt))return false;
    if(job.phase==="to-tree"){job.phase="harvest";job.workTime=0;villager.action="work";villager.state="idle";return true;}
    if(job.phase==="to-site"){
      if(job.type==="demolish"){job.phase="demolish";job.workTime=0;villager.action="work";villager.state="idle";return true;}
      job.phase="deliver";job.workTime=0;villager.state="idle";return true;
    }
    if(job.phase==="to-build-site"){job.phase="build";villager.action="work";villager.state="idle";return true;}
  }
  if(job.phase==="harvest"){
    const node=world.nodes.find(item=>item.id===job.nodeId);
    if(!node||(node.woodRemaining??3)<=0){releaseJob(villager,world);return true;}
    villager.action="work";villager.state="idle";job.workTime+=dt;villager.animationTime+=dt;
    if(job.workTime<1.6)return false;
    job.workTime=0;node.woodRemaining=Math.max(0,(node.woodRemaining??3)-1);
    node.stage=Math.min(3,3-node.woodRemaining);
    world.resources=world.resources||{wood:0,food:12,stone:8};world.resources.wood=(world.resources.wood||0)+1;
    villager.action="carry";villager.carryType="wood";job.phase="to-site";
    job.path=findPathToAdjacent(world,villager.x,villager.y,tile.x,tile.y);villager.path=job.path||[];
    if(!job.path){releaseJob(villager,world);return true;}
    return true;
  }
  if(job.phase==="deliver"){
    job.workTime+=dt;villager.state="idle";
    if(job.workTime<0.75)return false;
    world.resources=world.resources||{wood:0,food:12,stone:8};
    world.resources.wood=Math.max(0,(world.resources.wood||0)-1);
    tile.deliveredMaterials=tile.deliveredMaterials||{wood:0};tile.deliveredMaterials.wood=(tile.deliveredMaterials.wood||0)+1;
    villager.carryType=null;villager.action=null;job.workTime=0;
    const required=tile.requiredMaterials?.wood??2;
    if(tile.deliveredMaterials.wood>=required){tile.state="building";job.phase="build";villager.action="work";}
    else{
      const sources=nearestTreeCandidates(world,villager.x,villager.y)
      let found=null;
      for(const node of sources.slice(0,18)){const path=findPathToAdjacent(world,villager.x,villager.y,node.x,node.y);if(path){found={node,path};break;}}
      if(!found){releaseJob(villager,world);return true;}
      job.nodeId=found.node.id;job.phase="to-tree";job.path=found.path;villager.path=found.path;
    }
    return true;
  }
  if(job.phase==="build"){
    villager.action="work";villager.state="idle";villager.animationTime+=dt;
    tile.state="building";tile.constructionProgress=Math.min(1,(tile.constructionProgress||0)+dt/4.5);
    const bucket=Math.floor(tile.constructionProgress*4);
    if(bucket>job.lastSavedBucket){job.lastSavedBucket=bucket;return true;}
    if(tile.constructionProgress>=1){tile.state="completed";delete tile.workerId;villager.job=null;villager.action=null;villager.carryType=null;villager.state="idle";villager.nextDecision=now+900;return true;}
    return false;
  }
  if(job.phase==="demolish"){
    villager.action="work";villager.state="idle";villager.animationTime+=dt;job.workTime+=dt;
    if(job.workTime<3)return false;
    layer.foundations.splice(layer.foundations.indexOf(tile),1);
    world.resources=world.resources||{wood:0,food:12,stone:8};world.resources.wood=(world.resources.wood||0)+1;
    villager.job=null;villager.action=null;villager.state="idle";villager.nextDecision=now+900;return true;
  }
  return false;
}

function chooseDestination(villager, world, now) {
  for (let attempt = 0; attempt < 14; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const distance = 1.1 + Math.random() * 2.5;
    const x = villager.homeX + Math.cos(angle) * distance;
    const y = villager.homeY + Math.sin(angle) * distance;
    if (Math.hypot(x - villager.x, y - villager.y) < 0.7) continue;
    if (canOccupy(world, x, y)) {
      villager.target = { x, y };
      villager.nextDecision = now;
      return;
    }
  }
  villager.target = null;
  villager.nextDecision = now + 900;
}

function reconcileWorkerReservations(villagers,world){
 const foundationWorkers=new Set(),wallWorkers=new Set(),furnitureWorkers=new Set(),sleepingWorkers=new Set();
 const stumpWorkers=new Set(),foodWorkers=new Set(),demolitionWorkers=new Set(),storageWorkers=new Set();
 for(const person of villagers){
  const job=person.job;if(!job)continue;
  if(job.foundationId!=null)foundationWorkers.add(job.foundationId);
  if(job.wallId!=null)wallWorkers.add(job.wallId);
  if(job.furnitureId!=null)furnitureWorkers.add(job.furnitureId);
  if(job.sleepingMatId!=null)sleepingWorkers.add(job.sleepingMatId+":"+person.id);
  if(job.stumpNodeId!=null)stumpWorkers.add(job.stumpNodeId);
  if(job.foodNodeId!=null)foodWorkers.add(job.foodNodeId);
  if(job.type==="resource-demolish"&&job.nodeId!=null)demolitionWorkers.add(job.nodeId);
  if(job.storageRoomId!=null)storageWorkers.add(job.storageRoomId+":"+job.slotX+":"+job.slotY);
 }
 const layer=ensureConstructionLayer(world);
 for(const tile of layer.foundations||[])if(tile.workerId&&!foundationWorkers.has(tile.id))delete tile.workerId;
 for(const wall of layer.walls||[])if(wall.workerId&&!wallWorkers.has(wall.id))delete wall.workerId;
 for(const furniture of layer.furniture||[]){
  if(furniture.workerId&&!furnitureWorkers.has(furniture.id))delete furniture.workerId;
  if(furniture.sleepingVillagerId&&!sleepingWorkers.has(furniture.id+":"+furniture.sleepingVillagerId))delete furniture.sleepingVillagerId;
 }
 for(const room of layer.rooms||[])for(const slot of room.storageSlots||[])
  if(slot.workerId&&!storageWorkers.has(room.id+":"+slot.x+":"+slot.y))delete slot.workerId;
 for(const node of world.nodes||[]){
  if(node.stumpWorkerId&&!stumpWorkers.has(node.id))delete node.stumpWorkerId;
  if(node.foodWorkerId&&!foodWorkers.has(node.id))delete node.foodWorkerId;
  if(node.demolitionWorkerId&&!demolitionWorkers.has(node.id))delete node.demolitionWorkerId;
 }
}

export function areAllVillagersSleeping(villagers){
 return Array.isArray(villagers)&&villagers.length>0&&villagers.every(villager=>villager.job?.type==="sleep"&&villager.job.phase==="sleeping"&&villager.action==="sleep");
}

export function updateVillagers(villagers, world, deltaSeconds, now) {
  if(now-lastReservationReconcileAt>=1000){reconcileWorkerReservations(villagers,world);lastReservationReconcileAt=now;}
  const dt=Math.min(0.15,Math.max(0,deltaSeconds));let changed=false;
  for(const villager of villagers){
    // Preserve the previous simulation position for smooth display-rate
    // interpolation between fixed 30 Hz movement updates.
    villager.renderPrevX=villager.x;
    villager.renderPrevY=villager.y;
    // Needs are remaining capacity: 100 is fully satisfied. Active jobs
    // are more strenuous than idle wandering, so sustained work consumes
    // food and rest faster. Rates use simulation time (pause/speed aware).
    villager.needs ||= {hunger:100,rest:100};
    const oldHunger=Math.ceil(villager.needs.hunger),oldRest=Math.ceil(villager.needs.rest);
    const workPhase=["harvest","build","demolish","deliver","clear-stump","demolish"].includes(villager.job?.phase);
    const working=!!villager.job&&villager.job.type!=="eat"&&(villager.action==="work"||workPhase);
    const moving=!working&&(!!villager.path?.length||villager.state==="move");
    const sleeping=villager.job?.type==="sleep"&&villager.job.phase==="sleeping";
    const hungerRate=sleeping?0.025:working?0.18:moving?0.09:0.06;
    const restRate=working?0.105:moving?0.055:0.035;
    const restTendency=REST_TENDENCIES[villager.restTendency]||REST_TENDENCIES.average;
    villager.needs.hunger=Math.max(0,villager.needs.hunger-dt*hungerRate);
    const sleepingMat=sleeping&&villager.job.sleepingMatId?ensureConstructionLayer(world).furniture.find(item=>item.id===villager.job.sleepingMatId&&item.state==="completed"):null;
    const sleepingInRoom=!!sleepingMat&&isCompletedRoomAt(world,sleepingMat.x+Math.floor((sleepingMat.width||2)/2),sleepingMat.y+Math.floor((sleepingMat.height||1)/2));
    const sleepRecoveryRate=sleepingMat?(sleepingInRoom?0.48:0.34):0.21;
    villager.needs.rest=sleeping
      ?Math.min(100,villager.needs.rest+dt*sleepRecoveryRate*restTendency.recovery)
      :Math.max(0,villager.needs.rest-dt*restRate*restTendency.depletion);
    if(Math.ceil(villager.needs.hunger)!==oldHunger||Math.ceil(villager.needs.rest)!==oldRest)changed=true;
    // Food is an urgent survival priority. Interrupt non-carrying work when
    // hunger is critical; finish an item already being carried before eating.
    const wantsFood=!!villager.eatRequested||villager.needs.hunger<=25;
    if(wantsFood&&villager.job?.type!=="eat"&&!villager.carryType&&now>=(villager.nextEatAttempt||0)){
      const foodAvailable=(world.resources?.food||0)>0||!!findStoredFoodSlot(world)||!!findBerryFoodNode(world,villager.x,villager.y);
      if(!foodAvailable){
        villager.eatRequested=false;villager.nextEatAttempt=now+5000;
      }else{
        if(villager.job)releaseJob(villager,world);
        if(assignEatJob(villager,world)){villager.eatRequested=false;changed=true;}
        else{villager.eatRequested=false;villager.nextEatAttempt=now+5000;}
      }
    }
    // Night routine: finish anything already being carried, but interrupt
    // ordinary work and wandering so settlers can find a free sleeping mat.
    if(villager.job?.type==="sleep"&&!isNight(world)){releaseJob(villager,world);changed=true;}
    if(isNight(world)&&villager.job?.type!=="sleep"&&villager.job?.type!=="eat"&&!villager.carryType){
      if(villager.job)releaseJob(villager,world);
      if(assignSleepJob(villager,world))changed=true;
    }
    if(!villager.job)assignJob(villager,world,villagers);
    if(villager.job){if(updateJob(villager,world,dt,now))changed=true;continue;}
    if(!villager.target&&now>=villager.nextDecision)chooseDestination(villager,world,now);
    if(!villager.target){
      const drag=1-Math.exp(-3.8*dt);
      villager.vx+=(0-villager.vx)*drag;villager.vy+=(0-villager.vy)*drag;
      if(Math.hypot(villager.vx,villager.vy)>0.035){
        const nx=villager.x+villager.vx*dt,ny=villager.y+villager.vy*dt;
        if(canOccupy(world,nx,ny)){villager.x=nx;villager.y=ny;}
        else{villager.vx=0;villager.vy=0;}
        villager.state="move";
        villager.facing=Math.abs(villager.vx)>Math.abs(villager.vy)?(villager.vx<0?"west":"east"):(villager.vy>0?"south":"north");
      }else{villager.vx=0;villager.vy=0;villager.state="idle";}
      villager.animationTime+=dt;continue;
    }
    const distance=Math.hypot(villager.target.x-villager.x,villager.target.y-villager.y);
    if(distance<0.075&&Math.hypot(villager.vx,villager.vy)<0.16){
      villager.x=villager.target.x;villager.y=villager.target.y;villager.vx=0;villager.vy=0;
      villager.target=null;villager.state="idle";villager.nextDecision=now+700+Math.random()*1500;continue;
    }
    if(!steerMovement(villager,world,villager.target.x,villager.target.y,dt,0.78)){
      villager.target=null;villager.nextDecision=now+500;
    }
  }
  return changed;
}

export function directionRow(direction) {
  return Math.max(0, DIRECTIONS.indexOf(direction));
}
