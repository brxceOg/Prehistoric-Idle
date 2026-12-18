import{generateWorld,rebuildOccupancy,ensureConstructionLayer}from"./world.js";
const SAVE_KEY="prehistoric-idle-save",SAVE_VERSION=5;
const BUILDING_COSTS={
 "lean-to":{wood:8},
 storehouse:{wood:10},
 campfire:{wood:4}
};
function normalizeBuilding(building,legacy=false){
 if(!building||!Number.isInteger(building.x)||!Number.isInteger(building.y)||typeof building.type!=="string")return null;
 const copy={...building};
 if(legacy){
  // Pre-blueprint saves represented every placed structure as finished.
  // Keep its footprint and identity, but migrate it into the new visible plan
  // state so existing settlements use the same construction indicator.
  copy.state="planned";
  copy.requiredMaterials={...(BUILDING_COSTS[copy.type]||{})};
  copy.deliveredMaterials={};
  copy.constructionProgress=0;
 }else{
  copy.requiredMaterials=copy.requiredMaterials&&typeof copy.requiredMaterials==="object"?copy.requiredMaterials:{...(BUILDING_COSTS[copy.type]||{})};
  copy.deliveredMaterials=copy.deliveredMaterials&&typeof copy.deliveredMaterials==="object"?copy.deliveredMaterials:{};
  copy.constructionProgress=Number.isFinite(copy.constructionProgress)?Math.max(0,Math.min(1,copy.constructionProgress)):0;
  copy.state=copy.state==="completed"?"completed":"planned";
 }
 return copy;
}
export function saveWorld(world){
 const payload={version:SAVE_VERSION,seed:world.seed,buildings:world.buildings,nextBuildingId:world.nextBuildingId,construction:ensureConstructionLayer(world)};
 try{localStorage.setItem(SAVE_KEY,JSON.stringify(payload));return true;}
 catch(error){console.warn("Could not save settlement",error);return false;}
}
export function loadWorld(){
 try{
  const raw=localStorage.getItem(SAVE_KEY);
  if(!raw)return null;
  const data=JSON.parse(raw);
  if(!data||![1,2,3,4,SAVE_VERSION].includes(data.version)||!Number.isInteger(data.seed)||!Array.isArray(data.buildings))return null;
  const legacy=data.version<3;
  const world=generateWorld(data.seed);
  world.buildings=data.buildings.map(building=>normalizeBuilding(building,legacy)).filter(Boolean);
  // Version 2 saves may already contain the earlier v1 migration, which marked
  // every pre-blueprint structure completed. No genuine completed structures
  // could yet exist, so both v1 and v2 migrate to visible plans.
  world.nextBuildingId=Number.isInteger(data.nextBuildingId)?data.nextBuildingId:world.buildings.length+1;
  world.construction=data.version>=4&&data.construction&&typeof data.construction==="object"?data.construction:null;
  ensureConstructionLayer(world);
  rebuildOccupancy(world);
  if(data.version<SAVE_VERSION)saveWorld(world);
  return world;
 }catch(error){console.warn("Could not load settlement save",error);return null;}
}
