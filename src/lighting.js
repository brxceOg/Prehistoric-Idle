import{getDaylightLevel,getClockParts}from"./time.js";
import{TILE_SIZE}from"./world.js";

// Low-resolution screen-space normal and shadow pass. Normals are derived
// from the rendered scene's luminance so existing approved sprites/materials
// gain directional form without modifying source artwork or save data.
const surfaces=new WeakMap();
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=v=>{v=clamp(v);return v*v*(3-2*v);};
function blockerGrid(world,blocked=new Set()){
 blocked.clear();
 const put=(x,y)=>{if(Number.isFinite(x)&&Number.isFinite(y))blocked.add(y*world.width+x);};
 for(const node of world.nodes||[])if(node.type==="tree"||node.type==="rock")put(node.x,node.y);
 for(const building of world.buildings||[])if(building.state==="completed"&&building.type!=="campfire"){
  for(let y=0;y<(building.height||1);y++)for(let x=0;x<(building.width||1);x++)put(building.x+x,building.y+y);
 }
 for(const wall of world.construction?.walls||[])if(["completed","building"].includes(wall.state)&&wall.type!=="door")put(wall.x,wall.y);
 for(const wall of world.construction?.walls||[])if(wall.type==="door"&&wall.state==="completed")put(wall.x,wall.y);
 return blocked;
}
function rayHitDistance(blocked,world,x,y,dx,dy,distance){
 const steps=Math.ceil(distance/.32);
 // A sample inside an object's own occupied tile is its surface, not its
 // shadow. Ignore that starting cell so the cast begins just beyond its base.
 const originX=Math.floor(x),originY=Math.floor(y);
 for(let i=1;i<=steps;i++){
  const t=i/steps,tx=Math.floor(x+dx*distance*t),ty=Math.floor(y+dy*distance*t);
  if(tx<0||ty<0||tx>=world.width||ty>=world.height)continue;
  if(tx===originX&&ty===originY)continue;
  if(blocked.has(ty*world.width+tx))return distance*t;
 }
 return 0;
}
function blockedOnRay(blocked,world,x,y,dx,dy,distance){
 const steps=Math.ceil(distance/.55);
 const originX=Math.floor(x),originY=Math.floor(y);
 for(let i=1;i<steps;i++){
  const t=i/steps,tx=Math.floor(x+dx*distance*t),ty=Math.floor(y+dy*distance*t);
  if(tx<0||ty<0||tx>=world.width||ty>=world.height)continue;
  if(tx===originX&&ty===originY)continue;
  if(blocked.has(ty*world.width+tx))return true;
 }
 return false;
}
function objectShadowAt(blocked,world,x,y,dx,dy,distance){
 // Keep an object's own occupied footprint unshaded. Three parallel samples
 // across the ray create a broad penumbra in the 1/5-resolution buffer.
 if(blocked.has(Math.floor(y)*world.width+Math.floor(x)))return 0;
 const sideX=-dy,sideY=dx,offset=.24;
 let strength=0;
 // Avoid allocating a three-entry sample array for every lighting pixel.
 let hit=rayHitDistance(blocked,world,x-sideX*offset,y-sideY*offset,dx,dy,distance);
 if(hit)strength+=.25*smooth(hit/.24)*(1-smooth((hit-(distance-1.15))/1.15));
 hit=rayHitDistance(blocked,world,x,y,dx,dy,distance);
 if(hit)strength+=.5*smooth(hit/.24)*(1-smooth((hit-(distance-1.15))/1.15));
 hit=rayHitDistance(blocked,world,x+sideX*offset,y+sideY*offset,dx,dy,distance);
 if(hit)strength+=.25*smooth(hit/.24)*(1-smooth((hit-(distance-1.15))/1.15));
 return strength;
}
function pawnShadowAt(pawns,x,y,dx,dy,distance){
 let strength=0;
 for(const pawn of pawns){
  const offsetX=pawn.x-x,offsetY=pawn.y-y;
  const along=offsetX*dx+offsetY*dy;
  // The low-resolution lighting buffer needs broad world-space feather zones:
  // narrow fades collapse to one pixel and read as hard cutouts after scaling.
  if(along<.02||along>distance)continue;
  const across=Math.abs(offsetX*dy-offsetY*dx);
  const sideFade=Math.exp(-.5*(across/.25)*(across/.25));
  const rootFade=smooth((along-.015)/.16);
  const tipFade=1-smooth((along-(distance-1.15))/1.15);
  strength=Math.max(strength,sideFade*rootFade*tipFade);
 }
 return strength;
}
function visibleLights(world,camera,width,height,time=0){
 const lights=[];
 for(const building of world.buildings||[]){
  if(building.type!=="campfire"||building.state!=="completed")continue;
  const x=building.x+(building.width||1)/2,y=building.y+(building.height||1)/2,radius=5.25;
  if((x*TILE_SIZE-camera.x)*camera.zoom+radius*TILE_SIZE*camera.zoom<0||
     (y*TILE_SIZE-camera.y)*camera.zoom+radius*TILE_SIZE*camera.zoom<0||
     (x*TILE_SIZE-camera.x)*camera.zoom-radius*TILE_SIZE*camera.zoom>width||
     (y*TILE_SIZE-camera.y)*camera.zoom-radius*TILE_SIZE*camera.zoom>height)continue;
  const phase=building.x*2.7+building.y;
  const flicker=.88+Math.sin(time*.006+phase)*.055+Math.sin(time*.011+phase*.7)*.035;
  lights.push({x,y,radius,intensity:flicker,color:[236,157,83],phase});
  if(lights.length===4)break;
 }
 return lights;
}
function getSurface(canvas){
 let cache=surfaces.get(canvas);
 if(!cache){
  const sample=document.createElement("canvas");
  const output=document.createElement("canvas");
  cache={sample,output,ctx:sample.getContext("2d",{willReadFrequently:true}),out:output.getContext("2d"),last:0,key:"",bufferWidth:0,bufferHeight:0,outputImage:null,luminance:null,blocked:new Set(),pawnCasters:[]};
  surfaces.set(canvas,cache);
 }
 return cache;
}
export function renderDynamicLighting(ctx,canvas,camera,world,time=0,villagers=[],renderAlpha=1){
 const width=canvas.clientWidth,height=canvas.clientHeight;
 if(!width||!height)return;
 const cache=getSurface(canvas),now=performance.now(),perfStart=window.__cragholdPerfDiagnostics?performance.now():0;
 let refreshed=false;
 // Lighting is deliberately a 10 Hz subsystem. Camera and pawn motion must
 // not invalidate this expensive pixel pass on every display frame.
 const structureKey=[world.nodes?.length||0,world.buildings?.length||0,world.construction?.walls?.length||0].join(":");
 const resized=cache.width!==width||cache.height!==height||cache.pixelWidth!==canvas.width||cache.pixelHeight!==canvas.height;
 if(cache.last===0||now-cache.last>=95||resized||cache.structureKey!==structureKey){
  const scale=5,sw=Math.max(1,Math.ceil(width/scale)),sh=Math.max(1,Math.ceil(height/scale));
  // Resizing a canvas resets its drawing state and reallocates its backing
  // store. Only do this when the actual buffer dimensions change; the lighting
  // pass runs about ten times per second, so unconditional assignments create
  // needless backing-store churn during long sessions.
  if(cache.sample.width!==sw||cache.sample.height!==sh){cache.sample.width=sw;cache.sample.height=sh;}
  if(cache.output.width!==sw||cache.output.height!==sh){cache.output.width=sw;cache.output.height=sh;}
  if(cache.bufferWidth!==sw||cache.bufferHeight!==sh){
   cache.outputImage=cache.out.createImageData(sw,sh);
   cache.luminance=new Float32Array(sw*sh);
   cache.bufferWidth=sw;cache.bufferHeight=sh;
  }
  cache.ctx.imageSmoothingEnabled=true;
  cache.ctx.clearRect(0,0,sw,sh);
  cache.ctx.drawImage(canvas,0,0,canvas.width,canvas.height,0,0,sw,sh);
  const image=cache.ctx.getImageData(0,0,sw,sh),pixels=image.data;
  const blocked=blockerGrid(world,cache.blocked),lights=visibleLights(world,camera,width,height,time);
  const viewLeft=camera.x/TILE_SIZE-1.5,viewTop=camera.y/TILE_SIZE-1.5;
  const viewRight=(camera.x+width/camera.zoom)/TILE_SIZE+1.5,viewBottom=(camera.y+height/camera.zoom)/TILE_SIZE+1.5;
  const pawnCasters=cache.pawnCasters;
  let pawnCasterCount=0;
  for(const v of villagers||[]){
   if(v.action==="sleep"&&v.job?.sleepingMatId)continue;
   const x=Number.isFinite(v.renderPrevX)?v.renderPrevX+(v.x-v.renderPrevX)*renderAlpha:v.x;
   const y=Number.isFinite(v.renderPrevY)?v.renderPrevY+(v.y-v.renderPrevY)*renderAlpha:v.y;
   if(x>=viewLeft&&x<=viewRight&&y>=viewTop&&y<=viewBottom){
    const caster=pawnCasters[pawnCasterCount]||(pawnCasters[pawnCasterCount]={x:0,y:0});
    caster.x=x;caster.y=y+.435;pawnCasterCount++;
   }
  }
  pawnCasters.length=pawnCasterCount;
  const {daylight,twilight}=getDaylightLevel(world.gameTimeTicks);
  const {minuteOfDay}=getClockParts(world.gameTimeTicks),hour=minuteOfDay/60;
  const sunAngle=Math.PI/2+((hour-12)/6)*(Math.PI/6);
  const sunX=Math.cos(sunAngle),sunY=Math.sin(sunAngle);
  const shadowRayLength=Math.hypot(sunX,sunY*.72)||1;
  const shadowRayX=sunX/shadowRayLength,shadowRayY=sunY*.72/shadowRayLength;
  const ambient=.30+daylight*.58;
  // Keep directional cast shadows at full strength through 7:00 PM. Fade
  // independently of the broader 6:00 PM daylight transition, reaching zero
  // at 9:00 PM; dawn recovery remains 4:30–6:00 AM.
  const shadowStrength=smooth((hour-4.5)/1.5)*smooth((21-hour)/2);
  const output=cache.outputImage,data=output.data;
  const luminance=cache.luminance;
  for(let i=0,p=0;i<pixels.length;i+=4,p++)luminance[p]=(pixels[i]*.2126+pixels[i+1]*.7152+pixels[i+2]*.0722)/255;
  for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){
   const p=y*sw+x,i=p*4;
   const left=luminance[y*sw+Math.max(0,x-1)],right=luminance[y*sw+Math.min(sw-1,x+1)];
   const up=luminance[Math.max(0,y-1)*sw+x],down=luminance[Math.min(sh-1,y+1)*sw+x];
   const nx=clamp(-(right-left)*2.4,-.65,.65),ny=clamp(-(down-up)*2.4,-.65,.65);
   const nz=Math.sqrt(Math.max(.25,1-nx*nx-ny*ny));
   const sx=camera.x+(x+.5)/sw*width/camera.zoom,sy=camera.y+(y+.5)/sh*height/camera.zoom;
   const wx=sx/TILE_SIZE,wy=sy/TILE_SIZE;
   let light=ambient;
   const objectShadow=shadowStrength>.003?objectShadowAt(blocked,world,wx,wy,shadowRayX,shadowRayY,5.5):0;
   const pawnShadow=shadowStrength>.003?pawnShadowAt(pawnCasters,wx,wy,shadowRayX,shadowRayY,1.8):0;
   const shadowAmount=Math.max(objectShadow,pawnShadow);
   if(daylight>.015){
    const diffuse=Math.max(0,nx*(-sunX)+ny*(-sunY)+nz*.72);
    light+=daylight*(1-shadowAmount)*.30*(.52+diffuse*.48);
   }
   let warm=0;
   for(const source of lights){
    const dx=source.x-wx,dy=source.y-wy,distance=Math.hypot(dx,dy);
    if(distance>=source.radius)continue;
    const lx=dx/Math.max(.001,distance),ly=dy/Math.max(.001,distance);
    if(blockedOnRay(blocked,world,wx,wy,lx,ly,distance))continue;
    const falloff=1-smooth(distance/source.radius);
    const normal=Math.max(.35,nx*lx+ny*ly+nz*.78);
    warm=Math.max(warm,falloff*source.intensity*normal);
   }
   light=clamp(light+warm*.30,.16,1.12);
   const pawnShadowAlpha=pawnShadow*shadowStrength*(.34+daylight*.10);
   const objectShadowAlpha=objectShadow*shadowStrength*(.20+daylight*.10);
   const shadowAlpha=clamp((1-light)*.40+Math.max(objectShadowAlpha,pawnShadowAlpha),0,.50);
   const edgeShade=clamp((1-nz)*.12,0,.075);
   const alpha=clamp(shadowAlpha+edgeShade+warm*.10,0,.40);
   if(warm>.04){data[i]=238;data[i+1]=170;data[i+2]=104;}
   else if(twilight>.01){data[i]=92;data[i+1]=67;data[i+2]=48;}
   else{data[i]=22;data[i+1]=27;data[i+2]=22;}
   data[i+3]=Math.round(alpha*255);
  }
  cache.out.putImageData(output,0,0);
  cache.last=now;cache.cameraX=camera.x;cache.cameraY=camera.y;cache.cameraZoom=camera.zoom;
  cache.width=width;cache.height=height;cache.pixelWidth=canvas.width;cache.pixelHeight=canvas.height;cache.structureKey=structureKey;
  refreshed=true;
 }
 if(refreshed&&window.__cragholdPerfDiagnostics)window.__cragholdLightingMaxMs=Math.max(window.__cragholdLightingMaxMs||0,performance.now()-perfStart);
 const zoomRatio=cache.cameraZoom?camera.zoom/cache.cameraZoom:1;
 const offsetX=(cache.cameraX-camera.x)*camera.zoom,offsetY=(cache.cameraY-camera.y)*camera.zoom;
 const drawWidth=width*zoomRatio,drawHeight=height*zoomRatio;
 ctx.save();
 ctx.imageSmoothingEnabled=true;
 ctx.globalCompositeOperation="source-over";
 ctx.drawImage(cache.output,offsetX,offsetY,drawWidth,drawHeight);
 // Extend only the exposed edge pixels while the cached layer is reprojected.
 // This avoids transparent seams without rerunning the full lighting pass.
 if(offsetX>0)ctx.drawImage(cache.output,0,0,1,cache.output.height,0,offsetY,offsetX,drawHeight);
 else if(offsetX+drawWidth<width)ctx.drawImage(cache.output,cache.output.width-1,0,1,cache.output.height,offsetX+drawWidth,offsetY,width-offsetX-drawWidth,drawHeight);
 if(offsetY>0)ctx.drawImage(cache.output,0,0,cache.output.width,1,offsetX,0,drawWidth,offsetY);
 else if(offsetY+drawHeight<height)ctx.drawImage(cache.output,0,cache.output.height-1,cache.output.width,1,offsetX,offsetY+drawHeight,drawWidth,height-offsetY-drawHeight);
 ctx.restore();
}
