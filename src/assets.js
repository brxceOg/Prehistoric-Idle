const SHEET_URLS = {
  maleBase: new URL("../IMG_1766.jpeg", import.meta.url),
  femaleBase: new URL("../IMG_1767.jpeg", import.meta.url),
  primitiveWalls: new URL("../Wooden Wall Tileset Sprite Sheet.png", import.meta.url),
  floors: new URL("../IMG_1659.jpeg", import.meta.url),
  grass: new URL("../IMG_1662.jpeg", import.meta.url),
  trees: new URL("../IMG_1671.jpeg", import.meta.url),
  rocks: new URL("../IMG_1672.jpeg", import.meta.url),
  berries: new URL("../IMG_1673.jpeg", import.meta.url),
  items: new URL("../IMG_1670.jpeg", import.meta.url),
  hideDoors: new URL("../IMG_1674.jpeg", import.meta.url),
  swingDoor: new URL("../IMG_1690.jpeg", import.meta.url),
  sleepingMats: new URL("../IMG_1753.jpeg", import.meta.url),
};

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load sprite sheet: " + url));
    image.src = url;
  });
}

function cropGroundTile(image, sx, sy, size = 202) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(image, sx, sy, size, size, 0, 0, size, size);
  const frame = context.getImageData(0, 0, size, size);
  const data = frame.data, count = size * size;
  const mask = new Uint8Array(count), queue = new Int32Array(count);
  let head = 0, tail = 0;
  const isMagenta = (p) => {
    const i = p * 4, r = data[i], g = data[i + 1], b = data[i + 2];
    return r > 115 && b > 95 && g < 165 && r - g > 38 && b - g > 32;
  };
  const seed = (x, y) => { const p = y * size + x; if (!mask[p] && isMagenta(p)) { mask[p] = 1; queue[tail++] = p; } };
  for (let x = 0; x < size; x++) { seed(x, 0); seed(x, size - 1); }
  for (let y = 1; y < size - 1; y++) { seed(0, y); seed(size - 1, y); }
  while (head < tail) {
    const p = queue[head++], x = p % size, y = (p / size) | 0;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      if (!ox && !oy) continue;
      const nx = x + ox, ny = y + oy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const n = ny * size + nx;
      if (!mask[n] && isMagenta(n)) { mask[n] = 1; queue[tail++] = n; }
    }
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (x < 2 || y < 2 || x >= size - 2 || y >= size - 2) mask[y * size + x] = 1;
  }
  const fringe = mask.slice();
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const p = y * size + x;
    if (fringe[p]) continue;
    let near = false;
    for (let oy = -1; oy <= 1 && !near; oy++) for (let ox = -1; ox <= 1; ox++) {
      const nx = x + ox, ny = y + oy;
      if (nx >= 0 && ny >= 0 && nx < size && ny < size && fringe[ny * size + nx]) { near = true; break; }
    }
    if (near && isMagenta(p)) mask[p] = 1;
  }
  head = 0; tail = 0;
  for (let p = 0; p < count; p++) if (!mask[p]) queue[tail++] = p;
  const owner = new Int32Array(count);
  for (let p = 0; p < count; p++) owner[p] = mask[p] ? -1 : p;
  while (head < tail) {
    const p = queue[head++], x = p % size, y = (p / size) | 0;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      if (!ox && !oy) continue;
      const nx = x + ox, ny = y + oy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const n = ny * size + nx;
      if (owner[n] !== -1) continue;
      owner[n] = owner[p];
      const from = owner[p] * 4, to = n * 4;
      data[to] = data[from]; data[to + 1] = data[from + 1]; data[to + 2] = data[from + 2]; data[to + 3] = 255;
      queue[tail++] = n;
    }
  }
  context.putImageData(frame, 0, 0);
  return canvas;
}

function keyedCrop(image, sx, sy, sw, sh, trim = false, clearEnclosedMatte = false) {
  const canvas = document.createElement("canvas");
  canvas.width = sw;
  canvas.height = sh;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);
  const pixels = context.getImageData(0, 0, sw, sh), data = pixels.data;
  const count = sw * sh;
  const background = new Uint8Array(count);
  const queue = new Int32Array(count);
  let head = 0, tail = 0;

  // JPEG compression blends the magenta sheet into the character outline.
  // Use a tolerant chroma test, but only remove connected background pixels
  // so warm skin, hair, tools, and clothing are not keyed by color alone.
  const isMagenta = (p) => {
    const i = p * 4, r = data[i], g = data[i + 1], b = data[i + 2];
    return r > 92 && b > 78 && g < 188 && r - g > 18 && b - g > 18 &&
      Math.abs(r - b) < 155;
  };
  const seed = (x, y) => {
    const p = y * sw + x;
    if (!background[p] && isMagenta(p)) {
      background[p] = 1;
      queue[tail++] = p;
    }
  };
  for (let x = 0; x < sw; x++) { seed(x, 0); seed(x, sh - 1); }
  for (let y = 1; y < sh - 1; y++) { seed(0, y); seed(sw - 1, y); }

  // Flood through the magenta matte, including its JPEG-softened edge.
  while (head < tail) {
    const p = queue[head++], x = p % sw, y = (p / sw) | 0;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      if (!ox && !oy) continue;
      const nx = x + ox, ny = y + oy;
      if (nx < 0 || ny < 0 || nx >= sw || ny >= sh) continue;
      const n = ny * sw + nx;
      if (!background[n] && isMagenta(n)) {
        background[n] = 1;
        queue[tail++] = n;
      }
    }
  }

  // Resource atlases also contain enclosed magenta pockets (for example,
  // between tree branches). Those pixels cannot reach the crop boundary, so
  // remove only the unmistakable magenta matte throughout these resource
  // frames. Keep the character pipeline boundary-connected to protect artwork.
  if (clearEnclosedMatte) {
    for (let p = 0; p < count; p++) {
      const i = p * 4, r = data[i], g = data[i + 1], b = data[i + 2];
      const isEnclosedMatte = r > 155 && b > 145 && g < 130 &&
        r - g > 60 && b - g > 60 && Math.abs(r - b) < 90;
      if (isEnclosedMatte) background[p] = 1;
    }
  }

  // Clear the keyed matte and remove the pink color spill from the first
  // surviving edge pixels. Dark outline pixels remain untouched.
  const edge = background.slice();
  for (let p = 0; p < count; p++) {
    const i = p * 4;
    if (background[p]) {
      data[i + 3] = 0;
      continue;
    }
    const x = p % sw, y = (p / sw) | 0;
    let touchesBackground = false;
    for (let oy = -1; oy <= 1 && !touchesBackground; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const nx = x + ox, ny = y + oy;
        if (nx >= 0 && ny >= 0 && nx < sw && ny < sh && edge[ny * sw + nx]) {
          touchesBackground = true;
          break;
        }
      }
    }
    if (touchesBackground) {
      const g = data[i + 1];
      if (data[i] - g > 22 && data[i + 2] - g > 22) {
        data[i] = Math.min(data[i], g + 36);
        data[i + 2] = Math.min(data[i + 2], g + 36);
      }
    }
  }

  context.putImageData(pixels, 0, 0);
  if (!trim) return canvas;

  let minX = sw, minY = sh, maxX = -1, maxY = -1;
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    if (data[(y * sw + x) * 4 + 3] === 0) continue;
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
  if (maxX < minX) return canvas;
  const pad = 3, left = Math.max(0, minX - pad), top = Math.max(0, minY - pad);
  const right = Math.min(sw, maxX + pad + 1), bottom = Math.min(sh, maxY + pad + 1);
  const result = document.createElement("canvas");
  result.width = right - left; result.height = bottom - top;
  result.getContext("2d").drawImage(canvas, left, top, result.width, result.height, 0, 0, result.width, result.height);
  return result;
}
function buildPrimitiveWallAtlas(sheet) {
  // Build every wall cell from two cap-free, edge-to-edge wall strips and
  // one shared central joint. The source's complete straight/junction
  // sprites have terminal posts on their connection ends; tiling those
  // complete pieces creates a double-post seam at every neighboring cell.
  const horizontal = document.createElement("canvas");
  horizontal.width = 256; horizontal.height = 112;
  const hctx = horizontal.getContext("2d");
  hctx.imageSmoothingEnabled = true;
  hctx.imageSmoothingQuality = "high";
  // Remove the two terminal posts from the horizontal source piece.
  hctx.drawImage(sheet, 53, 97, 162, 196, 0, 0, 256, 112);

  const vertical = document.createElement("canvas");
  vertical.width = 112; vertical.height = 256;
  const vctx = vertical.getContext("2d");
  vctx.imageSmoothingEnabled = true;
  vctx.imageSmoothingQuality = "high";
  // Remove the top and bottom terminal caps from the vertical source piece.
  vctx.drawImage(sheet, 337, 72, 119, 170, 0, 0, 112, 256);

  const joint = document.createElement("canvas");
  joint.width = 112; joint.height = 112;
  const jctx = joint.getContext("2d");
  jctx.imageSmoothingEnabled = true;
  jctx.imageSmoothingQuality = "high";
  // Reuse the central timber intersection from the authored cross junction.
  jctx.drawImage(sheet, 1312, 461, 96, 96, 0, 0, 112, 112);

  const makeCell = (n, e, south, w) => {
    const cell = document.createElement("canvas");
    cell.width = 256; cell.height = 256;
    const ctx = cell.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    const center = 128, thickness = 112, offset = (256 - thickness) / 2;
    // Each connected arm reaches exactly to the tile edge. Adjacent cells
    // therefore meet with a continuous beam rather than two capped ends.
    const count = Number(n) + Number(e) + Number(south) + Number(w);
    // Draw only the arms that actually connect to a neighbor. A one-neighbor
    // endpoint still needs a complete half-to-half wall span across its cell;
    // the free end is capped at the outer tile edge, not left as a short stub.
    if (w) ctx.drawImage(horizontal, 0, 0, 128, 112, 0, offset, 128, thickness);
    if (e) ctx.drawImage(horizontal, 128, 0, 128, 112, 128, offset, 128, thickness);
    if (n) ctx.drawImage(vertical, 0, 0, 112, 128, offset, 0, thickness, 128);
    if (south) ctx.drawImage(vertical, 0, 128, 112, 128, offset, 128, thickness, 128);

    const horizontalRun = e || w;
    const verticalRun = n || south;
    if (count === 1 && horizontalRun) {
      if (!w) ctx.drawImage(horizontal, 0, 0, 128, 112, 0, offset, 128, thickness);
      if (!e) ctx.drawImage(horizontal, 128, 0, 128, 112, 128, offset, 128, thickness);
    }
    if (count === 1 && verticalRun) {
      if (!n) ctx.drawImage(vertical, 0, 0, 112, 128, offset, 0, thickness, 128);
      if (!south) ctx.drawImage(vertical, 0, 128, 112, 128, offset, 128, thickness, 128);
    }

    // Shared post at the center for corners, T-junctions, and crossings.
    if (count === 0 || (horizontalRun && verticalRun)) {
      ctx.drawImage(joint, offset, offset, thickness, thickness);
    }
    // A T's missing branch terminates at the tile boundary. Add only the
    // exposed half of a post there so it meets the neighboring cell cleanly.
    if (count === 3) {
      if (!n) ctx.drawImage(joint, offset, -thickness / 2, thickness, thickness);
      if (!e) ctx.drawImage(joint, 256 - thickness / 2, offset, thickness, thickness);
      if (!south) ctx.drawImage(joint, offset, 256 - thickness / 2, thickness, thickness);
      if (!w) ctx.drawImage(joint, -thickness / 2, offset, thickness, thickness);
    }
    return cell;
  };

  // Row bits = N/S; column bits = E/W, matching wallConnectionSprite().
  return Array.from({ length: 4 }, (_, row) => Array.from({ length: 4 }, (_, col) => {
    const n = row === 2 || row === 3, south = row === 1 || row === 2;
    const e = col === 1 || col === 2, w = col === 2 || col === 3;
    return makeCell(n, e, south, w);
  }));
}
function directionalFrames(image, clearEnclosedMatte = false, trim = false) {
  // Character atlases use a 4 × 4 layout with non-square cells. Derive
  // both dimensions from the decoded image so each sheet keeps its own
  // measured frame bounds and future size changes cannot drift.
  const columns = 4;
  const rows = 4;
  const cellWidth = image.naturalWidth / columns;
  const cellHeight = image.naturalHeight / rows;

  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: columns }, (_, col) => {
      const left = Math.round(col * cellWidth);
      const top = Math.round(row * cellHeight);
      const right = Math.round((col + 1) * cellWidth);
      const bottom = Math.round((row + 1) * cellHeight);
      return keyedCrop(image, left, top, right - left, bottom - top, trim, clearEnclosedMatte);
    })
  );
}

function sharedVisibleFrameBounds(frames, padding = 4) {
  // Find one union silhouette box across the whole animation row. Every
  // pose is cropped to this exact rectangle, so the character fills the
  // mat naturally without per-frame scale or anchor changes.
  let minX=frames[0].width,minY=frames[0].height,maxX=-1,maxY=-1;
  for(const frame of frames){
    const pixels=frame.getContext("2d",{willReadFrequently:true}).getImageData(0,0,frame.width,frame.height).data;
    for(let y=0;y<frame.height;y++)for(let x=0;x<frame.width;x++){
      if(pixels[(y*frame.width+x)*4+3]===0)continue;
      minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
    }
  }
  if(maxX<minX)return frames;
  const left=Math.max(0,minX-padding),top=Math.max(0,minY-padding);
  const right=Math.min(frames[0].width,maxX+padding+1),bottom=Math.min(frames[0].height,maxY+padding+1);
  return frames.map(frame=>{
    const crop=document.createElement("canvas");
    crop.width=right-left;crop.height=bottom-top;
    crop.getContext("2d").drawImage(frame,left,top,crop.width,crop.height,0,0,crop.width,crop.height);
    return crop;
  });
}

export async function loadGameAssets() {
  const [primitiveWalls, floors, grass, trees, rocks, berries, items, hideDoors, swingDoor, sleepingMats, maleBase, femaleBase] = await Promise.all([
    loadImage(SHEET_URLS.primitiveWalls), loadImage(SHEET_URLS.floors), loadImage(SHEET_URLS.grass),
    loadImage(SHEET_URLS.trees), loadImage(SHEET_URLS.rocks), loadImage(SHEET_URLS.berries), loadImage(SHEET_URLS.items),
    loadImage(SHEET_URLS.hideDoors), loadImage(SHEET_URLS.swingDoor), loadImage(SHEET_URLS.sleepingMats),
    loadImage(SHEET_URLS.maleBase), loadImage(SHEET_URLS.femaleBase)
  ]);

  const floorStarts = [50, 291, 532, 772];
  const ground = Array.from({ length: 4 }, (_, row) =>
    Array.from({ length: 4 }, (_, col) => cropGroundTile(floors, floorStarts[col], floorStarts[row], 202))
  );
  const grassStarts = [40, 286, 532, 778];
  const grassTiles = grassStarts.flatMap(y => grassStarts.map(x => keyedCrop(grass, x, y, 206, 206)));
  const wallCells = buildPrimitiveWallAtlas(primitiveWalls);
  // The natural-resource sheets are 4 × 4 atlases: rows are visual
  // varieties and columns are intact → worked → depleted/fallen → cleared.
  const resourceAtlases = Object.fromEntries([["trees", trees], ["rocks", rocks], ["berries", berries]].map(([kind, sheet]) => [
    kind, Array.from({ length: 4 }, (_, row) => Array.from({ length: 4 }, (_, col) =>
      keyedCrop(sheet, col * 256, row * 256, 256, 256, true, true)
    ))
  ]));

  // IMG_1670 is the 4 × 4 loose-item atlas. Keep each source cell
  // independent, remove its magenta matte, and trim only transparent bounds.
  // Storage uses the bundled log pile, stone block, and berry cluster artwork.
  const storageItems = {
    wood: keyedCrop(items, 3 * 256, 0, 256, 256, true, true),
    stone: keyedCrop(items, 3 * 256, 1 * 256, 256, 256, true, true),
    food: keyedCrop(items, 2 * 256, 2 * 256, 256, 256, true, true)
  };

  // Both door sheets are 1024 × 1024 JPEGs arranged as 4 × 4 cells
  // (256 × 256 each). Remove the magenta matte, including enclosed pockets,
  // but preserve the full cell bounds: the outer posts and beam ends are
  // positioned to meet the neighboring wall tiles in the world grid.
  // IMG_1690.jpeg is a 1024 × 1024 magenta-matte sheet with 16
  // square 256 × 256 cells. Rows select hinge/orientation (horizontal
  // left, horizontal right, vertical top, vertical bottom); columns are
  // the swing animation from closed through fully open.
  const swingGate = Array.from({ length: 4 }, (_, row) =>
    Array.from({ length: 4 }, (_, col) => keyedCrop(swingDoor, col * 256, row * 256, 256, 256, false, true))
  );
  // Keep the previous sheets loaded only for already-saved legacy doors.
  const doorAtlases = {
    swingGate,
    hideCurtain: Array.from({ length: 4 }, (_, row) =>
      Array.from({ length: 4 }, (_, col) => keyedCrop(hideDoors, col * 256, row * 256, 256, 256, false, true))
    )
  };

  // Final base-body atlases (IMG_1766/1767) are static 4-direction sheets.
  // The four columns repeat each directional pose; use the first complete
  // cell in each row and key its magenta matte without trimming the pivot.
  const baseDirections = sheet => {
    const cellWidth=sheet.naturalWidth/4,cellHeight=sheet.naturalHeight/4;
    return Array.from({length:4},(_,row)=>{
      const left=0,top=Math.round(row*cellHeight);
      const right=Math.round(cellWidth),bottom=Math.round((row+1)*cellHeight);
      return keyedCrop(sheet,left,top,right-left,bottom-top,false,true);
    });
  };
  // IMG_1753 is a four-column, single-row atlas. Each mat cell spans
  // the complete decoded sheet height; dividing height by four truncates
  // the bedding and was the cause of the invisible/near-zero-height mats.
  const matCellWidth = sleepingMats.naturalWidth / 4;
  const furnitureMats = Array.from({ length: 4 }, (_, variant) =>
    keyedCrop(sleepingMats, Math.round(variant * matCellWidth), 0,
      Math.round((variant + 1) * matCellWidth) - Math.round(variant * matCellWidth),
      sleepingMats.naturalHeight, true, true)
  );

  // Sleeping uses only a keyed head cutout from the matching static body
  // direction. Keep the same source sheet/species mapping as the base body.
  // A centered upper-cell crop excludes the torso while retaining hair,
  // face, and (where present) beard details for each cardinal direction.
  const directionalHeads = sheet => {
    const cellWidth = sheet.naturalWidth / 4;
    const cellHeight = sheet.naturalHeight / 4;
    return Array.from({ length: 4 }, (_, row) => {
      const left = Math.round(cellWidth * .28);
      const right = Math.round(cellWidth * .72);
      const top = Math.round(row * cellHeight);
      const bottom = Math.round((row + .62) * cellHeight);
      return keyedCrop(sheet, left, top, right - left, bottom - top, true, true);
    });
  };
  const characters = {
    male: { base: baseDirections(maleBase), head: directionalHeads(maleBase) },
    female: { base: baseDirections(femaleBase), head: directionalHeads(femaleBase) }
  };
  return { ground, grassTiles, wallCells, resourceAtlases, storageItems, furnitureMats, doors: doorAtlases, characters };
}
