// What the graphics card has been asked for, kept for the failure screen (loading.ts). A phone's browser gives no
// console and no memory figures, and when its graphics card runs out the fault that reaches the page is some later
// call failing in its own words. So the page counts what it asks for itself: how many buffers and pictures, how many
// megabytes, the size of the last one asked for, and whether the card said it was lost and why.
const seen = { buffers: 0, bufferBytes: 0, last: 0, textures: 0, textureBytes: 0, pipelines: 0, lost: '' };
const perPixel = (f: string) => (/32float/.test(f) ? 4 : /16float/.test(f) ? 2 : 1) * (/^rgba|^bgra/.test(f) ? 4 : /^rg/.test(f) ? 2 : /depth/.test(f) ? 4 : 1);

if (typeof GPUDevice !== 'undefined') {
  const P = GPUDevice.prototype, buffer = P.createBuffer, texture = P.createTexture, pipeline = P.createRenderPipeline, later = P.createRenderPipelineAsync;
  P.createBuffer = function (d) {
    // (the size is read now: the renderer hands in one descriptor again and again, and empties it after)
    const size = d.size;
    seen.buffers++; seen.bufferBytes += size; seen.last = size;
    const b = buffer.call(this, d), destroy = b.destroy.bind(b);
    let gone = false;
    b.destroy = () => { if (!gone) { gone = true; seen.buffers--; seen.bufferBytes -= size; } destroy(); };
    return b;
  };
  P.createTexture = function (d) {
    const s = d.size as GPUExtent3DDict & number[], w = s.width ?? s[0], h = s.height ?? s[1] ?? 1, n = s.depthOrArrayLayers ?? s[2] ?? 1;
    const bytes = w * h * n * perPixel(d.format) * (d.sampleCount ?? 1) * ((d.mipLevelCount ?? 1) > 1 ? 1.33 : 1);
    seen.textures++; seen.textureBytes += bytes;
    const t = texture.call(this, d), destroy = t.destroy.bind(t);
    let gone = false;
    t.destroy = () => { if (!gone) { gone = true; seen.textures--; seen.textureBytes -= bytes; } destroy(); };
    return t;
  };
  P.createRenderPipeline = function (d) { seen.pipelines++; return pipeline.call(this, d); };
  P.createRenderPipelineAsync = function (d) { seen.pipelines++; return later.call(this, d); };
}

/** Told the device once it is made, so that its loss is known. */
export const watchDevice = (device: GPUDevice) => { void device.lost.then((info) => { seen.lost = `${info.reason || 'unknown'}: ${info.message}`; }); };

const mb = (bytes: number) => Math.round(bytes / 1048576);
/** One line for the failure screen. */
export const gpuNote = () => `card: ${seen.buffers} buffers ${mb(seen.bufferBytes)} MB (last ${seen.last} bytes) · ${seen.textures} pictures ${mb(seen.textureBytes)} MB · ${seen.pipelines} pipelines${seen.lost ? ` · LOST ${seen.lost}` : ''}`;
