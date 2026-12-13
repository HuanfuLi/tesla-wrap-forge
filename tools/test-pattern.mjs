// Check a car's whole pipeline without the image model: paint the layout with a pattern that is continuous in 3D
// (colour bands along the car, dark rings, a 0.5 m grid), bake it, export it, and render the wrapped car. If the
// car entry (frame, paint materials, wheels), the cameras and the bake are right, the pattern runs across every
// panel gap and around every corner without a step, and the bake covers ~100% of the paint.
// usage: node tools/test-pattern.mjs <car> [layout=ortho6b]
//   -> out/<car>/test/pattern_sheet.png, bake/pattern.png, wrap/Pattern_test.png, preview/Pattern_test.*.png
import fs from 'fs'; import { execFileSync } from 'child_process';
import { loadCar } from '../src/scene.mjs';
import { layoutFor } from '../src/cameras.mjs';
import { renderLayout } from '../src/layout.mjs';
import { writePNG } from '../src/image.mjs';

const [carName, layoutName = 'ortho6b'] = process.argv.slice(2);
const { car, prims } = await loadCar(carName), layout = layoutFor(layoutName, car);
const hsv = h => { const f = n => { const k = (n + h * 6) % 6; return 1 - Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)]; };
const pattern = ([x, y, z]) => {
  if ([x, y, z].some(v => Math.abs(((v + 50) % 0.5) - 0.25) > 0.235)) return [1, 1, 1];
  if (Math.abs(Math.hypot(y - 0.75, z - car.dims.zc - 0.1) - 0.45) < 0.04 || Math.hypot(x - car.dims.xc, z - car.dims.zc + car.dims.len * 0.3) % 0.6 < 0.03) return [0.05, 0.05, 0.05];
  return hsv((((z + y * 0.8) / 1.3) % 1 + 1) % 1).map(v => 0.35 + 0.65 * v);
};
const dir = `out/${carName}/test`; fs.mkdirSync(dir, { recursive: true });
const sheet = `${dir}/pattern_sheet.png`;
writePNG(sheet, renderLayout(prims, layout, { paintFn: pattern }));
const run = (...a) => execFileSync(process.execPath, a, { encoding: 'utf8' });
const bake = run('scripts/bake.mjs', carName, layoutName, sheet, `out/${carName}/bake/pattern.png`);
console.log(bake.split('\n').filter(l => /covered|conflicts|trim slots/.test(l)).join('\n'));
console.log(run('scripts/export.mjs', carName, `out/${carName}/bake/pattern.png`, 'Pattern_test').trim());
console.log(run('scripts/preview.mjs', carName, `out/${carName}/wrap/Pattern_test.png`, '--base', 'front_left_34', 'rear_right_34', 'left', 'right', 'hood_front', 'trunk_rear').trim());
