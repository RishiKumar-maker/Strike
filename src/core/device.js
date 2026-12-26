/** Device / capability detection. Pure data, no side effects besides reading the browser. */
const ua = navigator.userAgent || '';
const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(ua);
const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
const hasTouch = coarse || navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
const cores = navigator.hardwareConcurrency || 4;
const memoryGB = navigator.deviceMemory ?? null; // not available on Safari / Firefox

function guessTier(isMobile) {
  if (cores <= 4 || (memoryGB !== null && memoryGB <= 2)) return 'low';
  if (!isMobile && cores >= 8 && (memoryGB === null || memoryGB >= 8)) return 'high';
  return 'mid';
}

const isMobile = isIOS || isAndroid || (hasTouch && coarse);

/** Mutable so `gpu` can be filled in once a GL context exists (see readGpu). */
export const device = {
  userAgent: ua,
  isIOS, isAndroid, isMobile,
  isTouch: hasTouch,
  primaryInput: coarse ? 'touch' : 'mouse',
  cores, memoryGB,
  dpr: window.devicePixelRatio || 1,
  standalone: !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true,
  gamepadApi: typeof navigator.getGamepads === 'function',
  tier: guessTier(isMobile), // rough hint only; quality auto-detect (P13) refines it
  gpu: '',
};

/** Fill device.gpu from a WebGL context (empty string if the browser hides it). */
export function readGpu(gl) {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    device.gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
  } catch (e) { device.gpu = ''; }
  return device.gpu;
}

export function isLandscape() { return window.innerWidth >= window.innerHeight; }
