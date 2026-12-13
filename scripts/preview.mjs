// Render the car with a wrap texture on TEXCOORD_1. Green = texel no view covered.
// usage: node scripts/preview.mjs <car> <texture.png> [--base] [view ...]
// --base: show transparent texels as plain black paint (what the car shows where the template is transparent)   -> out/<car>/preview/<texname>.<view>.png
import fs from 'fs'; import path from 'path'; import { PNG } from 'pngjs';
import { loadCar } from '../src/scene.mjs';
import { viewsFor } from '../src/cameras.mjs';
import { makeCamera, rasterize, downsample } from '../src/raster.mjs';
import { shade } from '../src/shade.mjs';
import { readImage } from '../src/image.mjs';

// 4x4 supersampling filters the texture where it is seen at a grazing angle (the hood from the front), as mipmaps
// and anisotropic filtering do on the car; at 2x small text broke up into blocks.
const SS = 4;
const [carName, texPath, ...rest] = process.argv.slice(2);
const base = rest.includes('--base'), names = rest.filter(a => a !== '--base');
const { car, prims } = await loadCar(carName), VIEWS = viewsFor(car.dims);
const tex = readImage(texPath);
const dir = `out/${carName}/preview`; fs.mkdirSync(dir, { recursive: true });
const stem = path.basename(texPath).replace(/\.[a-z]+$/, '');
for (const name of names.length ? names : ['front_left_34', 'rear_left_34', 'left']) {
  const cam = makeCamera(VIEWS[name]), ss = SS, G = rasterize(prims, cam, ss);
  const png = downsample(shade(G, prims, cam, { tex, ...(base ? { hole: [0.09, 0.09, 0.1] } : {}) }), G.W, G.H, ss);
  const f = `${dir}/${stem}.${name}.png`;
  fs.writeFileSync(f, PNG.sync.write(Object.assign(new PNG({ width: png.width, height: png.height }), { data: png.data })));
  console.log(f);
}
