// Read PNG or JPEG into { width, height, data: RGBA8 }.
import fs from 'fs'; import { PNG } from 'pngjs'; import jpeg from 'jpeg-js';
export function readImage(path) {
  const buf = fs.readFileSync(path);
  if (buf[0] === 0xff && buf[1] === 0xd8) { const j = jpeg.decode(buf, { useTArray: true, maxMemoryUsageInMB: 1024 }); return { width: j.width, height: j.height, data: j.data }; }
  return PNG.sync.read(buf);
}
export function writePNG(path, img) {
  fs.writeFileSync(path, PNG.sync.write(Object.assign(new PNG({ width: img.width, height: img.height }), { data: Buffer.from(img.data) })));
}
