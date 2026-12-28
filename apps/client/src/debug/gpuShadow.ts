/**
 * Keeps a copy of what each typed array last sent to the graphics card, so the stuck
 * check can tell what is really drawn from what the code believes is drawn.
 */
const shadows = new WeakMap<ArrayBufferView, Float32Array>();

export const sentToGpu = (array: ArrayBufferView) => shadows.get(array);

export function installGpuShadow(): void {
  const gl = WebGL2RenderingContext.prototype;
  const sources = new WeakMap<WebGLBuffer, Float32Array>();
  let bound: WebGLBuffer | null = null;
  type Call = (this: WebGL2RenderingContext, ...args: unknown[]) => void;
  const patched = gl as unknown as Record<'bindBuffer' | 'bufferData' | 'bufferSubData', Call>;
  const { bindBuffer, bufferData, bufferSubData } = patched;
  patched.bindBuffer = function (...args) {
    if (args[0] === gl.ARRAY_BUFFER) bound = args[1] as WebGLBuffer | null;
    bindBuffer.apply(this, args);
  };
  patched.bufferData = function (...args) {
    const [target, data] = args;
    if (target === gl.ARRAY_BUFFER && data instanceof Float32Array && bound) {
      sources.set(bound, data);
      shadows.set(data, data.slice());
    }
    bufferData.apply(this, args);
  };
  patched.bufferSubData = function (...args) {
    const [target, offset, data, from = 0, length] = args as [
      number,
      number,
      unknown,
      number?,
      number?,
    ];
    if (target === gl.ARRAY_BUFFER && data instanceof Float32Array && bound) {
      const source = sources.get(bound);
      const shadow = source && shadows.get(source);
      shadow?.set(data.subarray(from, length ? from + length : undefined), offset / 4);
    }
    bufferSubData.apply(this, args);
  };
}
