export const WORLD_SIZE = 64;
export const TILE_SIZE = 32;
function hash(x, y, seed) { let n = Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(seed,1442695041); n=Math.imul(n^(n>>>13),1274126177); return ((n^(n>>>16))>>>0)/4294967295; }
export function makeSeed(){return Math.floor(Math.random()*0x7fffffff)>>>0;}
export function generateWorld(seed){
 const cells=new Array(WORLD_SIZE*WORLD_SIZE),nodes=[],center=(WORLD_SIZE-1)/2;
 for(let y=0;y<WORLD_SIZE;y++)for(let x=0;x<WORLD_SIZE;x++){
  const distance=Math.hypot(x-center,y-center),r=hash(x,y,seed);let terrain="grass";
  if(distance<8.2)terrain=r>.78?"dirt":"clearing";else if(r>.965)terrain="stone";else if(r<.055&&distance>12)terrain="mud";
  const cell={x,y,terrain,buildable:["grass","clearing","dirt"].includes(terrain),movementCost:terrain==="mud"?1.7:1,nodeId:null,buildingId:null};
  cells[y*WORLD_SIZE+x]=cell;
  if(distance>9&&distance<29){const roll=hash(x+913,y-271,seed);let type=null;if(roll>.982&&terrain!=="stone")type="tree";else if(roll<.012)type="rock";else if(roll>.958&&roll<=.982)type="berry";
   if(type){const node={id:nodes.length+1,type,x,y};nodes.push(node);cell.nodeId=node.id;cell.buildable=false;cell.movementCost=type==="berry"?1.2:Infinity;}
  }
 }
 return {seed:seed>>>0,width:WORLD_SIZE,height:WORLD_SIZE,cells,nodes,buildings:[],nextBuildingId:1};
}
export function cellAt(world,x,y){if(x<0||y<0||x>=world.width||y>=world.height)return null;return world.cells[y*world.width+x]||null;}
export function validateFootprint(world,definition,originX,originY,rotation=0){
 const rotated=rotation%2===1,width=rotated?definition.height:definition.width,height=rotated?definition.width:definition.height;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const cell=cellAt(world,originX+x,originY+y);if(!cell)return{valid:false,reason:"Outside the explored map"};if(!cell.buildable||cell.nodeId)return{valid:false,reason:"Unsuitable ground"};if(cell.buildingId)return{valid:false,reason:"Already occupied"};}
 const entrance=rotated?{x:originX+width,y:originY+Math.floor(height/2)}:{x:originX+Math.floor(width/2),y:originY+height},access=cellAt(world,entrance.x,entrance.y);
 if(!access||access.nodeId||access.buildingId||access.movementCost===Infinity)return{valid:false,reason:"Entrance needs open ground"};
 return{valid:true,width,height,entrance};
}
export function placeBuilding(world,definition,x,y,rotation=0){
 const check=validateFootprint(world,definition,x,y,rotation);if(!check.valid)return check;
 const building={id:world.nextBuildingId++,type:definition.id,x,y,width:check.width,height:check.height,rotation,state:"planned"};
 world.buildings.push(building);for(let cy=y;cy<y+check.height;cy++)for(let cx=x;cx<x+check.width;cx++)cellAt(world,cx,cy).buildingId=building.id;
 return{valid:true,building};
}
export function rebuildOccupancy(world){for(const cell of world.cells)cell.buildingId=null;for(const b of world.buildings)for(let y=b.y;y<b.y+b.height;y++)for(let x=b.x;x<b.x+b.width;x++){const cell=cellAt(world,x,y);if(cell)cell.buildingId=b.id;}}
