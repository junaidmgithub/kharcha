import { isNative } from './platform.js';

let lock = null;
export async function keepAwake() {
  try {
    if (isNative()) { const { KeepAwake } = await import('@capacitor-community/keep-awake'); await KeepAwake.keepAwake(); return; }
    if (navigator.wakeLock) lock = await navigator.wakeLock.request('screen');
  } catch { /* ignore */ }
}
export async function allowSleep() {
  try {
    if (isNative()) { const { KeepAwake } = await import('@capacitor-community/keep-awake'); await KeepAwake.allowSleep(); return; }
    if (lock) { await lock.release(); lock = null; }
  } catch { /* ignore */ }
}
