// Load a Tesla glTF (Draco ok) into flat world-space triangle soups, one entry per primitive, plus the world
// positions of empty nodes (.spatials).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
import { mat3, mat4, vec3 } from 'gl-matrix';

export async function loadMesh(file) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() });
  const doc = await io.read(file);
  const out = [], spatials = {};
  out.spatials = spatials; // empty nodes (e.g. Wheel_LF_Spatial): name -> world position
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) { const m = node.getWorldMatrix(); spatials[node.getName()] = [m[12], m[13], m[14]]; continue; }
    const M = node.getWorldMatrix();
    const N = mat3.normalFromMat4(mat3.create(), M);
    for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== 4) continue; // triangles only
      const pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL');
      const uv1 = prim.getAttribute('TEXCOORD_1'), idxA = prim.getIndices();
      const n = pos.getCount();
      const P = new Float32Array(n * 3), Nr = new Float32Array(n * 3);
      const v = [0, 0, 0], t = vec3.create();
      for (let i = 0; i < n; i++) {
        pos.getElement(i, v); vec3.transformMat4(t, v, M); P.set(t, i * 3);
        if (nor) { nor.getElement(i, v); vec3.transformMat3(t, v, N); vec3.normalize(t, t); Nr.set(t, i * 3); }
      }
      let UV = null;
      if (uv1) { UV = new Float32Array(n * 2); const e = [0, 0]; for (let i = 0; i < n; i++) { uv1.getElement(i, e); UV[i * 2] = e[0]; UV[i * 2 + 1] = e[1]; } }
      const I = idxA ? Uint32Array.from(idxA.getArray()) : Uint32Array.from({ length: n }, (_, i) => i);
      out.push({ node: node.getName(), material: prim.getMaterial()?.getName() ?? '', P, N: nor ? Nr : null, UV, I });
    }
  }
  return out;
}
