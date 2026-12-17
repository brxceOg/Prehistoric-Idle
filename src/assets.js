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

// Floor tiles have a narrow magenta atlas gutter. Include a small overscan
// around each tile, then replace only gutter-colored pixels with the nearest
// real ground pixel so JPEG fringe cannot create magenta seams or expose gaps.
function cropGroundTile(image, sx, sy, size = 206) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(image, sx, sy, size, size, 0, 0, size, size);
  const frame = context.getImageData(0, 0, size, size);
  const data = frame.data;
  const isGutter = (x, y) => {
    const i = (y * size + x) * 4;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    return r > 175 && b > 145 && g < 112 && Math.abs(r - b) < 115;
  };
  const replacements = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!isGutter(x, y)) continue;
      let found = false;
      for (let radius = 1; radius <= 4 && !found; radius++) {
        for (let oy = -radius; oy <= radius && !found; oy++) {
          for (let ox = -radius; ox <= radius; ox++) {
            if (Math.max(Math.abs(ox), Math.abs(oy)) !== radius) continue;
            const nx = x + ox, ny = y + oy;
            if (nx < 0 || ny < 0 || nx >= size || ny >= size || isGutter(nx, ny)) continue;
            const from = (ny * size + nx) * 4;
            replacements.push([(y * size + x) * 4, data[from], data[from + 1], data[from + 2]]);
            found = true;
            break;
          }
        }
      }
    }
  }
  for (const [i, r, g, b] of replacements) {
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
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
  // IMG_1659 tiles are spaced 241px apart. A 206px overscan captures the
  // full tile edges; cropGroundTile repairs only magenta gutter/fringe pixels.
  const floorStarts = [48, 289, 530, 770];
  const ground = Array.from({ length: 4 }, (_, row) =>
    Array.from({ length: 4 }, (_, col) =>
      cropGroundTile(floors, floorStarts[col], floorStarts[row], 206)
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
