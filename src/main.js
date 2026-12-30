import{TICKS_PER_SECOND,START_TIME_TICKS,getClockParts}from"./time.js";import{Camera}from"./camera.js";import{generateWorld,makeSeed,placeBuilding,placeFoundationDraft,confirmFoundationDrafts,removeBlueprintAt,removeFoundationOrMarkDemolitionAt,placeWallDraft,confirmWallDrafts,removeWallOrMarkDemolitionAt,placeDoorDraft,confirmDoorDrafts,removeDoorOrMarkDemolitionAt,placeFurniture,removeFurnitureOrMarkDemolitionAt,designateResourceDemolition,designateStorageRoomAt,getRoomStatus}from"./world.js";import{BUILDINGS,renderWorld}from"./renderer.js";import{loadWorld,saveWorld}from"./storage.js";import{loadGameAssets}from"./assets.js";import{createVillagers,updateVillagers,areAllVillagersSleeping,requestVillagerEatFromStorage,getHousingNeeds}from"./villagers.js";
const loadingVisualsReady=Promise.all([...document.querySelectorAll("#loading-screen img")].map(image=>{if(typeof image.decode==="function")return image.decode().catch(()=>undefined);if(image.complete)return Promise.resolve();return new Promise(resolve=>{image.addEventListener("load",resolve,{once:true});image.addEventListener("error",resolve,{once:true});});}));
const canvas=document.getElementById("world"),ctx=canvas.getContext("2d",{alpha:false}),camera=new Camera();
// iOS Safari exposes proprietary gesture events for page pinch zoom. Cancel those at the document level; the canvas pointer handlers below continue to own the in-game camera pinch and pan.
function preventNativePageZoom(event){event.preventDefault();}
for(const type of ["gesturestart","gesturechange","gestureend"])document.addEventListener(type,preventNativePageZoom,{passive:false});
document.addEventListener("dblclick",preventNativePageZoom,{passive:false});
document.addEventListener("wheel",event=>{if(event.ctrlKey||event.metaKey)event.preventDefault();},{passive:false});
document.addEventListener("keydown",event=>{if((event.ctrlKey||event.metaKey)&&(["+","=","-","_","0"].includes(event.key)||["NumpadAdd","NumpadSubtract","Numpad0"].includes(event.code)))event.preventDefault();});const loadedWorld=loadWorld();let world=loadedWorld||generateWorld(makeSeed()),assets=null,selectedType=null,selectedDoorType="timber-swing",destroyFoundationMode=false,destroyWallMode=false,destroyDoorMode=false,destroyFurnitureMode=false,selectedRoomId=null,foodSelectionMode=false,rotation=0,previewCell={x:31,y:31},toastStamp=0,dirty=false,renderQueued=false;const pointers=new Map();const villagers=createVillagers(world);let gesture=null,lastFrameTime=0,loopActive=false,simulationPaused=false,simulationSpeed=1,selectedVillagerId=null,selectedGroundItem=null,selectedWorldNodeId=null,followResumeAt=0,lastVillagerPanelState="";
const toastEl=document.getElementById("toast"),panel=document.getElementById("build-panel"),placementHint=document.getElementById("placement-hint");
const perfDiagnostics=new URLSearchParams(location.search).has("perf");
if(perfDiagnostics)window.__cragholdPerfDiagnostics=true;
const perfSamples=Array(600);let perfSampleCount=0,perfSampleCursor=0,lastPerfReport=0;
function updateGameClock(){
 const {day,hour,minute}=getClockParts(world.gameTimeTicks);
 const dayNode=document.getElementById("game-day"),clockNode=document.getElementById("game-clock"),periodNode=document.getElementById("game-period");
 if(dayNode)dayNode.textContent=String(day).padStart(2,"0");
 if(clockNode)clockNode.textContent=(hour%12||12)+":"+String(minute).padStart(2,"0");
 if(periodNode)periodNode.textContent=hour<12?"AM":"PM";
}
updateGameClock();
document.getElementById("seed-label").textContent="WORLD "+String(world.seed).padStart(6,"0").slice(-6);camera.resize(canvas.clientWidth,canvas.clientHeight);camera.centerOnWorld(32*32,32*32);
function toast(message){toastEl.textContent=message;toastEl.classList.add("show");const stamp=++toastStamp;window.setTimeout(()=>{if(stamp===toastStamp)toastEl.classList.remove("show");},1800);}
function selectedVillager(){return villagers.find(villager=>villager.id===selectedVillagerId)||null;}
function updateVillagerPanel(){
 const villager=selectedVillager();if(!villager)return;
 const needs=villager.needs||{hunger:100,rest:100},hunger=Math.max(0,Math.min(100,Math.round(needs.hunger??100))),rest=Math.max(0,Math.min(100,Math.round(needs.rest??100)));
 const name=villager.name||("Cave Person "+String(villager.id).padStart(2,"0")),role=villager.species==="female"?"Tribe member · Female":"Tribe member · Male";
 const restTrait=({heavy:"Heavy Sleeper",light:"Light Sleeper",average:"Average"})[villager.restTendency]||"Average";
 const housing=getHousingNeeds(world),warnings=[];
 if(!housing.bed)warnings.push("NEEDS A BED");
 if(!housing.room)warnings.push("NEEDS A ROOM");
 const signature=[villager.id,name,role,restTrait,hunger,rest,warnings.join(",")].join("|");if(signature===lastVillagerPanelState)return;lastVillagerPanelState=signature;
 document.getElementById("villager-name").textContent=name;document.getElementById("villager-role").textContent=role+" · "+restTrait;
 const housingWarnings=document.getElementById("villager-housing-warnings");housingWarnings.innerHTML=warnings.map(warning=>"<span>"+warning+"</span>").join("");housingWarnings.hidden=warnings.length===0;
 for(const [key,value] of [["hunger",hunger],["rest",rest]]){
  const fill=document.getElementById(key+"-fill"),number=document.getElementById(key+"-value");
  fill.style.width=value+"%";fill.classList.toggle("low",value<=25);number.textContent=value+"%";
 }
}
function selectedGroundItemSlot(){
 if(!selectedGroundItem)return null;
 const room=world.construction?.rooms?.find(entry=>entry.id===selectedGroundItem.roomId);
 const slot=room?.storageSlots?.find(entry=>entry.x===selectedGroundItem.x&&entry.y===selectedGroundItem.y&&entry.count>0);
 return slot?{room,slot}:null;
}
function updateGroundItemPanel(){
 const selected=selectedGroundItemSlot();if(!selected){selectedGroundItem=null;document.getElementById("ground-item-panel").hidden=true;return;}
 const {room,slot}=selected,name=slot.item==="wood"?"Wood":slot.item==="stone"?"Stone":"Berries",count=Math.max(0,slot.count||0);
 document.getElementById("ground-item-name").textContent=name;
 document.getElementById("ground-item-location").textContent=room.name||"Storage Room";
 document.getElementById("ground-item-count").textContent=count+" / 50";
 document.getElementById("ground-item-fill").style.width=Math.min(100,count/50*100)+"%";
 document.getElementById("ground-item-panel").hidden=false;
}
function selectGroundItem(room,slot){
 selectedWorldNodeId=null;document.getElementById("world-object-panel").hidden=true;selectedVillagerId=null;selectedGroundItem={roomId:room.id,x:slot.x,y:slot.y};lastVillagerPanelState="";
 for(const person of villagers)person.selected=false;
 document.getElementById("villager-panel").hidden=true;
 foodSelectionMode=false;
 const eatButton=document.getElementById("villager-eat");if(eatButton){eatButton.textContent="✦ EAT";eatButton.setAttribute("aria-pressed","false");}
 updateGroundItemPanel();requestRender();
}
function findGroundItemAt(point){
 const cell=camera.screenToGrid(point.x,point.y);
 for(const room of world.construction?.rooms||[]){
  if(room.type!=="storage")continue;
  const slot=(room.storageSlots||[]).find(entry=>entry.x===cell.x&&entry.y===cell.y&&entry.item&&entry.count>0);
  if(slot)return {room,slot};
 }
 return null;
}
function findWorldNodeAt(point){
 const cell=camera.screenToGrid(point.x,point.y);
 return (world.nodes||[]).find(node=>node.x===cell.x&&node.y===cell.y)||null;
}
function selectWorldNode(node){
 selectedVillagerId=null;selectedGroundItem=null;selectedWorldNodeId=node?.id??null;lastVillagerPanelState="";
 for(const person of villagers)person.selected=false;
 document.getElementById("villager-panel").hidden=true;
 document.getElementById("ground-item-panel").hidden=true;
 const panel=document.getElementById("world-object-panel");
 if(!node){panel.hidden=true;requestRender();return;}
 const type=node.type==="tree"?"Tree":node.type==="rock"?"Rock formation":"Berry bush";
 const resource=node.type==="tree"?"Wood":node.type==="rock"?"Stone":"Berries";
 const amount=node.type==="tree"?Math.max(0,node.woodRemaining??3):node.type==="berry"?Math.max(0,node.foodRemaining??3):3;
 document.getElementById("world-object-name").textContent=type;
 document.getElementById("world-object-location").textContent=node.demolitionPlanned?"Designated · awaiting worker":"Wilderness resource";
 document.getElementById("world-object-yield").textContent=amount+" "+resource.toLowerCase();
 document.getElementById("world-object-destroy").disabled=amount<=0;
 document.getElementById("world-object-destroy").textContent=amount>0?"DESTROY OBJECT":"NO RESOURCES LEFT";
 panel.hidden=false;requestRender();
}
function destroySelectedWorldNode(){
 const node=world.nodes.find(item=>item.id===selectedWorldNodeId);
 if(!node){toast("That object is no longer there");selectWorldNode(null);return;}
 if(villagers.some(person=>person.job&&(person.job.nodeId===selectedWorldNodeId||person.job.foodNodeId===selectedWorldNodeId||person.job.stumpNodeId===selectedWorldNodeId))){
  toast("A cave person is already working on this resource");return;
 }
 const result=designateResourceDemolition(world,selectedWorldNodeId);
 if(!result.valid){toast(result.reason);return;}
 dirty=true;save();requestRender();
 const button=document.getElementById("world-object-destroy");
 button.textContent=node.demolitionPlanned?"CANCEL DESTRUCTION":"DESIGNATE DESTRUCTION";
 document.getElementById("world-object-location").textContent=node.demolitionPlanned?"Designated · awaiting worker":"Wilderness resource";
 toast(node.demolitionPlanned?"Destruction designated · awaiting a cave person":"Destruction designation cancelled");
}

function selectVillager(villager){
 selectedWorldNodeId=null;document.getElementById("world-object-panel").hidden=true;selectedVillagerId=villager?.id??null;selectedGroundItem=null;document.getElementById("ground-item-panel").hidden=true;lastVillagerPanelState="";foodSelectionMode=false;const eatButton=document.getElementById("villager-eat");if(eatButton){eatButton.textContent="✦ EAT";eatButton.setAttribute("aria-pressed","false");}
 for(const person of villagers)person.selected=person.id===selectedVillagerId;
 const display=document.getElementById("villager-panel");display.hidden=!villager;
 if(villager){followResumeAt=0;updateVillagerPanel();}
 requestRender();
}
function findVillagerAt(point){
 let nearest=null,best=Infinity;
 for(const villager of villagers){
  const sx=(villager.x*32-camera.x)*camera.zoom,sy=(villager.y*32-camera.y)*camera.zoom;
  const distance=Math.hypot(point.x-sx,point.y-sy),radius=Math.max(19,30*camera.zoom);
  if(distance<=radius&&distance<best){nearest=villager;best=distance;}
 }
 return nearest;
}
function updateCameraFollow(dt,renderAlpha=1){
 const villager=selectedVillager();if(!villager||performance.now()<followResumeAt)return;
 const worldX=Number.isFinite(villager.renderPrevX)?villager.renderPrevX+(villager.x-villager.renderPrevX)*renderAlpha:villager.x;
 const worldY=Number.isFinite(villager.renderPrevY)?villager.renderPrevY+(villager.y-villager.renderPrevY)*renderAlpha:villager.y;
 const targetX=worldX*32-camera.width/(2*camera.zoom),targetY=worldY*32-camera.height/(2*camera.zoom);
 const blend=1-Math.exp(-7*Math.max(0,dt));
 camera.x+=(targetX-camera.x)*blend;camera.y+=(targetY-camera.y)*blend;
}
function updateResources(){const stock={...(world.resources||{wood:0,food:12,stone:8})};for(const room of world.construction?.rooms||[])for(const slot of room.storageSlots||[])if(slot.item&&slot.count>0)stock[slot.item]=(stock[slot.item]||0)+slot.count;document.getElementById("wood-count").textContent=String(stock.wood||0);document.getElementById("food-count").textContent=String(stock.food||0);document.getElementById("stone-count").textContent=String(stock.stone||0);}
function setBuildMode(type,doorType=selectedDoorType){if(type==="door")selectedDoorType=doorType;selectedType=type;destroyFoundationMode=false;destroyWallMode=false;destroyDoorMode=false;destroyFurnitureMode=false;rotation=0;const hasDrafts=type==="wall"?world.construction?.wallDrafts?.length:type==="door"?world.construction?.doorDrafts?.length:world.construction?.foundationDrafts?.length;document.getElementById("confirm-blueprint").hidden=!hasDrafts;document.getElementById("confirm-blueprint").textContent=type==="wall"?"✓ CONFIRM WALL PLAN":type==="door"?"✓ CONFIRM DOOR PLAN":"✓ CONFIRM PLAN";document.getElementById("blueprint-controls").hidden=type!=="foundation"&&type!=="wall"&&type!=="door";placementHint.hidden=!type;placementHint.textContent=type==="foundation"?"DRAG TO PAN · TAP TILE TO PLACE":type==="wall"?"TAP ANY CLEAR TILE TO PLACE A WALL":type==="door"?"PLACE IN A GAP BETWEEN TWO OPPOSING WALLS":type==="room-storage"?"TAP INSIDE A FULLY ENCLOSED ROOM":type==="sleeping-mat"?"TAP TO PLACE · ROTATE FOR 2-TILE DIRECTION":"DRAG TO PAN · TAP TO PLACE";document.getElementById("rotate-build").hidden=type!=="sleeping-mat";document.getElementById("cancel-build").disabled=!type;document.getElementById("build-toggle").classList.toggle("active",!type);document.getElementById("destroy-foundations").classList.remove("active");document.getElementById("destroy-walls").classList.remove("active");document.getElementById("destroy-doors")?.classList.remove("active");document.getElementById("destroy-furniture")?.classList.remove("active");if(type){panel.hidden=true;toast(type==="wall"?"Choose any clear, unoccupied tile for a wall":type==="door"?"Choose an opening between two opposing wall tiles":type==="room-storage"?"Tap inside the enclosed room to designate it":"Position the construction blueprint");}requestRender();}
function setDestroyFoundationMode(){selectedType=null;destroyFurnitureMode=false;destroyFoundationMode=true;destroyWallMode=false;destroyDoorMode=false;document.getElementById("blueprint-controls").hidden=true;placementHint.hidden=false;placementHint.textContent="TAP A FOUNDATION OR BLUEPRINT TO DESTROY";document.getElementById("rotate-build").hidden=true;document.getElementById("cancel-build").disabled=false;document.getElementById("build-toggle").classList.remove("active");document.getElementById("destroy-foundations").classList.add("active");document.getElementById("destroy-walls").classList.remove("active");document.getElementById("destroy-doors").classList.remove("active");document.getElementById("destroy-furniture").classList.remove("active");panel.hidden=true;toast("Select a foundation or foundation blueprint");requestRender();}
function setDestroyWallMode(){selectedType=null;destroyFurnitureMode=false;destroyFoundationMode=false;destroyWallMode=true;destroyDoorMode=false;document.getElementById("blueprint-controls").hidden=true;placementHint.hidden=false;placementHint.textContent="TAP A WALL TILE TO DESTROY";document.getElementById("rotate-build").hidden=true;document.getElementById("cancel-build").disabled=false;document.getElementById("build-toggle").classList.remove("active");document.getElementById("destroy-walls").classList.add("active");document.getElementById("destroy-foundations").classList.remove("active");document.getElementById("destroy-doors").classList.remove("active");document.getElementById("destroy-furniture").classList.remove("active");panel.hidden=true;toast("Select a wall tile or wall blueprint");requestRender();}
function destroyFoundationAt(point){const cell=camera.screenToGrid(point.x,point.y);const result=removeFoundationOrMarkDemolitionAt(world,cell.x,cell.y);if(!result){toast("No foundation at this tile");return;}dirty=true;save();if(result.action==="removed-blueprint")toast("Foundation blueprint removed");else if(result.action==="marked-demolition")toast("Foundation marked for demolition");else toast("Demolition designation cancelled");requestRender();}
function destroyWallAt(point){const cell=camera.screenToGrid(point.x,point.y);const result=removeWallOrMarkDemolitionAt(world,cell.x,cell.y);if(!result){toast("No wall at this tile");return;}dirty=true;save();if(result.action==="removed-blueprint")toast("Wall blueprint removed");else if(result.action==="marked-demolition")toast("Wall marked for demolition");else toast("Demolition designation cancelled");requestRender();}
function setDestroyDoorMode(){selectedType=null;destroyFurnitureMode=false;destroyFoundationMode=false;destroyWallMode=false;destroyDoorMode=true;document.getElementById("blueprint-controls").hidden=true;placementHint.hidden=false;placementHint.textContent="TAP A DOOR TO DESTROY";document.getElementById("rotate-build").hidden=true;document.getElementById("cancel-build").disabled=false;document.getElementById("build-toggle").classList.remove("active");document.getElementById("destroy-doors").classList.add("active");document.getElementById("destroy-foundations").classList.remove("active");document.getElementById("destroy-walls").classList.remove("active");document.getElementById("destroy-furniture").classList.remove("active");panel.hidden=true;toast("Select a door or door blueprint");requestRender();}
function destroyDoorAt(point){const cell=camera.screenToGrid(point.x,point.y);const result=removeDoorOrMarkDemolitionAt(world,cell.x,cell.y);if(!result){toast("No door at this tile");return;}dirty=true;save();toast(result.action==="removed-blueprint"?"Door blueprint removed":result.action==="marked-demolition"?"Door marked for demolition":"Door demolition cancelled");requestRender();}

function setDestroyFurnitureMode(){selectedType=null;destroyFoundationMode=false;destroyWallMode=false;destroyDoorMode=false;destroyFurnitureMode=true;document.getElementById("blueprint-controls").hidden=true;placementHint.hidden=false;placementHint.textContent="TAP A SLEEPING MAT TO DESTROY";document.getElementById("rotate-build").hidden=true;document.getElementById("cancel-build").disabled=false;document.getElementById("build-toggle").classList.remove("active");for(const id of ["destroy-foundations","destroy-walls","destroy-doors"])document.getElementById(id).classList.remove("active");document.getElementById("destroy-furniture").classList.add("active");panel.hidden=true;toast("Select a sleeping mat to destroy");requestRender();}
function destroyFurnitureAt(point){const cell=camera.screenToGrid(point.x,point.y),result=removeFurnitureOrMarkDemolitionAt(world,cell.x,cell.y);if(!result){toast("No sleeping mat at this tile");return;}dirty=true;save();toast(result.action==="removed-blueprint"?"Sleeping mat plan removed":result.action==="marked-demolition"?"Sleeping mat marked for demolition":"Sleeping mat demolition cancelled");requestRender();}
function updateRoomPanel(roomId=selectedRoomId){
 const host=document.getElementById("room-status");if(!host)return;
 const rooms=(world.construction?.rooms||[]).filter(room=>room.type==="storage");
 const room=rooms.find(item=>item.id===roomId)||rooms[rooms.length-1];
 selectedRoomId=room?.id??null;
 if(!room){host.innerHTML='<div class="room-empty">No rooms designated yet. Build a complete wall enclosure, add a doorway and finish its floor, then choose Storage Room and tap inside.</div>';return;}
 const status=getRoomStatus(world,room),capacity=status.storageSlots.length*50,used=status.storageSlots.reduce((sum,slot)=>sum+(slot.count||0),0);
 host.innerHTML='<div class="room-status-heading"><strong>Storage Room</strong><span class="room-state '+(status.active?'ready':'pending')+'">'+(status.active?'OPERATIONAL':'REQUIREMENTS')+'</span></div><ul class="room-requirements">'+status.requirements.map(item=>'<li class="'+(item.met?'met':'missing')+'"><span>'+(item.met?'✓':'○')+'</span><span><strong>'+item.label+'</strong><small>'+item.detail+'</small></span></li>').join('')+'</ul><div class="room-capacity">'+(status.active?used+' / '+capacity+' storage capacity · '+status.storageSlots.length+' floor slots':'Storage activates when all requirements are met')+'</div>';
}function drawCatalog(){document.querySelectorAll("[data-build-category]").forEach(button=>button.addEventListener("click",()=>{if(button.disabled)return;document.querySelectorAll("[data-build-category]").forEach(tab=>tab.classList.toggle("active",tab===button));document.getElementById("build-list").hidden=button.dataset.buildCategory!=="foundations";document.getElementById("wall-build-list").hidden=button.dataset.buildCategory!=="walls";document.getElementById("door-build-list").hidden=button.dataset.buildCategory!=="doors";document.getElementById("room-build-list").hidden=button.dataset.buildCategory!=="rooms";document.getElementById("furniture-build-list").hidden=button.dataset.buildCategory!=="furniture";if(button.dataset.buildCategory==="rooms")updateRoomPanel();}));document.getElementById("place-foundations").addEventListener("click",()=>setBuildMode("foundation"));document.getElementById("destroy-foundations").addEventListener("click",setDestroyFoundationMode);document.getElementById("place-walls").addEventListener("click",()=>setBuildMode("wall"));document.getElementById("destroy-walls").addEventListener("click",setDestroyWallMode);document.getElementById("place-timber-swing-door").addEventListener("click",()=>setBuildMode("door","timber-swing"));document.getElementById("destroy-doors").addEventListener("click",setDestroyDoorMode);document.getElementById("designate-storage-room").addEventListener("click",()=>setBuildMode("room-storage"));document.getElementById("place-sleeping-mat").addEventListener("click",()=>setBuildMode("sleeping-mat"));document.getElementById("destroy-furniture").addEventListener("click",setDestroyFurnitureMode);}
function currentPreview(){return foodSelectionMode?{type:"food-selection"}:selectedType?{...previewCell,type:selectedType,doorType:selectedDoorType,rotation}:null;}
function requestRender(){
 // The active game loop already renders once per display frame. Avoid
 // scheduling a second full canvas render for every pointer/UI event.
 if(loopActive||renderQueued)return;
 renderQueued=true;
 requestAnimationFrame(time=>{renderQueued=false;renderWorld(ctx,canvas,camera,world,currentPreview(),assets,time,villagers,selectedGroundItem,1,selectedWorldNodeId);});
}
const SIMULATION_STEP=1/30;
let simulationAccumulator=0,lastClockSaveAt=0,lastGameClockDisplayAt=0,lastInspectionUpdateAt=0,lastResourceDisplayAt=0,resourcesDirty=false;
function gameLoop(time){
 if(!loopActive||document.hidden)return;
 const rawFrameMs=lastFrameTime?Math.max(0,time-lastFrameTime):0;
 const elapsedDt=Math.min(.15,rawFrameMs/1000),frameDt=Math.min(.05,elapsedDt);
 lastFrameTime=time;
 if(perfDiagnostics)window.__cragholdSimulationLastMs=0;
 if(!simulationPaused){
  // Keep AI/pathfinding and needs updates on a bounded 30 Hz simulation clock.
  // Rendering and camera follow remain on requestAnimationFrame for fluid input.
  simulationAccumulator=Math.min(.15,simulationAccumulator+elapsedDt);
  // Never run multiple AI/pathfinding steps in one display frame. Carry a
  // bounded backlog forward and let it recover over subsequent frames.
  if(simulationAccumulator>=SIMULATION_STEP){
   const sleepTimeMultiplier=areAllVillagersSleeping(villagers)?4:1;
   const simulationDt=SIMULATION_STEP*simulationSpeed*sleepTimeMultiplier;
   world.gameTimeTicks=(Number(world.gameTimeTicks)||START_TIME_TICKS)+simulationDt*TICKS_PER_SECOND;
   const simulationStart=perfDiagnostics?performance.now():0;
   if(updateVillagers(villagers,world,simulationDt,time)){dirty=true;resourcesDirty=true;}
   if(perfDiagnostics)window.__cragholdSimulationLastMs=performance.now()-simulationStart;
   simulationAccumulator-=SIMULATION_STEP;
  }
  if(time-lastClockSaveAt>=10000){
   // Persist on an idle callback rather than serializing the whole settlement
   // in the middle of an animation frame.
   dirty=true;
   if(dirty){
    const persist=()=>{if(dirty)save();};
    if(typeof window.requestIdleCallback==="function")window.requestIdleCallback(persist,{timeout:2000});
    else window.setTimeout(persist,500);
   }
   lastClockSaveAt=time;
  }
 }else simulationAccumulator=0;
 if(resourcesDirty&&time-lastResourceDisplayAt>=500){updateResources();resourcesDirty=false;lastResourceDisplayAt=time;}
 if(time-lastGameClockDisplayAt>=250){updateGameClock();lastGameClockDisplayAt=time;}
 const renderAlpha=simulationPaused?1:Math.min(1,simulationAccumulator/SIMULATION_STEP);
 updateCameraFollow(frameDt,renderAlpha);
 if(time-lastInspectionUpdateAt>=250){
  if(selectedVillager())updateVillagerPanel();
  if(selectedGroundItem)updateGroundItemPanel();
  lastInspectionUpdateAt=time;
 }
 const renderStart=perfDiagnostics?performance.now():0;
 renderWorld(ctx,canvas,camera,world,currentPreview(),assets,time,villagers,selectedGroundItem,renderAlpha,selectedWorldNodeId);
 if(perfDiagnostics){
  perfSamples[perfSampleCursor]={frame:rawFrameMs,render:performance.now()-renderStart,simulation:window.__cragholdSimulationLastMs||0};
  perfSampleCursor=(perfSampleCursor+1)%perfSamples.length;
  perfSampleCount=Math.min(perfSamples.length,perfSampleCount+1);
  if(!lastPerfReport)lastPerfReport=time;
  if(time-lastPerfReport>=10000){
   const samples=perfSamples.slice(0,perfSampleCount);
   const percentile=(key,p)=>{const values=samples.map(sample=>sample[key]).sort((a,b)=>a-b);return values[Math.min(values.length-1,Math.floor((values.length-1)*p))]||0;};
   const max=(key)=>samples.reduce((value,sample)=>Math.max(value,sample[key]),0);
   console.info("[Craghold performance · 10s]",{
    samples:perfSampleCount,frameP95:percentile("frame",.95),frameP99:percentile("frame",.99),
    frameMax:max("frame"),renderP95:percentile("render",.95),renderP99:percentile("render",.99),
    renderMax:max("render"),simulationP95:percentile("simulation",.95),
    lightingRefreshMax:window.__cragholdLightingMaxMs||0,
    heapMB:performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null
   });
   perfSampleCount=0;perfSampleCursor=0;window.__cragholdLightingMaxMs=0;lastPerfReport=time;
  }
 }
 requestAnimationFrame(gameLoop);
}
function startGameLoop(){if(loopActive)return;loopActive=true;lastFrameTime=0;simulationAccumulator=0;requestAnimationFrame(gameLoop);}
function stopGameLoop(){loopActive=false;lastFrameTime=0;simulationAccumulator=0;}
function save(){const ok=saveWorld(world);document.getElementById("save-status").querySelector("span:last-child").textContent=ok?"SAVED":"SAVE ERROR";dirty=false;}
function confirmFoundationPlans(){if(selectedType==="door"){const plans=confirmDoorDrafts(world);if(!plans.length){toast("No valid door plans to confirm");return;}dirty=true;save();document.getElementById("confirm-blueprint").hidden=true;toast(plans.length+" door"+(plans.length===1?"":"s")+" planned · awaiting timber and builders");requestRender();return;}if(selectedType==="wall"){const plans=confirmWallDrafts(world);if(!plans.length){toast("No valid wall plans to confirm");return;}dirty=true;save();document.getElementById("confirm-blueprint").hidden=true;toast(plans.length+" wall tile"+(plans.length===1?"":"s")+" planned · awaiting timber and builders");requestRender();return;}const plans=confirmFoundationDrafts(world);if(!plans.length){toast("No valid foundation plans to confirm");return;}dirty=true;save();document.getElementById("confirm-blueprint").hidden=true;toast(plans.length+" foundation tile"+(plans.length===1?"":"s")+" planned · awaiting materials and builders");requestRender();}
function commitPlacement(){if(selectedType==="sleeping-mat"){const result=placeFurniture(world,previewCell.x,previewCell.y,villagers,rotation);if(!result.valid){toast(result.reason);return;}dirty=true;save();setBuildMode(null);requestRender();toast("Sleeping mat planned · a villager will weave it");return;}if(selectedType==="room-storage"){const result=designateStorageRoomAt(world,previewCell.x,previewCell.y);if(!result.valid){toast(result.reason);return;}selectedRoomId=result.room.id;dirty=true;save();setBuildMode(null);panel.hidden=false;document.querySelectorAll("[data-build-category]").forEach(tab=>{const active=tab.dataset.buildCategory==="rooms";tab.classList.toggle("active",active);});document.getElementById("build-list").hidden=true;document.getElementById("wall-build-list").hidden=true;document.getElementById("door-build-list").hidden=true;document.getElementById("room-build-list").hidden=false;updateRoomPanel(result.room.id);updateResources();toast(result.existing?"Storage room selected":"Storage room designated");requestRender();return;}if(selectedType==="door"){const result=placeDoorDraft(world,previewCell.x,previewCell.y,villagers,selectedDoorType);if(!result.valid){toast(result.reason);return;}dirty=true;document.getElementById("confirm-blueprint").hidden=false;requestRender();toast("Door blueprint marked in wall opening · confirm when ready");return;}if(selectedType==="wall"){const result=placeWallDraft(world,previewCell.x,previewCell.y,villagers);if(!result.valid){toast(result.reason);return;}dirty=true;document.getElementById("confirm-blueprint").hidden=false;requestRender();toast("Wall blueprint marked · confirm when ready");return;}if(selectedType==="foundation"){const result=placeFoundationDraft(world,previewCell.x,previewCell.y,villagers);if(!result.valid){toast(result.reason);return;}dirty=true;document.getElementById("confirm-blueprint").hidden=false;requestRender();toast("Foundation blueprint marked · confirm when ready");return;}const definition=BUILDINGS.find(item=>item.id===selectedType);if(!definition)return;const result=placeBuilding(world,definition,previewCell.x,previewCell.y,rotation,villagers);if(!result.valid){toast(result.reason);return;}dirty=true;save();updateResources();setBuildMode(null);requestRender();const needs=Object.entries(result.building.requiredMaterials).map(([resource,amount])=>amount+" "+resource).join(", ");toast("Blueprint placed · needs "+needs);}
function pointFromEvent(event){const rect=canvas.getBoundingClientRect();return{x:event.clientX-rect.left,y:event.clientY-rect.top};}
function updatePreview(point){previewCell=camera.screenToGrid(point.x,point.y);}
canvas.addEventListener("pointerdown",event=>{event.preventDefault();canvas.setPointerCapture(event.pointerId);const point=pointFromEvent(event);pointers.set(event.pointerId,point);if(pointers.size===1)gesture={type:"pan",start:point,last:point,moved:false,time:performance.now()};else if(pointers.size===2){const pair=[...pointers.values()];gesture={type:"pinch",distance:Math.hypot(pair[0].x-pair[1].x,pair[0].y-pair[1].y),zoom:camera.zoom};}});
canvas.addEventListener("pointermove",event=>{if(!pointers.has(event.pointerId))return;event.preventDefault();const point=pointFromEvent(event);pointers.set(event.pointerId,point);if(pointers.size===1&&gesture?.type==="pan"){const dx=point.x-gesture.last.x,dy=point.y-gesture.last.y;if(Math.hypot(point.x-gesture.start.x,point.y-gesture.start.y)>6)gesture.moved=true;if(gesture.moved){camera.panScreen(dx,dy);followResumeAt=performance.now()+1200;}gesture.last=point;if(selectedType)updatePreview(point);requestRender();}else if(pointers.size===2){const pair=[...pointers.values()],distance=Math.hypot(pair[0].x-pair[1].x,pair[0].y-pair[1].y),center={x:(pair[0].x+pair[1].x)/2,y:(pair[0].y+pair[1].y)/2},base=gesture?.type==="pinch"?gesture:{distance,zoom:camera.zoom};camera.zoomAt(base.zoom*distance/Math.max(1,base.distance),center.x,center.y);followResumeAt=performance.now()+1200;if(selectedType)updatePreview(center);requestRender();}});
function releasePointer(event){const point=pointFromEvent(event),wasTap=pointers.size===1&&gesture?.type==="pan"&&!gesture.moved;pointers.delete(event.pointerId);if(wasTap&&foodSelectionMode){const cell=camera.screenToGrid(point.x,point.y),result=requestVillagerEatFromStorage(selectedVillager(),world,cell.x,cell.y);if(result.valid){foodSelectionMode=false;const button=document.getElementById("villager-eat");button.textContent="✦ EAT";button.setAttribute("aria-pressed","false");document.getElementById("villager-panel-note").textContent="Walking to selected food · will eat until full or the stack is empty.";toast("Food selected · settler is on the way");dirty=true;requestRender();}else toast(result.reason);}else if(wasTap&&destroyDoorMode){destroyDoorAt(point);}else if(wasTap&&destroyWallMode){destroyWallAt(point);}else if(wasTap&&destroyFoundationMode){destroyFoundationAt(point);}else if(wasTap&&destroyFurnitureMode){destroyFurnitureAt(point);}else if(wasTap&&selectedType){updatePreview(point);commitPlacement();}else if(wasTap){const person=findVillagerAt(point);if(person)selectVillager(person);else{const node=findWorldNodeAt(point);if(node)selectWorldNode(node);else{const groundItem=findGroundItemAt(point);if(groundItem)selectGroundItem(groundItem.room,groundItem.slot);else{selectWorldNode(null);selectVillager(null);}}}}if(pointers.size===1){const remaining=[...pointers.values()][0];gesture={type:"pan",start:remaining,last:remaining,moved:true,time:performance.now()};}else if(pointers.size===0){if(dirty)save();gesture=null;}}
canvas.addEventListener("pointerup",releasePointer);canvas.addEventListener("pointercancel",event=>{pointers.delete(event.pointerId);if(dirty)save();gesture=null;});canvas.addEventListener("wheel",event=>{event.preventDefault();const point=pointFromEvent(event);const unit=event.deltaMode===1?16:event.deltaMode===2?canvas.clientHeight:1;const delta=event.deltaY*unit;const sensitivity=(event.ctrlKey||event.metaKey)?0.0018:0.00135;camera.zoomAt(camera.zoom*Math.exp(-delta*sensitivity),point.x,point.y);followResumeAt=performance.now()+1200;if(selectedType)updatePreview(point);requestRender();},{passive:false});canvas.addEventListener("contextmenu",event=>event.preventDefault());
document.getElementById("build-toggle").addEventListener("click",()=>{if(selectedType||destroyFoundationMode||destroyWallMode||destroyDoorMode||destroyFurnitureMode)setBuildMode(null);panel.hidden=!panel.hidden;if(!panel.hidden)document.getElementById("build-toggle").classList.add("active");});
document.getElementById("confirm-blueprint").addEventListener("click",confirmFoundationPlans);document.getElementById("close-build").addEventListener("click",()=>{panel.hidden=true;});document.getElementById("cancel-build").addEventListener("click",()=>{setBuildMode(null);toast("Placement cancelled");});document.getElementById("rotate-build").addEventListener("click",()=>{if(selectedType){rotation=(rotation+1)%2;toast(selectedType==="sleeping-mat"?(rotation?"Sleeping mat: vertical · 1 × 2 tiles":"Sleeping mat: horizontal · 2 × 1 tiles"):"Footprint rotated");requestRender();}});
document.getElementById("time-pause").addEventListener("click",()=>{simulationPaused=true;dirty=true;save();document.getElementById("time-pause").classList.add("active");document.getElementById("time-play").classList.remove("active");toast("Simulation paused");});document.getElementById("time-play").addEventListener("click",()=>{simulationPaused=false;document.getElementById("time-play").classList.add("active");document.getElementById("time-pause").classList.remove("active");lastFrameTime=0;toast("Simulation resumed");});document.querySelectorAll("[data-speed]").forEach(button=>button.addEventListener("click",()=>{simulationSpeed=Number(button.dataset.speed)||1;document.querySelectorAll("[data-speed]").forEach(item=>{const active=item===button;item.classList.toggle("active",active);item.setAttribute("aria-pressed",String(active));});toast("Game speed "+simulationSpeed+"×");}));document.getElementById("villager-eat").addEventListener("click",()=>{
 const person=selectedVillager();if(!person)return;
 foodSelectionMode=!foodSelectionMode;
 const button=document.getElementById("villager-eat"),note=document.getElementById("villager-panel-note");
 button.textContent=foodSelectionMode?"× CANCEL":"✦ EAT";button.setAttribute("aria-pressed",String(foodSelectionMode));
 note.textContent=foodSelectionMode?"SELECT A FLOOR TILE WITH STORED FOOD.":"Choose a food stack to send this cave person there.";
 toast(foodSelectionMode?"Choose a stored food stack":"Food selection cancelled");requestRender();
});document.getElementById("villager-deselect").addEventListener("click",()=>selectVillager(null));document.getElementById("ground-item-deselect").addEventListener("click",()=>{selectedGroundItem=null;document.getElementById("ground-item-panel").hidden=true;requestRender();});document.getElementById("world-object-destroy").addEventListener("click",destroySelectedWorldNode);document.getElementById("world-object-deselect").addEventListener("click",()=>selectWorldNode(null));document.getElementById("recenter").addEventListener("click",()=>{const person=selectedVillager();if(person){followResumeAt=0;camera.centerOnWorld(person.x*32,person.y*32);}else camera.centerOnWorld(32*32,32*32);requestRender();});document.getElementById("save-status").addEventListener("click",()=>{save();toast("Settlement saved");});
window.addEventListener("keydown",event=>{if(!event.ctrlKey&&!event.metaKey&&!event.altKey){if(["+","=","NumpadAdd"].includes(event.key)||event.code==="NumpadAdd"){event.preventDefault();camera.zoomAt(camera.zoom*1.15,camera.width/2,camera.height/2);followResumeAt=performance.now()+1200;requestRender();}else if(["-","_","NumpadSubtract"].includes(event.key)||event.code==="NumpadSubtract"){event.preventDefault();camera.zoomAt(camera.zoom/1.15,camera.width/2,camera.height/2);followResumeAt=performance.now()+1200;requestRender();}else if(event.key==="0"){camera.zoomAt(1,camera.width/2,camera.height/2);requestRender();}}if(event.key.toLowerCase()==="r"&&selectedType){rotation=(rotation+1)%2;toast(selectedType==="sleeping-mat"?(rotation?"Sleeping mat: vertical · 1 × 2 tiles":"Sleeping mat: horizontal · 2 × 1 tiles"):"Footprint rotated");requestRender();}if(event.key==="Escape"){setBuildMode(null);panel.hidden=true;}});
window.addEventListener("resize",()=>{camera.resize(canvas.clientWidth,canvas.clientHeight);requestRender();});document.addEventListener("visibilitychange",()=>{if(document.hidden){dirty=true;if(dirty)save();stopGameLoop();}else{requestRender();startGameLoop();}});window.addEventListener("pagehide",()=>{dirty=true;if(dirty)save();});
drawCatalog();updateResources();updateRoomPanel();if(!loadedWorld)saveWorld(world);requestRender();startGameLoop();loadGameAssets().then(async loaded=>{await loadingVisualsReady;assets=loaded;requestRender();document.getElementById("loading-screen")?.classList.add("is-loaded");setTimeout(()=>document.getElementById("loading-screen")?.classList.add("is-done"),360);}).catch(async error=>{console.error("Sprite assets failed to load",error);await loadingVisualsReady;const message=document.querySelector(".loading-message");if(message)message.textContent="Artwork could not be loaded · refresh to retry";const screen=document.getElementById("loading-screen");if(screen)screen.setAttribute("aria-label","Craghold could not finish loading");});if("serviceWorker"in navigator&&location.protocol.startsWith("http"))window.addEventListener("load",async()=>{const hadController=Boolean(navigator.serviceWorker.controller);try{const registration=await navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"});await registration.update();if(hadController){navigator.serviceWorker.addEventListener("controllerchange",()=>{const key="prehistoric-idle-sw-refresh-v60";if(sessionStorage.getItem(key)==="1")return;sessionStorage.setItem(key,"1");location.reload();},{once:true});}}catch(error){console.warn("Offline cache unavailable",error);}});requestRender();
