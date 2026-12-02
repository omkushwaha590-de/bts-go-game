const spriteCache = new Map<string, string>();

const SPRITE_W = 36;
const SPRITE_H = 48;
const BG_DISTANCE_THRESHOLD = 42;
const OUTLINE_COLOR: [number, number, number, number] = [22, 8, 38, 255]; // #160826

function loadImageForCanvas(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function quantizeAndBoostSaturation(
  r: number,
  g: number,
  b: number
): [number, number, number] {
  // Boost saturation by 15% around luminance
  const gray = 0.299 * r + 0.587 * g + 0.114 * b;
  const boost = 1.15;
  const sr = Math.max(0, Math.min(255, gray + (r - gray) * boost));
  const sg = Math.max(0, Math.min(255, gray + (g - gray) * boost));
  const sb = Math.max(0, Math.min(255, gray + (b - gray) * boost));

  // Round RGB channels to steps of 32
  const qr = Math.min(255, Math.round(sr / 32) * 32);
  const qg = Math.min(255, Math.round(sg / 32) * 32);
  const qb = Math.min(255, Math.round(sb / 32) * 32);
  return [qr, qg, qb];
}

function colorDistance(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Converts a portrait photo URL or Data URL into a transparent-edge 16-bit
 * RPG character sprite (36x48 quantized + background trimmed + #160826 outline).
 */
export async function generatePixelSprite(imageUrl: string): Promise<string> {
  if (!imageUrl) return '';

  const cached = spriteCache.get(imageUrl);
  if (cached) return cached;

  const img = await loadImageForCanvas(imageUrl);
  if (!img || img.width === 0 || img.height === 0) {
    return imageUrl;
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = SPRITE_W;
    canvas.height = SPRITE_H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return imageUrl;

    ctx.imageSmoothingEnabled = false;

    // Focus on upper-center portrait / head-and-shoulders framing (aspect 3:4)
    const targetAspect = SPRITE_W / SPRITE_H; // 0.75
    const imgAspect = img.width / img.height;

    let sx = 0;
    let sy = 0;
    let sw = img.width;
    let sh = img.height;

    if (imgAspect > targetAspect) {
      sw = Math.round(img.height * targetAspect);
      sx = Math.round((img.width - sw) / 2);
    } else {
      sh = Math.round(img.width / targetAspect);
      sy = 0; // Upper-center bias so head/shoulders stay framed
    }

    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, SPRITE_W, SPRITE_H);

    // Will throw SecurityError if tainted by CORS
    const imageData = ctx.getImageData(0, 0, SPRITE_W, SPRITE_H);
    const data = imageData.data;

    // Sample top-left and top-right corner pixels as background reference
    const tlIdx = 0;
    const trIdx = (SPRITE_W - 1) * 4;
    const bgSamples: Array<[number, number, number]> = [
      [data[tlIdx], data[tlIdx + 1], data[tlIdx + 2]],
      [data[trIdx], data[trIdx + 1], data[trIdx + 2]],
    ];

    const matchesBg = (idx: number): boolean => {
      if (data[idx + 3] < 32) return true;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      return bgSamples.some(
        ([br, bg, bb]) =>
          colorDistance(r, g, b, br, bg, bb) <= BG_DISTANCE_THRESHOLD
      );
    };

    // Edge flood-fill from top/left/right borders so inner face/hair/clothes stay intact
    const visited = new Uint8Array(SPRITE_W * SPRITE_H);
    const transparentMask = new Uint8Array(SPRITE_W * SPRITE_H);
    const queue: number[] = [];

    for (let x = 0; x < SPRITE_W; x++) {
      queue.push(x); // top edge
    }
    for (let y = 0; y < SPRITE_H; y++) {
      queue.push(y * SPRITE_W); // left edge
      queue.push(y * SPRITE_W + (SPRITE_W - 1)); // right edge
    }

    while (queue.length > 0) {
      const pos = queue.pop()!;
      if (visited[pos]) continue;
      visited[pos] = 1;

      const idx = pos * 4;
      if (!matchesBg(idx)) continue;

      transparentMask[pos] = 1;
      const x = pos % SPRITE_W;
      const y = Math.floor(pos / SPRITE_W);

      if (x > 0) queue.push(pos - 1);
      if (x < SPRITE_W - 1) queue.push(pos + 1);
      if (y > 0) queue.push(pos - SPRITE_W);
      if (y < SPRITE_H - 1) queue.push(pos + SPRITE_W);
    }

    // Apply transparency & color quantization to opaque pixels
    for (let pos = 0; pos < SPRITE_W * SPRITE_H; pos++) {
      const idx = pos * 4;
      if (transparentMask[pos]) {
        data[idx + 3] = 0;
      } else {
        const [qr, qg, qb] = quantizeAndBoostSaturation(
          data[idx],
          data[idx + 1],
          data[idx + 2]
        );
        data[idx] = qr;
        data[idx + 1] = qg;
        data[idx + 2] = qb;
        data[idx + 3] = 255;
      }
    }

    // Add 1-pixel dark-purple RPG outline (#160826) around opaque silhouette
    const outlinePositions: number[] = [];
    for (let y = 0; y < SPRITE_H; y++) {
      for (let x = 0; x < SPRITE_W; x++) {
        const pos = y * SPRITE_W + x;
        if (data[pos * 4 + 3] !== 0) continue;

        const hasOpaqueNeighbor =
          (x > 0 && data[(pos - 1) * 4 + 3] > 0) ||
          (x < SPRITE_W - 1 && data[(pos + 1) * 4 + 3] > 0) ||
          (y > 0 && data[(pos - SPRITE_W) * 4 + 3] > 0) ||
          (y < SPRITE_H - 1 && data[(pos + SPRITE_W) * 4 + 3] > 0);

        if (hasOpaqueNeighbor) {
          outlinePositions.push(pos);
        }
      }
    }

    for (const pos of outlinePositions) {
      const idx = pos * 4;
      data[idx] = OUTLINE_COLOR[0];
      data[idx + 1] = OUTLINE_COLOR[1];
      data[idx + 2] = OUTLINE_COLOR[2];
      data[idx + 3] = OUTLINE_COLOR[3];
    }

    ctx.putImageData(imageData, 0, 0);
    const resultUrl = canvas.toDataURL('image/png');
    spriteCache.set(imageUrl, resultUrl);
    return resultUrl;
  } catch {
    // Graceful fallback if CORS taints the canvas
    return imageUrl;
  }
}
