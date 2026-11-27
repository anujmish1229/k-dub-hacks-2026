// Procedural textures. The speckle imitates radar grain; the clouds stand in for a cloudy optical scene.
// Both are illustrative and labelled as such in the UI.

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * 1-bit dither tile, Pathfinder-style: square dots on a fixed grid, each lit with probability `density`.
 * Water reads as near-empty black, land as sparse dots, flooded vegetation as dense dots.
 */
export function dither(
  size: number,
  density: number,
  seed: number,
  cell = 4,
  dot = 2,
  rgb: [number, number, number] = [242, 240, 234],
  transparent = false,
): ImageData {
  const r = rng(seed);
  const img = new ImageData(size, size);
  if (!transparent) for (let i = 0; i < size * size; i++) img.data[i * 4 + 3] = 255; // opaque black
  for (let cy = 0; cy < size; cy += cell) {
    for (let cx = 0; cx < size; cx += cell) {
      if (r() >= density) continue;
      for (let y = cy; y < Math.min(size, cy + dot); y++) {
        for (let x = cx; x < Math.min(size, cx + dot); x++) {
          const i = (y * size + x) * 4;
          img.data[i] = rgb[0];
          img.data[i + 1] = rgb[1];
          img.data[i + 2] = rgb[2];
          img.data[i + 3] = 255;
        }
      }
    }
  }
  return img;
}

function valueNoise(seed: number, gridSize: number) {
  const r = rng(seed);
  const grid = Array.from({ length: (gridSize + 1) * (gridSize + 1) }, () => r());
  const at = (x: number, y: number) => grid[y * (gridSize + 1) + x];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const gx = x * gridSize;
    const gy = y * gridSize;
    const x0 = Math.min(gridSize - 1, Math.floor(gx));
    const y0 = Math.min(gridSize - 1, Math.floor(gy));
    const tx = smooth(gx - x0);
    const ty = smooth(gy - y0);
    const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
    const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
    return a + (b - a) * ty;
  };
}

/** Cloud deck as a data URL: soft white cumulus with a few gaps, alpha in the gaps. */
export function cloudDataUrl(size = 768, seed = 7): string {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const octaves = [4, 8, 16, 32, 64].map((g, i) => ({ n: valueNoise(seed + i * 101, g), w: 1 / 2 ** i }));
  const norm = octaves.reduce((s, o) => s + o.w, 0);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = 0;
      for (const o of octaves) v += o.n(x / size, y / size) * o.w;
      v /= norm;
      const cover = Math.max(0, Math.min(1, (v - 0.27) * 3.4));
      const shade = 196 + Math.round((v - 0.5) * 60);
      const i = (y * size + x) * 4;
      img.data[i] = shade;
      img.data[i + 1] = shade + 2;
      img.data[i + 2] = shade + 6;
      img.data[i + 3] = Math.round(cover * 250);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL("image/png");
}
