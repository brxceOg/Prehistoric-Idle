import{renderDynamicLighting}from"./lighting.js";
import{TILE_SIZE,WORLD_SIZE,cellAt,validateFootprint,ensureConstructionLayer,foundationAt,validateWallPlacement,validateDoorPlacement,findEnclosedRoomAt,validateFurniturePlacement}from"./world.js";
const OUTLINE_OFFSETS=[[-1,0],[1,0],[0,-1],[0,1]];
const DOOR_SWING_FRAMES=[0,1,2,3,2,1];
const CARRY_HAND_OFFSETS={south:[.22,.02],north:[.22,-.13],west:[-.27,.02],east:[.27,.02]};
const FOUNDATION_WALL_NEIGHBORS=[
 {x:0,y:-1,side:"south"},{x:1,y:0,side:"west"},
 {x:0,y:1,side:"north"},{x:-1,y:0,side:"east"}
];
export const BUILDINGS=[
{id:"lean-to",name:"Lean-to Shelter",detail:"A simple place to sleep · 3 × 2",icon:"⌂",width:3,height:2,cost:{wood:8},color:"#a87845"},
{id:"storehouse",name:"Small Storehouse",detail:"Keep gathered supplies dry · 2 × 2",icon:"▤",width:2,height:2,cost:{wood:10},color:"#8b6945"},
{id:"campfire",name:"Campfire",detail:"A warm gathering point · 1 × 1",icon:"♨",width:1,height:1,cost:{wood:4},color:"#b85f35"}];
function variation(x,y,seed){let n=Math.imul(x+seed,374761393)^Math.imul(y-seed,668265263);n=Math.imul(n^n>>>13,1274126177);return(n^n>>>16)>>>0;}
function grassNeighborMask(cell, world) {
 const north=cellAt(world,cell.x,cell.y-1)?.terrain==="grass";
 const east=cellAt(world,cell.x+1,cell.y)?.terrain==="grass";
 const south=cellAt(world,cell.x,cell.y+1)?.terrain==="grass";
 const west=cellAt(world,cell.x-1,cell.y)?.terrain==="grass";
 return (north?1:0)|(east?2:0)|(south?4:0)|(west?8:0);
}

// IMG_1662 is a transition atlas, so choose a tile from the local edge
// configuration instead of assigning an unrelated random tile per cell.
const GRASS_TILE_BY_MASK = [
  10, 2, 3, 6, 11, 8, 9, 4,
  1, 5, 7, 12, 13, 14, 15, 0
];
function drawGround(ctx,cell,world,sx,sy,size,assets){
 if(cell.terrain==="grass"){
  const mask=grassNeighborMask(cell,world);
  const index=GRASS_TILE_BY_MASK[mask];
  const tile=assets?.grassTiles?.[index];
  if(tile){ctx.drawImage(tile,sx,sy,size,size);return;}
 }
 const row=cell.terrain==="stone"?3:0;
 const col=variation(cell.x,cell.y,world.seed)%4;
 const tile=assets?.ground?.[row]?.[col];
 if(tile)ctx.drawImage(tile,sx,sy,size,size);
 else{ctx.fillStyle=cell.terrain==="stone"?"#77796a":cell.terrain==="mud"?"#655b43":"#897650";ctx.fillRect(sx,sy,size,size);}
}
function drawNode(ctx,node,sx,sy,size,assets){
 const atlasKey=node.type==="tree"?"trees":node.type==="rock"?"rocks":"berries";
 const atlas=assets?.resourceAtlases?.[atlasKey];
 const row=atlas?.[node.variant??0];
 const sprite=row?.[Math.max(0,Math.min(3,node.stage??0))]||row?.[0];
 if(!sprite)return;
 // Resource art is larger than one grid cell. Anchor the visual at the
 // resource cell's ground point so trunks, stones, and bush roots sit on it.
 const scale=node.type==="tree"?2.9:node.type==="rock"?2.35:2.15;
 const target=size*scale;
 const fit=target/Math.max(sprite.width,sprite.height);
 const width=sprite.width*fit,height=sprite.height*fit;
 const x=sx+size/2-width/2;
 const y=sy+size-height*.88;
 ctx.drawImage(sprite,Math.round(x),Math.round(y),Math.round(width),Math.round(height));
}
function drawWallCell(ctx,sprite,x,y,size,rotation=0){
 if(!sprite)return;
 // Preserve the atlas cell's original alignment, but enlarge the complete
 // cell uniformly so the timber fills more of the tile. Clip at the grid
 // boundary: beam ends meet their neighbors without spilling over them.
 const scale=2,drawSize=size*scale;
 ctx.save();
 ctx.beginPath();ctx.rect(x,y,size,size);ctx.clip();
 ctx.translate(x+size/2,y+size/2);
 if(rotation)ctx.rotate(rotation*Math.PI/2);
 // Crisp silhouette outline follows the exact alpha shape of the auto-connecting
 // atlas cell, so corners, ends, and junctions keep their matching geometry.
 const outline=Math.max(.8,Math.min(2, size*.025));
 ctx.save();
 ctx.filter="brightness(0)";
 ctx.globalAlpha=.76;
 for(const [dx,dy] of OUTLINE_OFFSETS){const ox=dx*outline,oy=dy*outline;
  ctx.drawImage(sprite,-drawSize/2+ox,-drawSize/2+oy,drawSize,drawSize);
 }
 ctx.restore();
 ctx.drawImage(sprite,-drawSize/2,-drawSize/2,drawSize,drawSize);
 ctx.restore();
}
// Draw a restrained near-black silhouette just outside a sprite's alpha.
// The four small offsets follow the real cutout shape; no tile-sized frame is added.
function drawOutlinedItem(ctx,sprite,x,y,width,height,zoom){
 if(!sprite)return;
 const outline=Math.max(.65,Math.min(1.35,zoom*1.15));
 ctx.save();
 ctx.filter="brightness(0)";
 ctx.globalAlpha=.78;
 for(const [dx,dy] of OUTLINE_OFFSETS){const ox=dx*outline,oy=dy*outline;
  ctx.drawImage(sprite,x+ox,y+oy,width,height);
 }
 ctx.restore();
 ctx.drawImage(sprite,x,y,width,height);
}
function drawBlueprint(ctx,b,camera,size){
 const sx=(b.x*TILE_SIZE-camera.x)*camera.zoom,sy=(b.y*TILE_SIZE-camera.y)*camera.zoom,w=b.width*size,h=b.height*size;
 ctx.save();ctx.fillStyle="#5fc6d455";ctx.fillRect(sx,sy,w,h);
 ctx.strokeStyle="#9ce8df";ctx.lineWidth=Math.max(1.25,camera.zoom*1.5);ctx.setLineDash([Math.max(3,size*.16),Math.max(2,size*.09)]);ctx.strokeRect(sx+1,sy+1,w-2,h-2);ctx.setLineDash([]);
 ctx.strokeStyle="#b9f0e6a8";ctx.lineWidth=Math.max(1,camera.zoom);for(let x=1;x<b.width;x++){ctx.beginPath();ctx.moveTo(sx+x*size,sy+2);ctx.lineTo(sx+x*size,sy+h-2);ctx.stroke();}for(let y=1;y<b.height;y++){ctx.beginPath();ctx.moveTo(sx+2,sy+y*size);ctx.lineTo(sx+w-2,sy+y*size);ctx.stroke();}
 const stake=Math.max(3,size*.11);ctx.fillStyle="#d4f5e9";for(const [x,y]of [[sx,sy],[sx+w,sy],[sx,sy+h],[sx+w,sy+h]])ctx.fillRect(Math.round(x-stake/2),Math.round(y-stake/2),stake,stake);
 const needed=Object.entries(b.requiredMaterials||{}).map(([kind,count])=>{const delivered=b.deliveredMaterials?.[kind]||0;return delivered+"/"+count+" "+kind;}).join(" · ");ctx.font="bold "+Math.max(8,Math.min(11,size*.32))+"px ui-monospace,monospace";ctx.textAlign="center";ctx.textBaseline="middle";const label=needed||"BLUEPRINT";const labelY=sy+h/2;const labelW=Math.min(w-4,ctx.measureText(label).width+8);if(labelW>10&&h>size*.55){ctx.fillStyle="#172b2ad9";ctx.fillRect(sx+(w-labelW)/2,labelY-size*.19,labelW,size*.38);ctx.fillStyle="#d5f6ed";ctx.fillText(label,sx+w/2,labelY,Math.max(10,w-8));}
 ctx.restore();
}
function drawBuilding(ctx,b,d,camera,size,assets){
 if(b.state!=="completed"){
  const planned={...b,state:"completed"};
  ctx.save();ctx.globalAlpha=b.state==="building"?.68:.58;
  drawBuilding(ctx,planned,d,camera,size,assets);
  ctx.restore();
  const sx=(b.x*TILE_SIZE-camera.x)*camera.zoom,sy=(b.y*TILE_SIZE-camera.y)*camera.zoom;
  const w=b.width*size,h=b.height*size;
  if(b.state==="building"){
   const progress=Math.max(0,Math.min(1,b.constructionProgress||0));
   ctx.save();ctx.fillStyle="#17231c88";ctx.fillRect(sx,sy,w,h*(1-progress));ctx.restore();
  }
  return;
 }
 const sx=(b.x*TILE_SIZE-camera.x)*camera.zoom,sy=(b.y*TILE_SIZE-camera.y)*camera.zoom,w=b.width*size,h=b.height*size;
 if(b.type==="campfire"){const cx=sx+w/2,cy=sy+h/2,r=size*.34;ctx.fillStyle="#686957";for(let i=0;i<8;i++){const a=i*Math.PI/4;ctx.fillRect(cx+Math.cos(a)*r-size*.07,cy+Math.sin(a)*r-size*.07,size*.14,size*.14);}ctx.fillStyle="#493528";ctx.fillRect(cx-size*.22,cy-size*.045,size*.44,size*.09);ctx.fillRect(cx-size*.045,cy-size*.22,size*.09,size*.44);ctx.fillStyle="#d58a42";ctx.fillRect(cx-size*.10,cy-size*.15,size*.20,size*.28);ctx.fillStyle="#f0c56c";ctx.fillRect(cx-size*.045,cy-size*.11,size*.09,size*.17);return;}
 const floor=b.type==="lean-to"?assets?.ground?.[1]?.[variation(b.x,b.y,0)%4]:assets?.ground?.[2]?.[variation(b.x,b.y,1)%4];
 if(floor)for(let y=0;y<b.height;y++)for(let x=0;x<b.width;x++)ctx.drawImage(floor,sx+x*size,sy+y*size,size,size);
 const wallH=assets?.wallCells?.[0]?.[2],wallV=assets?.wallCells?.[2]?.[0];
 const cornerTL=assets?.wallCells?.[1]?.[0],cornerTR=assets?.wallCells?.[1]?.[3];
 const cornerBL=assets?.wallCells?.[3]?.[1],cornerBR=assets?.wallCells?.[3]?.[3];
 for(let x=0;x<b.width;x++){
  drawWallCell(ctx,x===0?cornerTL:x===b.width-1?cornerTR:wallH,sx+x*size,sy,size);
  if(!(b.rotation%2===0&&x===Math.floor(b.width/2))&&!(b.rotation%2===1&&x===b.width-1))drawWallCell(ctx,x===0?cornerBL:x===b.width-1?cornerBR:wallH,sx+x*size,sy+(b.height-1)*size,size);
 }
 for(let y=1;y<b.height-1;y++){
  drawWallCell(ctx,wallV,sx,sy+y*size,size);
  if(!(b.rotation%2===1&&y===Math.floor(b.height/2)))drawWallCell(ctx,wallV,sx+(b.width-1)*size,sy+y*size,size);
 }
 ctx.strokeStyle="#e8d2a0aa";ctx.lineWidth=Math.max(1,camera.zoom);ctx.strokeRect(sx+1,sy+1,w-2,h-2);
}


function drawFurniture(ctx,item,camera,size,assets){
 const vertical=(item.height||1)>(item.width||2),spanW=(item.width||2)*size,spanH=(item.height||1)*size;
 const x=(item.x*TILE_SIZE-camera.x)*camera.zoom,y=(item.y*TILE_SIZE-camera.y)*camera.zoom;
 const sprite=assets?.furnitureMats?.[item.variant??(vertical?0:2)];if(!sprite)return;
 const scale=vertical?spanH*.96/sprite.height:spanW*.96/sprite.width,w=sprite.width*scale,h=sprite.height*scale;
 ctx.save();if(item.state==="planned"||item.state==="building")ctx.globalAlpha=.48;
 ctx.drawImage(sprite,x+(spanW-w)/2,y+(spanH-h)/2,w,h);
 if(item.state==="demolition-planned"){ctx.fillStyle="#b94f3c55";ctx.fillRect(x,y,spanW,spanH);ctx.strokeStyle="#ff9b86";ctx.lineWidth=Math.max(2,camera.zoom*2);ctx.beginPath();ctx.moveTo(x+spanW*.12,y+spanH*.12);ctx.lineTo(x+spanW*.88,y+spanH*.88);ctx.moveTo(x+spanW*.88,y+spanH*.12);ctx.lineTo(x+spanW*.12,y+spanH*.88);ctx.stroke();}
 ctx.restore();
}

function drawFoundationSurface(ctx,surface,x,y,size,sourceRect=null){
 if(!surface)return;
 // A connected run of foundations is one continuous woven surface. Each
 // tile samples its portion of the same component-wide image, rather than
 // drawing an independently repeated square texture at every grid cell.
 ctx.save();
 ctx.imageSmoothingEnabled=true;
 ctx.imageSmoothingQuality="high";
 if(sourceRect)ctx.drawImage(surface,sourceRect.x,sourceRect.y,sourceRect.width,sourceRect.height,x,y,size,size);
 else ctx.drawImage(surface,x,y,size,size);
 ctx.restore();
}
function foundationSurfaceForTile(tile,assets,indexes){
 const group=indexes.foundationGroupByCell.get(tile.y*indexes.worldWidth+tile.x);
 if(!group)return {surface:assets?.ground?.[1]?.[((tile.x*7+tile.y*13)>>>0)%4],sourceRect:null};
 const surface=group.surface;
 if(!surface)return {surface:null,sourceRect:null};
 const cellX=tile.x-group.minX,cellY=tile.y-group.minY;
 return {surface,sourceRect:{
  x:surface.width*cellX/group.width,y:surface.height*cellY/group.height,
  width:surface.width/group.width,height:surface.height/group.height
 }};
}
function drawFoundationWallAprons(ctx,tile,sx,sy,size,surface,camera,world,indexes,sourceRect=null){
 for(const neighbor of FOUNDATION_WALL_NEIGHBORS){
  const wall=indexes.wallByCell.get((tile.y+neighbor.y)*world.width+tile.x+neighbor.x);
  if(!wall||!["building","completed","demolition-planned"].includes(wall.state))continue;
  const wx=Math.round((wall.x*TILE_SIZE-camera.x)*camera.zoom);
  const wy=Math.round((wall.y*TILE_SIZE-camera.y)*camera.zoom);
  let clipX=wx,clipY=wy,clipW=size,clipH=size;
  if(neighbor.side==="south"){clipY+=size/2;clipH=size/2;}
  else if(neighbor.side==="north")clipH=size/2;
  else if(neighbor.side==="west")clipW=size/2;
  else{clipX+=size/2;clipW=size/2;}
  ctx.save();ctx.beginPath();ctx.rect(clipX,clipY,clipW,clipH);ctx.clip();
  if(surface)drawFoundationSurface(ctx,surface,wx,wy,size,sourceRect);
  else{ctx.fillStyle="#9b7047";ctx.fillRect(wx,wy,size,size);}
  ctx.restore();
 }
}
function drawFoundation(ctx,tile,camera,size,assets,world,indexes){
 const sx=Math.round((tile.x*TILE_SIZE-camera.x)*camera.zoom),sy=Math.round((tile.y*TILE_SIZE-camera.y)*camera.zoom);
 const {surface,sourceRect}=foundationSurfaceForTile(tile,assets,indexes);
 if(tile.state==="demolition-planned"){
  if(surface)drawFoundationSurface(ctx,surface,sx,sy,size,sourceRect);else{ctx.fillStyle="#9b7047";ctx.fillRect(sx,sy,size,size);}
  drawFoundationWallAprons(ctx,tile,sx,sy,size,surface,camera,world,indexes,sourceRect);
  ctx.save();ctx.fillStyle="#b94f3c55";ctx.fillRect(sx,sy,size,size);ctx.strokeStyle="#f18b72";ctx.lineWidth=Math.max(2,camera.zoom*2);ctx.beginPath();ctx.moveTo(sx+size*.2,sy+size*.2);ctx.lineTo(sx+size*.8,sy+size*.8);ctx.moveTo(sx+size*.8,sy+size*.2);ctx.lineTo(sx+size*.2,sy+size*.8);ctx.stroke();ctx.strokeRect(sx+1,sy+1,size-2,size-2);ctx.restore();return;
 }
 if(tile.state==="planned"||tile.state==="draft"){
  ctx.save();ctx.globalAlpha=.54;
  if(surface)drawFoundationSurface(ctx,surface,sx,sy,size,sourceRect);else{ctx.fillStyle="#9b7047";ctx.fillRect(sx,sy,size,size);}
  ctx.restore();
  const delivered=tile.deliveredMaterials?.wood||0,required=tile.requiredMaterials?.wood||2,barW=size*.62,barH=Math.max(2,size*.07),barX=sx+(size-barW)/2,barY=sy+size*.82;
  ctx.save();ctx.fillStyle="#302a20cc";ctx.fillRect(barX,barY,barW,barH);ctx.fillStyle="#d7aa63";ctx.fillRect(barX,barY,barW*Math.min(1,delivered/required),barH);ctx.restore();return;
 }
 if(tile.state==="building"){
  if(surface)drawFoundationSurface(ctx,surface,sx,sy,size,sourceRect);else{ctx.fillStyle="#9b7047";ctx.fillRect(sx,sy,size,size);}
  drawFoundationWallAprons(ctx,tile,sx,sy,size,surface,camera,world,indexes,sourceRect);
  const progress=Math.max(0,Math.min(1,tile.constructionProgress||0));
  ctx.save();ctx.fillStyle="#20291f99";ctx.fillRect(sx,sy,size,size*(1-progress));
  ctx.strokeStyle="#e6c58a";ctx.lineWidth=Math.max(1,camera.zoom);ctx.strokeRect(sx+1,sy+1,size-2,size-2);
  ctx.fillStyle="#f0d49a";ctx.fillRect(sx+size*.12,sy+size*(1-progress),size*.76,Math.max(1,size*.06));
  ctx.restore();return;
 }
 if(surface)drawFoundationSurface(ctx,surface,sx,sy,size,sourceRect);
 else{ctx.fillStyle="#9b7047";ctx.fillRect(sx,sy,size,size);ctx.strokeStyle="#67482f";ctx.lineWidth=Math.max(1,camera.zoom);ctx.strokeRect(sx+1,sy+1,size-2,size-2);}
 drawFoundationWallAprons(ctx,tile,sx,sy,size,surface,camera,world,indexes,sourceRect);
}
function drawDoorSprite(ctx,door,sx,sy,size,assets,construction,alpha=1,time=0,villagers=[],indexes){
 const horizontal=door.orientation==="horizontal";
 const width=door.width||1,height=door.height||1;
 const spanW=width*size,spanH=height*size;
 const wallAt=(x,y)=>{const wall=indexes.wallByCell.get(y*indexes.worldWidth+x);return !!wall&&wall.type!=="door"&&wall.state!=="demolition-planned";};
 // The new sheet has four hinge/orientation rows. Horizontal rows hinge
 // left/right; vertical rows hinge top/bottom. Choose the hinge nearest a
 // perpendicular room-wall junction so the gate meets that corner cleanly.
 let row;
 if(horizontal){
  const leftCorner=wallAt(door.x-1,door.y-1)||wallAt(door.x-1,door.y+1);
  const rightCorner=wallAt(door.x+width,door.y-1)||wallAt(door.x+width,door.y+1);
  row=rightCorner&&!leftCorner?1:0;
 }else{
  const topCorner=wallAt(door.x-1,door.y-1)||wallAt(door.x+1,door.y-1);
  const bottomCorner=wallAt(door.x-1,door.y+height)||wallAt(door.x+1,door.y+height);
  row=bottomCorner&&!topCorner?3:2;
 }
 const legacy=door.doorType==="hide-curtain"||(!door.doorType&&width>1);
 let sprite,frame=0;
 if(legacy){
  sprite=assets?.doors?.hideCurtain?.[row]?.[0];
 }else{
  const frames=assets?.doors?.swingGate?.[row];
  if(!frames)return;
  const centerX=door.x+width/2,centerY=door.y+height/2;
  const approaching=(villagers||[]).some(agent=>Math.hypot(agent.x-centerX,agent.y-centerY)<1.35);
  // Columns are closed → partly open → open → fully open. Play the
  // sequence forward and back only while a villager approaches the doorway.
  frame=approaching?DOOR_SWING_FRAMES[Math.floor(time/115)%DOOR_SWING_FRAMES.length]:0;
  sprite=frames[frame]||frames[0];
 }
 if(!sprite)return;
 ctx.save();ctx.globalAlpha=alpha;
 if(legacy){
  const scale=horizontal?spanW/sprite.width:spanH/sprite.height;
  const drawW=sprite.width*scale,drawH=sprite.height*scale;
  const drawX=horizontal?sx:sx+(spanW-drawW)/2;
  const drawY=horizontal?sy+(spanH-drawH)/2:sy;
  ctx.drawImage(sprite,Math.round(drawX),Math.round(drawY),Math.round(drawW),Math.round(drawH));
 }else{
  // Every new animation frame occupies one square 256 × 256 cell. Draw the
  // complete keyed cell into the one-tile footprint without changing aspect.
  ctx.drawImage(sprite,Math.round(sx),Math.round(sy),Math.round(size),Math.round(size));
 }
 ctx.restore();
}
function wallConnectionSprite(wall,construction,assets,indexes){
 const has=(dx,dy)=>{
  const nx=wall.x+dx,ny=wall.y+dy,key=ny*indexes.worldWidth+nx;
  const other=indexes.wallByCell.get(key);
  if(other&&other.id!==wall.id&&other.type!=="door"&&other.state!=="demolition-planned")return true;
  const door=indexes.doorByCell.get(key);
  return !!door&&door.state!=="demolition-planned";
 };
 const n=has(0,-1),e=has(1,0),south=has(0,1),w=has(-1,0);
 const row=n?(south?2:3):(south?1:0);
 const col=e?(w?2:1):(w?3:0);
 return assets?.wallCells?.[row]?.[col]||null;
}
function drawWallTile(ctx,wall,camera,size,assets,construction,time=0,villagers=[],indexes){
 const sx=Math.round((wall.x*TILE_SIZE-camera.x)*camera.zoom),sy=Math.round((wall.y*TILE_SIZE-camera.y)*camera.zoom);
 const footprintW=(wall.type==="door"?(wall.width||1):1)*size,footprintH=(wall.type==="door"?(wall.height||1):1)*size;
 if(wall.type==="door"){
  if(wall.state==="draft"||wall.state==="planned"){
   drawDoorSprite(ctx,wall,sx,sy,size,assets,construction,.68,time,villagers,indexes);
   return;
  }
  if(wall.state==="completed"||wall.state==="building"||wall.state==="demolition-planned"){
   drawDoorSprite(ctx,wall,sx,sy,size,assets,construction,1,time,villagers,indexes);
   if(wall.state==="building"){
    const progress=Math.max(0,Math.min(1,wall.constructionProgress||0));
    ctx.save();ctx.fillStyle="#20291f99";ctx.fillRect(sx,sy,footprintW,footprintH*(1-progress));ctx.restore();
   }
   if(wall.state==="demolition-planned"){
    ctx.save();ctx.fillStyle="#e8755b44";ctx.fillRect(sx,sy,footprintW,footprintH);ctx.strokeStyle="#f18b72";ctx.lineWidth=Math.max(2,camera.zoom*2);ctx.strokeRect(sx+2,sy+2,footprintW-4,footprintH-4);ctx.restore();
   }
   return;
  }
 }
 const sprite=wallConnectionSprite(wall,construction,assets,indexes);
 if(wall.state==="draft"||wall.state==="planned"){
  ctx.save();ctx.globalAlpha=.48;
  if(sprite)drawWallCell(ctx,sprite,sx,sy,size);
  else{ctx.fillStyle="#8a5c37";ctx.fillRect(sx,sy,size,size);}
  ctx.restore();
  return;
 }
 if(wall.type==="door")drawDoorSprite(ctx,wall,sx,sy,size,assets,construction,.42,time,villagers,indexes);
 if(sprite)drawWallCell(ctx,sprite,sx,sy,size);
 else{ctx.fillStyle="#8a5c37";ctx.fillRect(sx,sy,size,size);}
 if(wall.state==="building"){
  const progress=Math.max(0,Math.min(1,wall.constructionProgress||0));
  ctx.save();ctx.fillStyle="#20291f99";ctx.fillRect(sx,sy,size,size*(1-progress));ctx.restore();
 }
 if(wall.state==="demolition-planned"){
  ctx.save();ctx.fillStyle="#e8755b33";ctx.fillRect(sx,sy,size,size);
  ctx.strokeStyle="#f18b72";ctx.lineWidth=Math.max(2,size*.1);ctx.beginPath();
  ctx.moveTo(sx+size*.2,sy+size*.2);ctx.lineTo(sx+size*.8,sy+size*.8);
  ctx.moveTo(sx+size*.8,sy+size*.2);ctx.lineTo(sx+size*.2,sy+size*.8);ctx.stroke();ctx.restore();
 }
}
function drawSelectedVillagerRoute(ctx,camera,villagers,renderAlpha=1){
 const villager=villagers?.find(person=>person.selected);
 const path=villager?.path;
 if(!path?.length)return;
 const worldX=Number.isFinite(villager.renderPrevX)?villager.renderPrevX+(villager.x-villager.renderPrevX)*renderAlpha:villager.x;
 const worldY=Number.isFinite(villager.renderPrevY)?villager.renderPrevY+(villager.y-villager.renderPrevY)*renderAlpha:villager.y;
 const point=(x,y)=>({x:(x*TILE_SIZE-camera.x)*camera.zoom,y:(y*TILE_SIZE-camera.y)*camera.zoom});
 const points=[point(worldX,worldY),...path.map(step=>point(step.x+.5,step.y+.5))];
 ctx.save();
 ctx.lineCap="round";ctx.lineJoin="round";
 // A quiet two-pass stroke keeps the route legible over both terrain and
 // thatch without competing with construction previews or the selected unit.
 ctx.globalAlpha=.32;ctx.strokeStyle="#17231c";ctx.lineWidth=Math.max(3,camera.zoom*5);
 ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);ctx.stroke();
 ctx.globalAlpha=.58;ctx.strokeStyle="#e6d39b";ctx.lineWidth=Math.max(1.25,camera.zoom*1.7);
 ctx.setLineDash([Math.max(3,camera.zoom*5),Math.max(2,camera.zoom*3)]);
 ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);ctx.stroke();
 ctx.restore();
}
function drawSettlers(ctx,camera,villagers,assets,time,gameTimeTicks=0,renderAlpha=1){
 if(!assets?.characters||!villagers)return;
 for(const villager of villagers){
  const character=assets.characters[villager.species];
  if(!character?.base?.length)continue;
  // These replacement sheets are deliberately static body portraits: there
  // are no hand/arm animation atlases layered over them anymore. All gameplay
  // actions remain simulation states, while the pawn keeps the matching
  // cardinal body orientation.
  const facing=villager.action==="sleep"?(villager.sleepingFacing||villager.facing):villager.facing;
  const row=Math.max(0,["south","north","west","east"].indexOf(facing));
  const frame=character.base[row]||character.base[0];
  const sleeping=villager.action==="sleep";
  const worldX=Number.isFinite(villager.renderPrevX)?villager.renderPrevX+(villager.x-villager.renderPrevX)*renderAlpha:villager.x;
  const worldY=Number.isFinite(villager.renderPrevY)?villager.renderPrevY+(villager.y-villager.renderPrevY)*renderAlpha:villager.y;
  const renderX=sleeping&&villager.job?.sleepingMatId&&Number.isFinite(villager.sleepingAnchorX)?villager.sleepingAnchorX:worldX;
  const renderY=sleeping&&villager.job?.sleepingMatId&&Number.isFinite(villager.sleepingAnchorY)?villager.sleepingAnchorY:worldY;
  const sx=(renderX*TILE_SIZE-camera.x)*camera.zoom;
  const sy=(renderY*TILE_SIZE-camera.y)*camera.zoom;
  const size=48*camera.zoom;
  if(villager.selected){
   ctx.save();ctx.strokeStyle="#f0c879";ctx.fillStyle="#f0c87922";
   ctx.lineWidth=Math.max(1.5,2*camera.zoom);ctx.beginPath();
   ctx.ellipse(sx,sy+size*.29,Math.max(9,size*.31),Math.max(4,size*.115),0,0,Math.PI*2);
   ctx.fill();ctx.stroke();ctx.restore();
  }
  if(sleeping&&villager.job?.sleepingMatId){
   // The body is tucked beneath the bedding. Only its directional head
   // cutout peeks out from the end of the mat, after furniture is drawn.
   const head=character.head?.[row]||character.head?.[0];
   if(head){
    const vertical=!!villager.sleepingMatVertical;
    const direction=villager.sleepingFacing||facing;
    const sign=(direction==="east"||direction==="south")?1:-1;
    const headX=renderX+(vertical?0:sign*.70);
    const headY=renderY+(vertical?sign*.70:0);
    const headScreenX=(headX*TILE_SIZE-camera.x)*camera.zoom;
    const headScreenY=(headY*TILE_SIZE-camera.y)*camera.zoom;
    const maxHeadSize=TILE_SIZE*camera.zoom*.56;
    const headScale=Math.min(maxHeadSize/head.width,maxHeadSize/head.height);
    const headWidth=head.width*headScale,headHeight=head.height*headScale;
    // A sleeping head must lie sideways along the bedding, not remain in
    // the upright portrait orientation used for walking/working. Turn it
    // toward the covered body: opposite rotations at opposite mat ends.
    const lyingAngle=sign>0?-Math.PI/2:Math.PI/2;
    ctx.save();
    ctx.translate(headScreenX,headScreenY);
    ctx.rotate(lyingAngle);
    ctx.drawImage(head,-headWidth/2,-headHeight/2,headWidth,headHeight);
    ctx.restore();
   }
  }else if(sleeping){
   // Floor sleepers retain a compact static-body resting presentation.
   const scale=size/frame.height,drawWidth=frame.width*scale,drawHeight=frame.height*scale;
   ctx.drawImage(frame,sx-drawWidth/2,sy-drawHeight/2,drawWidth,drawHeight);
  }else{
   const scale=size/frame.height,drawWidth=frame.width*scale,drawHeight=frame.height*scale;
   ctx.drawImage(frame,sx-drawWidth/2,sy-drawHeight/2,drawWidth,drawHeight);
  }
  // Reuse the keyed ground/storage item artwork for a small held-item sprite.
  // This is presentation only; carry jobs and resource accounting stay intact.
  const heldItem=villager.action==="carry"?assets.storageItems?.[villager.carryType]:null;
  if(heldItem){
   const compactItem=villager.carryType==="stone"||villager.carryType==="food";
   const itemMax=(compactItem?13.5:16)*camera.zoom;
   const itemScale=Math.min(itemMax/heldItem.width,itemMax/heldItem.height);
   const itemWidth=heldItem.width*itemScale,itemHeight=heldItem.height*itemScale;
   const [handX,handY]=CARRY_HAND_OFFSETS[facing]||CARRY_HAND_OFFSETS.south;
   const offsetX=size*handX,offsetY=size*handY;
   drawOutlinedItem(ctx,heldItem,sx+offsetX-itemWidth/2,sy+offsetY-itemHeight/2,itemWidth,itemHeight,camera.zoom);
  }
 }
}
const terrainCache = new WeakMap();
const constructionRenderIndexes = new WeakMap();

function getConstructionRenderIndexes(construction,worldWidth,assets){
 const walls=construction.walls||[],wallDrafts=construction.wallDrafts||[],doorDrafts=construction.doorDrafts||[];
 const foundations=construction.foundations||[],foundationDrafts=construction.foundationDrafts||[],floors=construction.floors||[];
 let doorCount=0;
 for(const wall of walls)if(wall.type==="door")doorCount++;
 // ensureConstructionLayer normalizes the layer by returning a fresh wrapper
 // on every render. Key the cache by its stable foundation array instead, or
 // the connected-component scan would repeat across the entire settlement
 // every animation frame and starve simulation/input/rendering.
 const cacheKey=foundations;
 const cached=constructionRenderIndexes.get(cacheKey);
 if(cached&&cached.assets===assets&&cached.walls===walls&&cached.wallDrafts===wallDrafts&&cached.doorDrafts===doorDrafts&&
  cached.wallCount===walls.length&&cached.wallDraftCount===wallDrafts.length&&cached.doorDraftCount===doorDrafts.length&&cached.doorCount===doorCount&&cached.worldWidth===worldWidth&&cached.foundations===foundations&&cached.foundationDrafts===foundationDrafts&&cached.floors===floors&&cached.foundationCount===foundations.length&&cached.foundationDraftCount===foundationDrafts.length&&cached.floorCount===floors.length)return cached.indexes;
 const indexes={worldWidth,wallByCell:new Map(),doorByCell:new Map(),foundationGroupByCell:new Map()};
 // Treat every orthogonally connected floor/foundation run as one surface.
 // This is presentation-only: grid occupancy, costs, construction jobs, and
 // room/storage records remain one tile per cell.
 const floorTiles=[...foundations,...foundationDrafts,...floors];
 const floorByCell=new Map(floorTiles.map(tile=>[tile.y*worldWidth+tile.x,tile]));
 const unseen=new Set(floorByCell.keys());
 while(unseen.size){
  const first=unseen.values().next().value,queue=[first],members=[];unseen.delete(first);
  let minX=worldWidth,maxX=0,minY=worldWidth,maxY=0;
  for(let head=0;head<queue.length;head++){
   const key=queue[head],tile=floorByCell.get(key);if(!tile)continue;
   members.push(tile);minX=Math.min(minX,tile.x);maxX=Math.max(maxX,tile.x);minY=Math.min(minY,tile.y);maxY=Math.max(maxY,tile.y);
   for(const next of [key-1,key+1,key-worldWidth,key+worldWidth]){
    if(!unseen.has(next))continue;
    const candidate=floorByCell.get(next);
    if(!candidate||Math.abs(candidate.x-tile.x)+Math.abs(candidate.y-tile.y)!==1)continue;
    unseen.delete(next);queue.push(next);
   }
  }
  const width=maxX-minX+1,height=maxY-minY+1,anchor=members.reduce((best,tile)=>tile.y<best.y||tile.y===best.y&&tile.x<best.x?tile:best,members[0]);
  const choices=assets?.ground?.[1]||[],texture=choices.length?choices[((anchor.x*7+anchor.y*13)>>>0)%choices.length]:null;
  // Build one component-sized surface from the single-tile atlas crop.
  // Every member tile samples its subsection of this shared canvas.
  let surface=null;
  if(texture&&width>0&&height>0){
   surface=document.createElement("canvas");
   surface.width=width*202;surface.height=height*202;
   const surfaceContext=surface.getContext("2d");
   surfaceContext.imageSmoothingEnabled=true;
   surfaceContext.imageSmoothingQuality="high";
   surfaceContext.drawImage(texture,0,0,surface.width,surface.height);
  }
  const group={minX,minY,width,height,surface};
  for(const tile of members)indexes.foundationGroupByCell.set(tile.y*worldWidth+tile.x,group);
 }
 for(const wall of walls)indexes.wallByCell.set(wall.y*worldWidth+wall.x,wall);
 for(const wall of wallDrafts)if(!indexes.wallByCell.has(wall.y*worldWidth+wall.x))indexes.wallByCell.set(wall.y*worldWidth+wall.x,wall);
 const indexDoor=door=>{
  const dw=door.width||1,dh=door.height||1;
  for(let oy=0;oy<dh;oy++)for(let ox=0;ox<dw;ox++)indexes.doorByCell.set((door.y+oy)*worldWidth+door.x+ox,door);
 };
 for(const door of doorDrafts)indexDoor(door);
 for(const wall of walls)if(wall.type==="door")indexDoor(wall);
 constructionRenderIndexes.set(cacheKey,{assets,walls,wallDrafts,doorDrafts,foundations,foundationDrafts,floors,wallCount:walls.length,wallDraftCount:wallDrafts.length,doorDraftCount:doorDrafts.length,doorCount,foundationCount:foundations.length,foundationDraftCount:foundationDrafts.length,floorCount:floors.length,worldWidth,indexes});
 return indexes;
}

function getTerrainCache(world, assets) {
 let cached=terrainCache.get(world);
 if(cached?.assets===assets)return cached;
 const canvas=document.createElement("canvas");
 canvas.width=world.width*TILE_SIZE;
 canvas.height=world.height*TILE_SIZE;
 const context=canvas.getContext("2d",{alpha:false});
 context.imageSmoothingEnabled=false;
 context.fillStyle="#3d4d32";
 context.fillRect(0,0,canvas.width,canvas.height);
 for(let y=0;y<world.height;y++)for(let x=0;x<world.width;x++){
  const cell=cellAt(world,x,y);
  drawGround(context,cell,world,x*TILE_SIZE,y*TILE_SIZE,TILE_SIZE,assets);
 }
 cached={assets,canvas};
 terrainCache.set(world,cached);
 return cached;
}

export function renderWorld(ctx,canvas,camera,world,preview,assets,time=0,villagers=[],selectedGroundItem=null,renderAlpha=1,selectedWorldNodeId=null){
 const dpr=Math.min(window.devicePixelRatio||1,2),width=canvas.clientWidth,height=canvas.clientHeight;
 if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);}
 ctx.setTransform(dpr,0,0,dpr,0,0);
 ctx.imageSmoothingEnabled=false;
 ctx.fillStyle="#3d4d32";
 ctx.fillRect(0,0,width,height);

 // Terrain is static after generation. Rasterize it once at native world
 // resolution, then let the camera sample only the visible portion.
 const terrain=getTerrainCache(world,assets).canvas;
 const worldW=world.width*TILE_SIZE,worldH=world.height*TILE_SIZE;
 const sx=Math.max(0,camera.x),sy=Math.max(0,camera.y);
 const ex=Math.min(worldW,camera.x+width/camera.zoom),ey=Math.min(worldH,camera.y+height/camera.zoom);
 if(ex>sx&&ey>sy){
  const dx=(sx-camera.x)*camera.zoom,dy=(sy-camera.y)*camera.zoom;
  // Terrain is a pre-rendered canvas. Zooming it with smoothing disabled
  // aliases fine woven materials (especially thatch) into harsh shimmer.
  // Smooth only this terrain composite; restore crisp pixel rendering before
  // drawing dynamic sprites, construction, villagers, and UI overlays.
  ctx.save();
  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality="high";
  ctx.drawImage(terrain,sx,sy,ex-sx,ey-sy,dx,dy,(ex-sx)*camera.zoom,(ey-sy)*camera.zoom);
  ctx.restore();
 }

 const minX=Math.max(0,Math.floor(camera.x/TILE_SIZE)-1),minY=Math.max(0,Math.floor(camera.y/TILE_SIZE)-1);
 const maxX=Math.min(WORLD_SIZE-1,Math.ceil((camera.x+width/camera.zoom)/TILE_SIZE)+1);
 const maxY=Math.min(WORLD_SIZE-1,Math.ceil((camera.y+height/camera.zoom)/TILE_SIZE)+1);
 const tileScreen=TILE_SIZE*camera.zoom;
 // Dynamic objects are culled against the camera bounds.
 for(const node of world.nodes){
  if(node.x<minX||node.x>maxX||node.y<minY||node.y>maxY)continue;
  const nodeX=(node.x*TILE_SIZE-camera.x)*camera.zoom,nodeY=(node.y*TILE_SIZE-camera.y)*camera.zoom;
  drawNode(ctx,node,nodeX,nodeY,tileScreen,assets);
  if(node.id===selectedWorldNodeId){
   ctx.save();ctx.strokeStyle="#f0c879";ctx.fillStyle="#f0c87920";ctx.lineWidth=Math.max(1.5,camera.zoom*1.8);
   ctx.beginPath();ctx.ellipse(nodeX+tileScreen/2,nodeY+tileScreen*.92,Math.max(10,tileScreen*.46),Math.max(5,tileScreen*.19),0,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.restore();
  }
 }
 const construction=ensureConstructionLayer(world);
 // Build one frame-local spatial index. Wall connectivity, door hinges, and
 // foundation aprons used to rescan the full wall arrays for every object.
 const renderIndexes=getConstructionRenderIndexes(construction,world.width,assets);
 for(const tile of construction.foundationDrafts){
  if(tile.x<minX||tile.x>maxX||tile.y<minY||tile.y>maxY)continue;
  drawFoundation(ctx,tile,camera,tileScreen,assets,world,renderIndexes);
 }
 for(const tile of construction.foundations){
  if(tile.x<minX||tile.x>maxX||tile.y<minY||tile.y>maxY)continue;
  drawFoundation(ctx,tile,camera,tileScreen,assets,world,renderIndexes);
 }
 for(const door of construction.doorDrafts||[]){
  const width=door.width||1,height=door.height||1;
  if(door.x+width<minX||door.x>maxX||door.y+height<minY||door.y>maxY)continue;
  const dx=(door.x*TILE_SIZE-camera.x)*camera.zoom,dy=(door.y*TILE_SIZE-camera.y)*camera.zoom,spanW=width*tileScreen,spanH=height*tileScreen;
  drawDoorSprite(ctx,door,dx,dy,tileScreen,assets,construction,.46,time,villagers,renderIndexes);
 }
 for(const wall of construction.wallDrafts){if(wall.x<minX||wall.x>maxX||wall.y<minY||wall.y>maxY)continue;drawWallTile(ctx,wall,camera,tileScreen,assets,construction,time,villagers,renderIndexes);}
 for(const wall of construction.walls){const width=wall.type==="door"?(wall.width||1):1,height=wall.type==="door"?(wall.height||1):1;if(wall.x+width<minX||wall.x>maxX||wall.y+height<minY||wall.y>maxY)continue;drawWallTile(ctx,wall,camera,tileScreen,assets,construction,time,villagers,renderIndexes);}
 // Furniture sits on top of floors and below villagers; it never blocks movement.
 for(const item of construction.furniture||[]){if(item.x<minX||item.x>maxX||item.y<minY||item.y>maxY)continue;drawFurniture(ctx,item,camera,tileScreen,assets);}
 // Storage stacks are drawn on the exact floor tiles that hold them.
 for(const room of construction.rooms||[]){
  if(room.type!=="storage")continue;
  for(const point of room.cells||[]){
   if(point.x<minX||point.x>maxX||point.y<minY||point.y>maxY)continue;
   const px=(point.x*TILE_SIZE-camera.x)*camera.zoom,py=(point.y*TILE_SIZE-camera.y)*camera.zoom;
   ctx.save();ctx.fillStyle="#d9b66a12";ctx.fillRect(px,py,tileScreen,tileScreen);
   ctx.strokeStyle="#e3c78333";ctx.lineWidth=Math.max(.7,camera.zoom*.7);ctx.strokeRect(px+.5,py+.5,tileScreen-1,tileScreen-1);ctx.restore();
  }
  for(const slot of room.storageSlots||[]){
   if(preview?.type==="food-selection"&&slot.item==="food"&&slot.count>0&&slot.x>=minX&&slot.x<=maxX&&slot.y>=minY&&slot.y<=maxY){
    const fx=(slot.x*TILE_SIZE-camera.x)*camera.zoom,fy=(slot.y*TILE_SIZE-camera.y)*camera.zoom;
    ctx.save();ctx.fillStyle="#e9c66a35";ctx.fillRect(fx,fy,tileScreen,tileScreen);ctx.strokeStyle="#f4d58a";ctx.lineWidth=Math.max(2,camera.zoom*2);ctx.strokeRect(fx+2,fy+2,tileScreen-4,tileScreen-4);ctx.restore();
   }
   if(selectedGroundItem?.roomId===room.id&&selectedGroundItem.x===slot.x&&selectedGroundItem.y===slot.y&&slot.count>0){
    const sx=(slot.x*TILE_SIZE-camera.x)*camera.zoom,sy=(slot.y*TILE_SIZE-camera.y)*camera.zoom;
    ctx.save();ctx.fillStyle="#e9c66a24";ctx.fillRect(sx,sy,tileScreen,tileScreen);ctx.strokeStyle="#e6c879";ctx.lineWidth=Math.max(1.5,camera.zoom*1.6);ctx.strokeRect(sx+1.5,sy+1.5,tileScreen-3,tileScreen-3);ctx.restore();
   }
   if(!slot.count||slot.x<minX||slot.x>maxX||slot.y<minY||slot.y>maxY)continue;
   const px=(slot.x*TILE_SIZE-camera.x)*camera.zoom,py=(slot.y*TILE_SIZE-camera.y)*camera.zoom;
   if(tileScreen<17)continue;
   ctx.save();
   // Ground item art is deliberately smaller than the tile so it reads as
   // a loose stack rather than a wall-sized prop. Counts live in inspection.
   const itemSprite=assets?.storageItems?.[slot.item];
   if(itemSprite&&tileScreen>=18){
    // Berries and stones are smaller than bundled wood; every stack rests
    // on the same lower-tile baseline instead of floating near tile center.
    const compactItem=slot.item==="food"||slot.item==="stone";
    const maxWidth=tileScreen*(compactItem ? 0.42 : 0.5),maxHeight=tileScreen*(compactItem ? 0.32 : 0.39);
    const scale=Math.min(maxWidth/itemSprite.width,maxHeight/itemSprite.height);
    const spriteWidth=itemSprite.width*scale,spriteHeight=itemSprite.height*scale;
    const spriteX=px+(tileScreen-spriteWidth)/2;
    const spriteY=py+tileScreen*.90-spriteHeight;
    drawOutlinedItem(ctx,itemSprite,spriteX,spriteY,spriteWidth,spriteHeight,camera.zoom);
   }
   ctx.restore();
  }
 }
 for(const b of world.buildings){
  if(b.x+b.width<minX||b.x>maxX||b.y+b.height<minY||b.y>maxY)continue;
  drawBuilding(ctx,b,BUILDINGS.find(d=>d.id===b.type),camera,tileScreen,assets);
 }
 drawSelectedVillagerRoute(ctx,camera,villagers,renderAlpha);
 drawSettlers(ctx,camera,villagers,assets,time,world.gameTimeTicks,renderAlpha);
 if(preview?.type==="wall"){
  const px=(preview.x*TILE_SIZE-camera.x)*camera.zoom,py=(preview.y*TILE_SIZE-camera.y)*camera.zoom;
  const check=validateWallPlacement(world,preview.x,preview.y,villagers);
  const ghost={id:"cursor-wall",x:preview.x,y:preview.y,state:"draft"};
  const sprite=wallConnectionSprite(ghost,world.construction||{walls:[],wallDrafts:[]},assets,renderIndexes);
  ctx.save();ctx.globalAlpha=.48;if(sprite)drawWallCell(ctx,sprite,px,py,tileScreen);else{ctx.fillStyle="#8a5c37";ctx.fillRect(px,py,tileScreen,tileScreen);}ctx.restore();
 }else if(preview?.type==="door"){
  const px=(preview.x*TILE_SIZE-camera.x)*camera.zoom,py=(preview.y*TILE_SIZE-camera.y)*camera.zoom;
  const check=validateDoorPlacement(world,preview.x,preview.y,villagers,preview.doorType),valid=check.valid;
  const curtain=preview.doorType==="hide-curtain",horizontal=check.orientation==="horizontal";
  const spanW=(curtain&&horizontal?2:1)*tileScreen,spanH=(curtain&&!horizontal?2:1)*tileScreen;
  const doorPreview={x:preview.x,y:preview.y,doorType:preview.doorType,orientation:check.orientation,width:curtain?(horizontal?2:1):1,height:curtain?(!horizontal?2:1):1};
  drawDoorSprite(ctx,doorPreview,px,py,tileScreen,assets,world.construction||{walls:[]},.58,time,villagers,renderIndexes);
 }else if(preview?.type==="foundation"){
  const px=(preview.x*TILE_SIZE-camera.x)*camera.zoom,py=(preview.y*TILE_SIZE-camera.y)*camera.zoom;
  const cell=cellAt(world,preview.x,preview.y),valid=!!cell&&cell.buildable&&!cell.nodeId&&!cell.buildingId&&!foundationAt(world,preview.x,preview.y)&&!villagers.some(agent=>Math.floor(agent.x)===preview.x&&Math.floor(agent.y)===preview.y);
  drawFoundation(ctx,{x:preview.x,y:preview.y,state:"planned",deliveredMaterials:{wood:0},requiredMaterials:{wood:2}},camera,tileScreen,assets,world,renderIndexes);
 }else if(preview?.type==="sleeping-mat"){
  const px=(preview.x*TILE_SIZE-camera.x)*camera.zoom,py=(preview.y*TILE_SIZE-camera.y)*camera.zoom;
  const check=validateFurniturePlacement(world,preview.x,preview.y,villagers,preview.rotation),vertical=preview.rotation===1,spanW=(vertical?1:2)*tileScreen,spanH=(vertical?2:1)*tileScreen,variant=(vertical?0:2)+(((preview.x*7+preview.y*13+world.seed)>>>0)%2),sprite=assets?.furnitureMats?.[variant];
  if(sprite){const scale=vertical?spanH*.96/sprite.height:spanW*.96/sprite.width,w=sprite.width*scale,h=sprite.height*scale;ctx.save();ctx.globalAlpha=check.valid ? .50 : .24;ctx.drawImage(sprite,px+(spanW-w)/2,py+(spanH-h)/2,w,h);ctx.restore();}
 }else if(preview?.type==="room-storage"){
  const enclosure=findEnclosedRoomAt(world,preview.x,preview.y);
  ctx.save();
  if(enclosure){
   ctx.fillStyle="#d5b66b44";ctx.strokeStyle="#f1d69a";ctx.lineWidth=Math.max(1.5,camera.zoom*1.5);
   for(const point of enclosure.cells){
    if(point.x<minX||point.x>maxX||point.y<minY||point.y>maxY)continue;
    const px=(point.x*TILE_SIZE-camera.x)*camera.zoom,py=(point.y*TILE_SIZE-camera.y)*camera.zoom;
    ctx.fillRect(px,py,tileScreen,tileScreen);ctx.strokeRect(px+1,py+1,tileScreen-2,tileScreen-2);
   }
  }else{
   const px=(preview.x*TILE_SIZE-camera.x)*camera.zoom,py=(preview.y*TILE_SIZE-camera.y)*camera.zoom;
   ctx.fillStyle="#d85c4b55";ctx.fillRect(px,py,tileScreen,tileScreen);
  }
  ctx.restore();
 }else if(preview){
  const d=BUILDINGS.find(item=>item.id===preview.type);
  if(d){
   const check=validateFootprint(world,d,preview.x,preview.y,preview.rotation,villagers);
   const w=(preview.rotation%2?d.height:d.width)*tileScreen,h=(preview.rotation%2?d.width:d.height)*tileScreen;
   const px=(preview.x*TILE_SIZE-camera.x)*camera.zoom,py=(preview.y*TILE_SIZE-camera.y)*camera.zoom;
   drawBuilding(ctx,{type:d.id,x:preview.x,y:preview.y,width:w/tileScreen,height:h/tileScreen,rotation:preview.rotation||0,state:"planned",requiredMaterials:{}},d,camera,tileScreen,assets);
  }
 }

 // Apply atmospheric shading to the completed world pass, before the DOM-based HUD.
 // The lighting module throttles its cached raycast/normal pass independently of simulation.
 renderDynamicLighting(ctx,canvas,camera,world,time,villagers,renderAlpha);

}
