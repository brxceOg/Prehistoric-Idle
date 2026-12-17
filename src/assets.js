const SHEET_URLS = {
  people: new URL("../IMG_1654.jpeg", import.meta.url),
  walls: new URL("../IMG_1658.jpeg", import.meta.url),
  floors: new URL("../IMG_1659.jpeg", import.meta.url),
  grass: new URL("../IMG_1662.jpeg", import.meta.url)
};

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load sprite sheet: " + url));
    image.src = url;
  });
}

// All sixteen IMG_1659 floor cells use the same edge-connected magenta
// cleanup. JPEG compression softens the key color, so identify the magenta
// gutter by chroma, flood it from the crop perimeter, then extend the mask
// one pixel to remove its colored fringe without keying isolated artwork.
function cropGroundTile(image, sx, sy, size = 202) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(image, sx, sy, size, size, 0, 0, size, size);
  const frame = context.getImageData(0, 0, size, size);
  const data = frame.data;
  const count = size * size;
  const mask = new Uint8Array(count);
  const queue = new Int32Array(count);
  let head = 0, tail = 0;
  const isMagenta = (p) => {
    const i = p * 4, r = data[i], g = data[i + 1], b = data[i + 2];
    return r > 115 && b > 95 && g < 165 && r - g > 38 && b - g > 32;
  };
  const seed = (x, y) => {
    const p = y * size + x;
    if (!mask[p] && isMagenta(p)) { mask[p] = 1; queue[tail++] = p; }
  };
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
  // Remove the outer two source pixels from every edge as well. The
  // atlas JPEG has a thin magenta/purple compression seam that can fall
  // below any reliable color threshold; a 2px bleed from real interior
  // pixels is sub-screen-pixel at the game's normal tile size.
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (x < 2 || y < 2 || x >= size - 2 || y >= size - 2) {
      mask[y * size + x] = 1;
    }
  }
  // Also catch the one-pixel JPEG color bleed just inside the keyed gutter.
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
  // Multi-source breadth-first fill copies the nearest genuine tile pixel
  // into every keyed gutter/fringe pixel, keeping floors fully opaque.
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
      data[to] = data[from]; data[to + 1] = data[from + 1];
      data[to + 2] = data[from + 2]; data[to + 3] = 255;
      queue[tail++] = n;
    }
  }
  context.putImageData(frame, 0, 0);
  return canvas;
}
function keyedCrop(image, sx, sy, sw, sh, trim = false) {
  const canvas = document.createElement("canvas");
  canvas.width = sw;
  canvas.height = sh;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);
  const pixels = context.getImageData(0, 0, sw, sh);
  const data = pixels.data;
  let minX = sw, minY = sh, maxX = -1, maxY = -1;
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const i = (y * sw + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      // The source sheets use vivid magenta. A tolerance removes JPEG ringing too.
      if (r > 175 && b > 145 && g < 112 && Math.abs(r - b) < 115) {
        data[i + 3] = 0;
      } else {
        minX = Math.min(minX, x); minY = Math.min(minY, y);
        maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
      }
    }
  }
  context.putImageData(pixels, 0, 0);
  if (!trim || maxX < minX) return canvas;
  const pad = 3;
  const left = Math.max(0, minX - pad), top = Math.max(0, minY - pad);
  const right = Math.min(sw, maxX + pad + 1), bottom = Math.min(sh, maxY + pad + 1);
  const result = document.createElement("canvas");
  result.width = right - left; result.height = bottom - top;
  result.getContext("2d").drawImage(canvas, left, top, result.width, result.height, 0, 0, result.width, result.height);
  return result;
}

export async function loadGameAssets() {
  const [people, walls, floors, grass] = await Promise.all([
    loadImage(SHEET_URLS.people), loadImage(SHEET_URLS.walls),
    loadImage(SHEET_URLS.floors), loadImage(SHEET_URLS.grass)
  ]);

  // IMG_1659: four material rows, four variations each (dirt, woven, plank, stone).
  // Exact top-left bounds of the 202px artwork cells in IMG_1659.
  const floorStarts = [50, 291, 532, 772];
  const ground = Array.from({ length: 4 }, (_, row) =>
    Array.from({ length: 4 }, (_, col) =>
      cropGroundTile(floors, floorStarts[col], floorStarts[row], 202)
    )
  );

  // IMG_1662: sixteen separate grass/earth transition tiles in a 4 x 4 atlas.
  // Each tile has a 206px art region with a magenta gutter around it.
  const grassStarts = [40, 286, 532, 778];
  const grassTiles = grassStarts.flatMap(y =>
    grassStarts.map(x => keyedCrop(grass, x, y, 206, 206))
  );

  // IMG_1658: modular timber-wall kit, arranged as a 4 x 4 atlas.
  const wallCells = Array.from({ length: 4 }, (_, row) =>
    Array.from({ length: 4 }, (_, col) =>
      keyedCrop(walls, col * 256, row * 256, 256, 256)
    )
  );

  // IMG_1654: male idle, female idle, male stone-working, female gathering/carrying.
  const peopleFrames = {
    maleIdle: Array.from({ length: 4 }, (_, col) => keyedCrop(people, col * 288, 0, 288, 216, true)),
    femaleIdle: Array.from({ length: 4 }, (_, col) => keyedCrop(people, col * 288, 216, 288, 216, true)),
    maleWork: Array.from({ length: 4 }, (_, col) => keyedCrop(people, col * 288, 432, 288, 216, true)),
    femaleWork: Array.from({ length: 4 }, (_, col) => keyedCrop(people, col * 288, 648, 288, 216, true))
  };

  return { ground, grassTiles, wallCells, people: peopleFrames };
}
