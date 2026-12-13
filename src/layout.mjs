// Render a layout (several cameras tiled into one image) and map between layout pixels and cells.
import { makeCamera, rasterize, downsample } from './raster.mjs';
import { shade } from './shade.mjs';

export function renderLayout(prims, layout, shadeOpts = {}, ss = 2) {
  const data = Buffer.alloc(layout.width * layout.height * 4, 255);
  for (const cell of layout.cells) {
    const cam = makeCamera(cell.view), G = rasterize(prims, cam, ss);
    const img = downsample(shade(G, prims, cam, shadeOpts), G.W, G.H, ss);
    for (let y = 0; y < img.height; y++) img.data.copy(data, ((cell.y + y) * layout.width + cell.x) * 4, y * img.width * 4, (y + 1) * img.width * 4);
  }
  return { width: layout.width, height: layout.height, data };
}
