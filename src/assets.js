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

// Floor-sheet cells are already isolated by their crop bounds. Keep every
// source pixel opaque instead of applying the magenta sprite-background key.
function cropImage(image, sx, sy, sw, sh) {
  const canvas = document.createElement("canvas");
  canvas.width = sw;
  canvas.height = sh;
  canvas.getContext("2d").drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);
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
  // IMG_1659 uses 241px-spaced tile origins on BOTH axes. The old
  // 256px horizontal step drifted each later column into its magenta gutter.
  const floorStarts = [50, 291, 532, 772];
  const ground = Array.from({ length: 4 }, (_, row) =>
    Array.from({ length: 4 }, (_, col) =>
      cropImage(floors, floorStarts[col], floorStarts[row], 202, 202)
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
