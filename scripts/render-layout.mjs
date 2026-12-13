// Clay render of a layout for the image model, plus its zone map.
// usage: node scripts/render-layout.mjs <car> <layout>
//   -> out/<car>/layouts/<layout>.png (clay sheet), <layout>.json (cameras), <layout>_zones.png (zone map: black not
//      paint, grey background-only paint, green detail-safe paint that this view owns in the bake)
import fs from 'fs';
import { loadCar } from '../src/scene.mjs';
import { layoutFor } from '../src/cameras.mjs';
import { renderLayout } from '../src/layout.mjs';
import { zoneLayout, zoneImage } from '../src/zones.mjs';
import { writePNG, readImage } from '../src/image.mjs';

const [carName, name] = process.argv.slice(2);
const { car, prims } = await loadCar(carName), layout = layoutFor(name, car);
const dir = `out/${carName}/layouts`; fs.mkdirSync(dir, { recursive: true });
writePNG(`${dir}/${name}.png`, renderLayout(prims, layout));
fs.writeFileSync(`${dir}/${name}.json`, JSON.stringify(layout, null, 1));
writePNG(`${dir}/${name}_zones.png`, zoneImage(zoneLayout(prims, layout, { tpl: readImage(car.template) }), layout));
console.log(`${dir}/${name}.png`, layout.width, 'x', layout.height, `+ ${dir}/${name}_zones.png`);
