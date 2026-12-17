import{TILE_SIZE,WORLD_SIZE,cellAt,validateFootprint}from"./world.js";
export const BUILDINGS=[
{id:"lean-to",name:"Lean-to Shelter",detail:"A simple place to sleep · 3 × 2",icon:"⌂",width:3,height:2,cost:{wood:8},color:"#a87845"},
{id:"storehouse",name:"Small Storehouse",detail:"Keep gathered supplies dry · 2 × 2",icon:"▤",width:2,height:2,cost:{wood:10},color:"#8b6945"},
{id:"campfire",name:"Campfire",detail:"A warm gathering point · 1 × 1",icon:"♨",width:1,height:1,cost:{wood:4},color:"#b85f35"}];
const PALETTE={grass:["#68784b","#718052","#647346"],clearing:["#8a8958","#92905d","#858451"],dirt:["#90734d","#987c55","#876d49"],stone:["#77796a","#828474"],mud:["#655b43","#716347"]};
function variation(x,y,seed){let n=Math.imul(x+seed,374761393)^Math.imul(y-seed,668265263);n=Math.imul(n^n>>>13,1274126177);return(n^n>>>16)>>>0;}
function drawGround(ctx,cell,seed,sx,sy,size){const colors=PALETTE[cell.terrain]||PALETTE.grass;ctx.fillStyle=colors[variation(cell.x,cell.y,seed)%colors.length];ctx.fillRect(sx,sy,size+.5,size+.5);const noise=variation(cell.x*3,cell.y*7,seed);ctx.fillStyle="#26362222";if(noise%4===0)ctx.fillRect(sx+size*.22,sy+size*.28,Math.max(1,size*.12),Math.max(1,size*.12));if(noise%7===0)ctx.fillRect(sx+size*.68,sy+size*.64,Math.max(1,size*.1),Math.max(1,size*.1));}
function drawNode(ctx,node,sx,sy,size){const cx=sx+size/2,cy=sy+size/2;if(node.type==="tree"){ctx.fillStyle="#443b2a";ctx.fillRect(cx-size*.09,cy,size*.18,size*.34);ctx.fillStyle="#354d30";ctx.fillRect(cx-size*.34,cy-size*.28,size*.68,size*.43);ctx.fillStyle="#49633a";ctx.fillRect(cx-size*.27,cy-size*.42,size*.54,size*.36);ctx.fillStyle="#718052";ctx.fillRect(cx-size*.13,cy-size*.36,size*.18,size*.12);}else if(node.type==="rock"){ctx.fillStyle="#5d6259";ctx.fillRect(cx-size*.28,cy-size*.2,size*.56,size*.4);ctx.fillStyle="#8c9180";ctx.fillRect(cx-size*.17,cy-size*.2,size*.25,size*.13);}else{ctx.fillStyle="#52683a";ctx.fillRect(cx-size*.23,cy-size*.12,size*.46,size*.27);ctx.fillStyle="#bd6548";ctx.fillRect(cx-size*.1,cy-size*.16,size*.09,size*.09);ctx.fillRect(cx+size*.06,cy-size*.04,size*.08,size*.08);}}
function drawBuilding(ctx,b,d,camera,size){
 const sx=(b.x*TILE_SIZE-camera.x)*camera.zoom,sy=(b.y*TILE_SIZE-camera.y)*camera.zoom,w=b.width*size,h=b.height*size,wall=Math.max(3,size*.13);
 if(b.type==="campfire"){const cx=sx+w/2,cy=sy+h/2,r=size*.34;ctx.fillStyle="#686957";for(let i=0;i<8;i++){const a=i*Math.PI/4;ctx.fillRect(cx+Math.cos(a)*r-size*.07,cy+Math.sin(a)*r-size*.07,size*.14,size*.14);}ctx.fillStyle="#493528";ctx.fillRect(cx-size*.22,cy-size*.045,size*.44,size*.09);ctx.fillRect(cx-size*.045,cy-size*.22,size*.09,size*.44);ctx.fillStyle="#d58a42";ctx.fillRect(cx-size*.10,cy-size*.15,size*.20,size*.28);ctx.fillStyle="#f0c56c";ctx.fillRect(cx-size*.045,cy-size*.11,size*.09,size*.17);return;}
 ctx.fillStyle="#33291f";ctx.fillRect(sx,sy,w,h);ctx.fillStyle="#a18a64";ctx.fillRect(sx+2,sy+2,w-4,h-4);ctx.fillStyle="#c0a77b";
 for(let y=0;y<b.height;y++)for(let x=0;x<b.width;x++)ctx.fillRect(sx+x*size+3,sy+y*size+3,size-6,size-6);
 ctx.fillStyle=d?.color||"#92704a";ctx.fillRect(sx,sy,w,wall);ctx.fillRect(sx,sy,wall,h);ctx.fillRect(sx,sy+h-wall,wall,wall);
 if(b.rotation%2===0){ctx.fillRect(sx+w-wall,sy,wall,h);ctx.fillRect(sx,sy+h-wall,(w-size)/2,wall);ctx.fillRect(sx+(w+size)/2,sy+h-wall,(w-size)/2,wall);}
 else{ctx.fillRect(sx+w-wall,sy,(w-size)/2,wall);ctx.fillRect(sx+w-wall,sy+(h+size)/2,(w-size)/2,wall);ctx.fillRect(sx,sy+h-wall,w,wall);}
 ctx.fillStyle="#4b3424";if(b.rotation%2===0)ctx.fillRect(sx+(w-size*.34)/2,sy+h-size*.19,size*.34,size*.19);else ctx.fillRect(sx+w-size*.19,sy+(h-size*.34)/2,size*.19,size*.34);
 ctx.strokeStyle="#e8d2a0";ctx.lineWidth=Math.max(1,camera.zoom);ctx.strokeRect(sx+1,sy+1,w-2,h-2);
}
export function renderWorld(ctx,canvas,camera,world,preview){
 const dpr=Math.min(window.devicePixelRatio||1,2),width=canvas.clientWidth,height=canvas.clientHeight;if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);}
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.imageSmoothingEnabled=false;ctx.fillStyle="#3d4d32";ctx.fillRect(0,0,width,height);
 const tileScreen=TILE_SIZE*camera.zoom,minX=Math.max(0,Math.floor(camera.x/TILE_SIZE)),minY=Math.max(0,Math.floor(camera.y/TILE_SIZE)),maxX=Math.min(WORLD_SIZE-1,Math.ceil((camera.x+width/camera.zoom)/TILE_SIZE)),maxY=Math.min(WORLD_SIZE-1,Math.ceil((camera.y+height/camera.zoom)/TILE_SIZE));
 for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){const cell=cellAt(world,x,y),sx=(x*TILE_SIZE-camera.x)*camera.zoom,sy=(y*TILE_SIZE-camera.y)*camera.zoom;drawGround(ctx,cell,world.seed,sx,sy,tileScreen);}
 for(const node of world.nodes)if(node.x>=minX-1&&node.x<=maxX+1&&node.y>=minY-1&&node.y<=maxY+1)drawNode(ctx,node,(node.x*TILE_SIZE-camera.x)*camera.zoom,(node.y*TILE_SIZE-camera.y)*camera.zoom,tileScreen);
 for(const b of world.buildings)drawBuilding(ctx,b,BUILDINGS.find(d=>d.id===b.type),camera,tileScreen);
 if(preview){const d=BUILDINGS.find(item=>item.id===preview.type);if(d){const check=validateFootprint(world,d,preview.x,preview.y,preview.rotation),w=(preview.rotation%2?d.height:d.width)*tileScreen,h=(preview.rotation%2?d.width:d.height)*tileScreen,sx=(preview.x*TILE_SIZE-camera.x)*camera.zoom,sy=(preview.y*TILE_SIZE-camera.y)*camera.zoom;ctx.fillStyle=check.valid?"#d9e6a044":"#d85c4b55";ctx.fillRect(sx,sy,w,h);ctx.strokeStyle=check.valid?"#e6efaa":"#ff9b86";ctx.lineWidth=2;ctx.setLineDash([5,3]);ctx.strokeRect(sx+1,sy+1,w-2,h-2);ctx.setLineDash([]);}}
}