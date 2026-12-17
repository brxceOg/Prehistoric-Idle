import {TILE_SIZE} from "./world.js";
export class Camera{
 constructor(){this.x=0;this.y=0;this.zoom=1;this.width=1;this.height=1;}
 resize(width,height){this.width=width;this.height=height;}
 centerOnWorld(worldX,worldY){this.x=worldX-this.width/(2*this.zoom);this.y=worldY-this.height/(2*this.zoom);}
 screenToWorld(screenX,screenY){return{x:this.x+screenX/this.zoom,y:this.y+screenY/this.zoom};}
 screenToGrid(screenX,screenY){const p=this.screenToWorld(screenX,screenY);return{x:Math.floor(p.x/TILE_SIZE),y:Math.floor(p.y/TILE_SIZE)};}
 panScreen(dx,dy){this.x-=dx/this.zoom;this.y-=dy/this.zoom;}
 zoomAt(nextZoom,screenX,screenY){const before=this.screenToWorld(screenX,screenY);this.zoom=Math.max(.55,Math.min(2.2,nextZoom));this.x=before.x-screenX/this.zoom;this.y=before.y-screenY/this.zoom;}
}