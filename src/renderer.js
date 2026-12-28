import{TILE_SIZE,WORLD_SIZE,cellAt,validateFootprint,ensureConstructionLayer,foundationAt,validateWallPlacement,validateDoorPlacement,findEnclosedRoomAt,validateFurniturePlacement}from"./world.js";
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
 const scale=1.5,drawSize=size*scale,offset=(drawSize-size)/2;
 ctx.save();
 ctx.beginPath();ctx.rect(x,y,size,size);ctx.clip();
 ctx.translate(x+size/2,y+size/2);
 if(rotation)ctx.rotate(rotation*Math.PI/2);
 ctx.drawImage(sprite,-drawSize/2,-drawSize/2,drawSize,drawSize);
 ctx.restore();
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
 const sx=(b.x*TILE_SIZE-camera.x)*camera.zoom,sy=(b.y*TILE_SIZE-camera.y)*camera.zoom,w=b.width*size,h=b.height*size,planned=b.state!=="completed";
 ctx.save();if(planned)ctx.globalAlpha=b.state==="building"?.68:.48;
 if(b.type==="campfire"){const cx=sx+w/2,cy=sy+h/2,r=size*.34;ctx.fillStyle="#686957";for(let i=0;i<8;i++){const a=i*Math.PI/4;ctx.fillRect(cx+Math.cos(a)*r-size*.07,cy+Math.sin(a)*r-size*.07,size*.14,size*.14);}ctx.fillStyle="#493528";ctx.fillRect(cx-size*.22,cy-size*.045,size*.44,size*.09);ctx.fillRect(cx-size*.045,cy-size*.22,size*.09,size*.44);ctx.fillStyle="#d58a42";ctx.fillRect(cx-size*.10,cy-size*.15,size*.20,size*.28);ctx.fillStyle="#f0c56c";ctx.fillRect(cx-size*.045,cy-size*.11,size*.09,size*.17);}
 else{const floor=b.type==="lean-to"?assets?.ground?.[1]?.[variation(b.x,b.y,0)%4]:assets?.ground?.[2]?.[variation(b.x,b.y,1)%4];if(floor)for(let y=0;y<b.height;y++)for(let x=0;x<b.width;x++)ctx.drawImage(floor,sx+x*size,sy+y*size,size,size);const wallH=assets?.wallCells?.[0]?.[2],wallV=assets?.wallCells?.[2]?.[0],tl=assets?.wallCells?.[1]?.[0],tr=assets?.wallCells?.[1]?.[3],bl=assets?.wallCells?.[3]?.[1],br=assets?.wallCells?.[3]?.[3];for(let x=0;x<b.width;x++){drawWallCell(ctx,x===0?tl:x===b.width-1?tr:wallH,sx+x*size,sy,size);if(!(b.rotation%2===0&&x===Math.floor(b.width/2))&&!(b.rotation%2===1&&x===b.width-1))drawWallCell(ctx,x===0?bl:x===b.width-1?br:wallH,sx+x*size,sy+(b.height-1)*size,size);}for(let y=1;y<b.height-1;y++){drawWallCell(ctx,wallV,sx,sy+y*size,size);if(!(b.rotation%2===1&&y===Math.floor(b.height/2)))drawWallCell(ctx,wallV,sx+(b.width-1)*size,sy+y*size,size);}}
 if(planned){const p=Math.max(0,Math.min(1,b.constructionProgress||0));ctx.fillStyle="#65d5c51c";ctx.fillRect(sx,sy,w,h);ctx.strokeStyle="#a7eee1";ctx.lineWidth=Math.max(1.2,camera.zoom*1.35);ctx.setLineDash([Math.max(3,size*.13),Math.max(2,size*.08)]);ctx.strokeRect(sx+1,sy+1,w-2,h-2);ctx.setLineDash([]);if(b.state==="building"){ctx.fillStyle="#17241c55";ctx.fillRect(sx,sy,w,h*(1-p));ctx.fillStyle="#d8e7b2";ctx.fillRect(sx,sy+h*(1-p)-Math.max(1,size*.035),w,Math.max(1,size*.035));}}
 ctx.restore();
}

function drawFurniture(ctx,item,camera,size,assets){
 const vertical=(item.height||1)>(item.width||2),spanW=(item.width||2)*size,spanH=(item.height||1)*size;
 const x=(item.x*TILE_SIZE-camera.x)*camera.zoom,y=(item.y*TILE_SIZE-camera.y)*camera.zoom;
 const sprite=assets?.furnitureMats?.[item.variant??(vertical?0:2)];if(!sprite)return;
 const scale=vertical?spanH*.96/sprite.height:spanW*.96/sprite.width,w=sprite.width*scale,h=sprite.height*scale;
 ctx.save();if(item.state==="planned"||item.state==="building")ctx.globalAlpha=.9;
 ctx.drawImage(sprite,x+(spanW-w)/2,y+(spanH-h)/2,w,h);
 if(item.state==="demolition-planned"){ctx.fillStyle="#b94f3c55";ctx.fillRect(x,y,spanW,spanH);ctx.strokeStyle="#ff9b86";ctx.lineWidth=Math.max(2,camera.zoom*2);ctx.beginPath();ctx.moveTo(x+spanW*.12,y+spanH*.12);ctx.lineTo(x+spanW*.88,y+spanH*.88);ctx.moveTo(x+spanW*.88,y+spanH*.12);ctx.lineTo(x+spanW*.12,y+spanH*.88);ctx.stroke();}
 else if(item.state!=="completed"){ctx.fillStyle="#55c9d522";ctx.fillRect(x,y,spanW,spanH);ctx.strokeStyle="#a7eee1";ctx.lineWidth=Math.max(2,camera.zoom*1.8);ctx.setLineDash([Math.max(4,size*.2),Math.max(3,size*.12)]);ctx.strokeRect(x+2,y+2,spanW-4,spanH-4);ctx.setLineDash([]);}
 ctx.restore();
}

function drawFoundationSurface(ctx,surface,x,y,size){
 if(!surface)return;
 // Woven thatch is a fine photographic texture, not pixel art. Smooth only
 // this material while the camera scales it, avoiding harsh shimmer/aliasing
 // at fractional pinch-zoom levels without softening the rest of the game.
 ctx.save();
 ctx.imageSmoothingEnabled=true;
 ctx.imageSmoothingQuality="high";
 ctx.drawImage(surface,x,y,size,size);
 ctx.restore();
}
function drawFoundationWallAprons(ctx,tile,sx,sy,size,surface,camera,world){
 const walls=[...(world.construction?.walls||[]),...(world.construction?.wallDrafts||[])];
 const neighbors=[
  {x:tile.x,y:tile.y-1,side:"south"},
  {x:tile.x+1,y:tile.y,side:"west"},
  {x:tile.x,y:tile.y+1,side:"north"},
  {x:tile.x-1,y:tile.y,side:"east"}
 ];
 for(const neighbor of neighbors){
  const wall=walls.find(item=>item.x===neighbor.x&&item.y===neighbor.y&&
   ["planned","draft","building","completed","demolition-planned"].includes(item.state));
  if(!wall)continue;
  const wx=Math.round((wall.x*TILE_SIZE-camera.x)*camera.zoom);
  const wy=Math.round((wall.y*TILE_SIZE-camera.y)*camera.zoom);
  let clip;
  if(neighbor.side==="south")clip=[wx,wy+size/2,size,size/2];
  else if(neighbor.side==="north")clip=[wx,wy,size,size/2];
  else if(neighbor.side==="west")clip=[wx,wy,size/2,size];
  else clip=[wx+size/2,wy,size/2,size];
  ctx.save();ctx.beginPath();ctx.rect(...clip);ctx.clip();
  if(surface)drawFoundationSurface(ctx,surface,wx,wy,size);
  else{ctx.fillStyle="#9b7047";ctx.fillRect(wx,wy,size,size);}
  ctx.restore();
 }
}
function drawFoundation(ctx,tile,camera,size,assets,world){
 const sx=Math.round((tile.x*TILE_SIZE-camera.x)*camera.zoom),sy=Math.round((tile.y*TILE_SIZE-camera.y)*camera.zoom);
 if(tile.state==="demolition-planned"){
  const choices=assets?.ground?.[1],surface=choices?.[((tile.x*7+tile.y*13)>>>0)%Math.max(1,choices.length)];
  if(surface)drawFoundationSurface(ctx,surface,sx,sy,size);else{ctx.fillStyle="#9b7047";ctx.fillRect(sx,sy,size,size);}
  drawFoundationWallAprons(ctx,tile,sx,sy,size,surface,camera,world);
  ctx.save();ctx.fillStyle="#b94f3c55";ctx.fillRect(sx,sy,size,size);ctx.strokeStyle="#f18b72";ctx.lineWidth=Math.max(2,camera.zoom*2);ctx.beginPath();ctx.moveTo(sx+size*.2,sy+size*.2);ctx.lineTo(sx+size*.8,sy+size*.8);ctx.moveTo(sx+size*.8,sy+size*.2);ctx.lineTo(sx+size*.2,sy+size*.8);ctx.stroke();ctx.strokeRect(sx+1,sy+1,size-2,size-2);ctx.restore();return;
 }
 if(tile.state==="planned"){ctx.save();ctx.globalAlpha=.48;if(surface)drawFoundationSurface(ctx,surface,sx,sy,size);else{ctx.fillStyle="#9b7047";ctx.fillRect(sx,sy,size,size);}ctx.globalAlpha=1;drawFoundationWallAprons(ctx,tile,sx,sy,size,surface,camera,world);ctx.fillStyle="#62d1c51b";ctx.fillRect(sx,sy,size,size);ctx.strokeStyle="#a7eee1";ctx.lineWidth=Math.max(1.2,camera.zoom*1.35);ctx.setLineDash([Math.max(3,size*.14),Math.max(2,size*.08)]);ctx.strokeRect(sx+1,sy+1,size-2,size-2);ctx.setLineDash([]);const delivered=tile.deliveredMaterials?.wood||0,required=tile.requiredMaterials?.wood||2,bw=size*.62,bh=Math.max(2,size*.055),bx=sx+(size-bw)/2,by=sy+size*.82;ctx.fillStyle="#17241dcc";ctx.fillRect(bx,by,bw,bh);ctx.fillStyle="#d7c18b";ctx.fillRect(bx,by,bw*Math.min(1,delivered/Math.max(1,required)),bh);ctx.restore();return;}
 const choices=assets?.ground?.[1];
 const surface=choices?.[((tile.x*7+tile.y*13)>>>0)%Math.max(1,choices.length)];
 if(tile.state==="building"){
  if(surface)drawFoundationSurface(ctx,surface,sx,sy,size);else{ctx.fillStyle="#9b7047";ctx.fillRect(sx,sy,size,size);}
  drawFoundationWallAprons(ctx,tile,sx,sy,size,surface,camera,world);
  const progress=Math.max(0,Math.min(1,tile.constructionProgress||0));
  ctx.save();ctx.fillStyle="#20291f99";ctx.fillRect(sx,sy,size,size*(1-progress));
  ctx.strokeStyle="#e6c58a";ctx.lineWidth=Math.max(1,camera.zoom);ctx.strokeRect(sx+1,sy+1,size-2,size-2);
  ctx.fillStyle="#f0d49a";ctx.fillRect(sx+size*.12,sy+size*(1-progress),size*.76,Math.max(1,size*.06));
  ctx.restore();return;
 }
 const finishedSurface=choices?.[((tile.x*7+tile.y*13)>>>0)%Math.max(1,choices.length)];
 if(finishedSurface)drawFoundationSurface(ctx,finishedSurface,sx,sy,size);
 else{ctx.fillStyle="#9b7047";ctx.fillRect(sx,sy,size,size);ctx.strokeStyle="#67482f";ctx.lineWidth=Math.max(1,camera.zoom);ctx.strokeRect(sx+1,sy+1,size-2,size-2);}
 drawFoundationWallAprons(ctx,tile,sx,sy,size,finishedSurface,camera,world);
}
function drawDoorSprite(ctx,door,sx,sy,size,assets,construction,alpha=1,time=0,villagers=[]){
 const horizontal=door.orientation==="horizontal";
 const width=door.width||1,height=door.height||1;
 const spanW=width*size,spanH=height*size;
 const wallTiles=[...(construction.walls||[]),...(construction.wallDrafts||[])];
 const wallAt=(x,y)=>wallTiles.some(other=>other.type!=="door"&&other.x===x&&other.y===y&&other.state!=="demolition-planned");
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
  const swing=[0,1,2,3,2,1];
  frame=approaching?swing[Math.floor(time/115)%swing.length]:0;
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
function getWallConnectionSprite(wall,construction,assets){const all=[...(construction.walls||[]),...(construction.wallDrafts||[])];const has=(dx,dy)=>{const nx=wall.x+dx,ny=wall.y+dy;return all.some(other=>{if((other.id!=null&&other.id===wall.id)||(other.x===wall.x&&other.y===wall.y&&other.type===wall.type)||other.state==="demolition-planned")return false;if(other.type!=="door")return other.x===nx&&other.y===ny;const dw=other.width||1,dh=other.height||1;if(other.orientation==="horizontal")return ny===other.y&&nx>=other.x&&nx<other.x+dw;if(other.orientation==="vertical")return nx===other.x&&ny>=other.y&&ny<other.y+dh;return false;});};const n=has(0,-1),e=has(1,0),south=has(0,1),west=has(-1,0),row=n?(south?2:3):(south?1:0),col=e?(west?2:1):(west?3:0);return assets?.wallCells?.[row]?.[col]||null;}
function drawWallTile(ctx,wall,camera,size,assets,construction,time=0,villagers=[]){
 const sx=Math.round((wall.x*TILE_SIZE-camera.x)*camera.zoom),sy=Math.round((wall.y*TILE_SIZE-camera.y)*camera.zoom);
 if(wall.type==="door"&&(wall.state==="completed"||wall.state==="building"||wall.state==="demolition-planned")){
  drawDoorSprite(ctx,wall,sx,sy,size,assets,construction,1,time,villagers);
  if(wall.state==="building"){ctx.save();ctx.fillStyle="#20291f99";ctx.fillRect(sx,sy,(wall.width||1)*size,(wall.height||1)*size*(1-Math.max(0,Math.min(1,wall.constructionProgress||0))));ctx.restore();}
  if(wall.state==="demolition-planned"){ctx.save();ctx.fillStyle="#e8755b44";ctx.fillRect(sx,sy,size,size);ctx.strokeStyle="#f18b72";ctx.lineWidth=Math.max(2,size*.1);ctx.strokeRect(sx+2,sy+2,(wall.width||1)*size-4,(wall.height||1)*size-4);ctx.restore();}
  return;
 }
 const footprintW=(wall.type==="door"?(wall.width||1):1)*size,footprintH=(wall.type==="door"?(wall.height||1):1)*size;
 if(wall.type==="door")drawDoorSprite(ctx,wall,sx,sy,size,assets,construction,.42,time,villagers);
 if(wall.state==="draft"||wall.state==="planned"){ctx.save();if(wall.type!=="door"){const ghost=getWallConnectionSprite(wall,construction,assets);if(ghost){ctx.globalAlpha=.52;drawWallCell(ctx,ghost,sx,sy,size);ctx.globalAlpha=1;}}ctx.fillStyle="#55cfc51b";ctx.fillRect(sx,sy,footprintW,footprintH);ctx.strokeStyle="#a7eee1";ctx.lineWidth=Math.max(1.35,camera.zoom*1.5);ctx.setLineDash([Math.max(3,size*.14),Math.max(2,size*.08)]);ctx.strokeRect(sx+1,sy+1,footprintW-2,footprintH-2);ctx.setLineDash([]);if(wall.state==="planned"){const delivered=wall.deliveredMaterials?.wood||0,required=wall.requiredMaterials?.wood||4,by=sy+footprintH-size*.13,bh=Math.max(2,size*.055),bx=sx+size*.12,bw=Math.max(0,footprintW-size*.24);ctx.fillStyle="#17241dcc";ctx.fillRect(bx,by,bw,bh);ctx.fillStyle="#d7c18b";ctx.fillRect(bx,by,bw*Math.min(1,delivered/Math.max(1,required)),bh);}ctx.restore();return;}
 // The 4 × 4 wall atlas encodes every cardinal connection pattern:
 // rows = no vertical / south / north+south / north; columns = no horizontal / east / east+west / west.
 // Building and demolition-marked neighbors remain physically connected.
 // A multi-tile door is stored once at its origin, but both end
 // supports must see it as their wall-line neighbor. Only the two
 // opposing support positions count; perpendicular corner walls keep
 // their own independent atlas connections.
 const sprite=getWallConnectionSprite(wall,construction,assets);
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
function drawSelectedVillagerRoute(ctx,camera,villagers){
 const villager=villagers?.find(person=>person.selected);
 const path=villager?.path;
 if(!path?.length)return;
 const point=(x,y)=>({x:(x*TILE_SIZE-camera.x)*camera.zoom,y:(y*TILE_SIZE-camera.y)*camera.zoom});
 const points=[point(villager.x,villager.y),...path.map(step=>point(step.x+.5,step.y+.5))];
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
function drawSettlers(ctx,camera,villagers,assets,time){
 if(!assets?.characters||!villagers)return;
 for(const villager of villagers){
  const character=assets.characters[villager.species];
  if(!character)continue;
  const action=villager.action==="eat"?"eat":villager.action==="carry"?"carry":villager.action==="work"?"work":"move";
  const rows=character[action]||character.move;
  const row=Math.max(0,["south","north","west","east"].indexOf(villager.facing));
  // The replacement rear-view sheets correct the north-facing walk/idle pose.
  // Action-specific atlases remain in use while carrying, working, or eating.
  const frames=action==="move"&&row===1&&character.back?.length?character.back:rows?.[row];
  if(!frames?.length)continue;
  const moving=villager.state==="move";
  const actionFrames=action==="eat"?frames:action==="carry"?(villager.carryType==="stone"?frames.slice(2,4):frames.slice(0,2)):frames;
  const animating=moving||action==="work"||action==="eat";
  const frameIndex=action==="eat"?Math.min(actionFrames.length-1,Math.floor(villager.animationTime/0.3)):Math.floor(villager.animationTime/(action==="work"?0.19:0.15))%actionFrames.length;
  const frame=animating?actionFrames[frameIndex]:actionFrames[0];
  const size=52*camera.zoom;
  const bob=Math.sin(time/430+villager.phase)*1.15*camera.zoom;
  const sx=(villager.x*TILE_SIZE-camera.x)*camera.zoom;
  const sy=(villager.y*TILE_SIZE-camera.y)*camera.zoom;
  if(villager.selected){
   ctx.save();ctx.strokeStyle="#f0c879";ctx.fillStyle="#f0c87922";
   ctx.lineWidth=Math.max(1.5,2*camera.zoom);ctx.beginPath();
   ctx.ellipse(sx,sy+size*.29,Math.max(9,size*.31),Math.max(4,size*.115),0,0,Math.PI*2);
   ctx.fill();ctx.stroke();ctx.restore();
  }
  ctx.drawImage(frame,sx-size/2,sy-size/2+bob,size,size);
 }
}
const terrainCache = new WeakMap();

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

export function renderWorld(ctx,canvas,camera,world,preview,assets,time=0,villagers=[],selectedGroundItem=null){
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
  drawNode(ctx,node,(node.x*TILE_SIZE-camera.x)*camera.zoom,(node.y*TILE_SIZE-camera.y)*camera.zoom,tileScreen,assets);
 }
 const construction=ensureConstructionLayer(world);
 for(const tile of construction.foundationDrafts){
  if(tile.x<minX||tile.x>maxX||tile.y<minY||tile.y>maxY)continue;
  const px=(tile.x*TILE_SIZE-camera.x)*camera.zoom,py=(tile.y*TILE_SIZE-camera.y)*camera.zoom;
  const choices=assets?.ground?.[1],surface=choices?.[((tile.x*7+tile.y*13)>>>0)%Math.max(1,choices.length)];ctx.save();ctx.globalAlpha=.48;if(surface)drawFoundationSurface(ctx,surface,px,py,tileScreen);ctx.globalAlpha=1;ctx.fillStyle="#62d1c51b";ctx.fillRect(px,py,tileScreen,tileScreen);ctx.strokeStyle="#a7eee1";ctx.lineWidth=Math.max(1.2,camera.zoom*1.35);ctx.setLineDash([Math.max(3,tileScreen*.14),Math.max(2,tileScreen*.08)]);ctx.strokeRect(px+1,py+1,tileScreen-2,tileScreen-2);ctx.setLineDash([]);ctx.restore();
 }
 for(const tile of construction.foundations){
  if(tile.x<minX||tile.x>maxX||tile.y<minY||tile.y>maxY)continue;
  drawFoundation(ctx,tile,camera,tileScreen,assets,world);
 }
 for(const door of construction.doorDrafts||[]){
  const width=door.width||1,height=door.height||1;
  if(door.x+width<minX||door.x>maxX||door.y+height<minY||door.y>maxY)continue;
  const dx=(door.x*TILE_SIZE-camera.x)*camera.zoom,dy=(door.y*TILE_SIZE-camera.y)*camera.zoom,spanW=width*tileScreen,spanH=height*tileScreen;
  drawDoorSprite(ctx,door,dx,dy,tileScreen,assets,construction,.58,time,villagers);
  ctx.save();ctx.fillStyle="#6fc7c033";ctx.fillRect(dx,dy,spanW,spanH);
  ctx.strokeStyle="#9ce8df";ctx.lineWidth=Math.max(2,camera.zoom*2);ctx.strokeRect(dx+tileScreen*.08,dy+tileScreen*.08,spanW-tileScreen*.16,spanH-tileScreen*.16);ctx.restore();
 }
 for(const wall of construction.wallDrafts){if(wall.x<minX||wall.x>maxX||wall.y<minY||wall.y>maxY)continue;drawWallTile(ctx,{...wall,state:"draft"},camera,tileScreen,assets,construction,time,villagers);}
 for(const wall of construction.walls){const width=wall.type==="door"?(wall.width||1):1,height=wall.type==="door"?(wall.height||1):1;if(wall.x+width<minX||wall.x>maxX||wall.y+height<minY||wall.y>maxY)continue;drawWallTile(ctx,wall,camera,tileScreen,assets,construction,time,villagers);}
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
    const maxWidth=tileScreen*.5,maxHeight=tileScreen*.39;
    const scale=Math.min(maxWidth/itemSprite.width,maxHeight/itemSprite.height);
    const spriteWidth=itemSprite.width*scale,spriteHeight=itemSprite.height*scale;
    ctx.drawImage(itemSprite,px+(tileScreen-spriteWidth)/2,py+tileScreen*.04+(tileScreen*.42-spriteHeight)/2,spriteWidth,spriteHeight);
   }
   ctx.restore();
  }
 }
 for(const b of world.buildings){
  if(b.x+b.width<minX||b.x>maxX||b.y+b.height<minY||b.y>maxY)continue;
  drawBuilding(ctx,b,BUILDINGS.find(d=>d.id===b.type),camera,tileScreen,assets);
 }
 drawSelectedVillagerRoute(ctx,camera,villagers);
 drawSettlers(ctx,camera,villagers,assets,time);
 if(preview?.type==="wall"){
  const px=(preview.x*TILE_SIZE-camera.x)*camera.zoom,py=(preview.y*TILE_SIZE-camera.y)*camera.zoom;
  const check=validateWallPlacement(world,preview.x,preview.y,villagers);
  drawWallTile(ctx,{id:"placement-preview",type:"wall",x:preview.x,y:preview.y,state:"draft"},camera,tileScreen,assets,world.construction||{walls:[],wallDrafts:[]},time,villagers);ctx.save();ctx.fillStyle=check.valid?"#d9e6a018":"#d85c4b44";ctx.fillRect(px,py,tileScreen,tileScreen);ctx.strokeStyle=check.valid?"#d9efad":"#ff9b86";ctx.lineWidth=Math.max(1.5,camera.zoom*1.5);ctx.strokeRect(px+1,py+1,tileScreen-2,tileScreen-2);ctx.restore();
 }else if(preview?.type==="door"){
  const px=(preview.x*TILE_SIZE-camera.x)*camera.zoom,py=(preview.y*TILE_SIZE-camera.y)*camera.zoom;
  const check=validateDoorPlacement(world,preview.x,preview.y,villagers,preview.doorType),valid=check.valid;
  const curtain=preview.doorType==="hide-curtain",horizontal=check.orientation==="horizontal";
  const spanW=(curtain&&horizontal?2:1)*tileScreen,spanH=(curtain&&!horizontal?2:1)*tileScreen;
  const doorPreview={x:preview.x,y:preview.y,doorType:preview.doorType,orientation:check.orientation,width:curtain?(horizontal?2:1):1,height:curtain?(!horizontal?2:1):1};
  drawDoorSprite(ctx,doorPreview,px,py,tileScreen,assets,world.construction||{walls:[]},.58,time,villagers);
  ctx.save();ctx.fillStyle=valid?"#d9e6a044":"#d85c4b66";ctx.fillRect(px,py,spanW,spanH);
  ctx.strokeStyle=valid?"#e6efaa":"#ff9b86";ctx.lineWidth=2;ctx.setLineDash([5,3]);ctx.strokeRect(px+1,py+1,spanW-2,spanH-2);ctx.setLineDash([]);ctx.restore();
 }else if(preview?.type==="foundation"){
  const px=(preview.x*TILE_SIZE-camera.x)*camera.zoom,py=(preview.y*TILE_SIZE-camera.y)*camera.zoom;
  const cell=cellAt(world,preview.x,preview.y),valid=!!cell&&cell.buildable&&!cell.nodeId&&!cell.buildingId&&!foundationAt(world,preview.x,preview.y)&&!villagers.some(agent=>Math.floor(agent.x)===preview.x&&Math.floor(agent.y)===preview.y);
  const choices=assets?.ground?.[1],surface=choices?.[((preview.x*7+preview.y*13)>>>0)%Math.max(1,choices.length)];ctx.save();ctx.globalAlpha=.5;if(surface)drawFoundationSurface(ctx,surface,px,py,tileScreen);ctx.globalAlpha=1;ctx.fillStyle=valid?"#d9e6a018":"#d85c4b44";ctx.fillRect(px,py,tileScreen,tileScreen);ctx.strokeStyle=valid?"#d9efad":"#ff9b86";ctx.lineWidth=Math.max(1.5,camera.zoom*1.5);ctx.setLineDash([Math.max(3,tileScreen*.14),Math.max(2,tileScreen*.08)]);ctx.strokeRect(px+1,py+1,tileScreen-2,tileScreen-2);ctx.setLineDash([]);ctx.restore();
 }else if(preview?.type==="sleeping-mat"){
  const px=(preview.x*TILE_SIZE-camera.x)*camera.zoom,py=(preview.y*TILE_SIZE-camera.y)*camera.zoom;
  const check=validateFurniturePlacement(world,preview.x,preview.y,villagers,preview.rotation),vertical=preview.rotation===1,spanW=(vertical?1:2)*tileScreen,spanH=(vertical?2:1)*tileScreen,variant=(vertical?0:2)+(((preview.x*7+preview.y*13+world.seed)>>>0)%2),sprite=assets?.furnitureMats?.[variant];
  if(sprite){const scale=vertical?spanH*.96/sprite.height:spanW*.96/sprite.width,w=sprite.width*scale,h=sprite.height*scale;ctx.save();ctx.globalAlpha=check.valid ? .92 : .3;ctx.drawImage(sprite,px+(spanW-w)/2,py+(spanH-h)/2,w,h);ctx.restore();}
  ctx.save();ctx.fillStyle=check.valid?"#55c9d52b":"#d85c4b44";ctx.fillRect(px,py,spanW,spanH);ctx.strokeStyle=check.valid?"#a7eee1":"#ff9b86";ctx.lineWidth=Math.max(2,camera.zoom*1.8);ctx.setLineDash([Math.max(5,tileScreen*.2),Math.max(3,tileScreen*.12)]);ctx.strokeRect(px+2,py+2,spanW-4,spanH-4);ctx.setLineDash([]);ctx.restore();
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
   drawBuilding(ctx,{type:preview.type,x:preview.x,y:preview.y,width:w/tileScreen,height:h/tileScreen,rotation:preview.rotation||0,state:"planned"},d,camera,tileScreen,assets);ctx.save();ctx.fillStyle=check.valid?"#d9e6a012":"#d85c4b40";ctx.fillRect(px,py,w,h);ctx.strokeStyle=check.valid?"#d9efad":"#ff9b86";ctx.lineWidth=Math.max(1.5,camera.zoom*1.5);ctx.setLineDash([Math.max(3,tileScreen*.14),Math.max(2,tileScreen*.08)]);ctx.strokeRect(px+1,py+1,w-2,h-2);ctx.setLineDash([]);ctx.restore();
  }
 }
}
