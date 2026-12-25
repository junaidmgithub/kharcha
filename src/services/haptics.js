import { isNative } from './platform.js';

let H = null;
async function plugin() {
  if (H === null) { try { H = await import('@capacitor/haptics'); } catch { H = false; } }
  return H;
}

// kinds produced by coach.js: tick (3-2-1), go (work starts), soft (rest/half), done (finished)
export async function buzz(kind) {
  try {
    if (isNative()) {
      const m = await plugin(); if (!m) return;
      const { Haptics, ImpactStyle, NotificationType } = m;
      if (kind === 'tick') return await Haptics.impact({ style: ImpactStyle.Light });
      if (kind === 'go') return await Haptics.impact({ style: ImpactStyle.Heavy });
      if (kind === 'soft') return await Haptics.impact({ style: ImpactStyle.Medium });
      if (kind === 'done') return await Haptics.notification({ type: NotificationType.Success });
      return;
    }
    if (navigator.vibrate) navigator.vibrate({ tick: 15, go: 60, soft: 30, done: [60, 40, 60] }[kind] || 20);
  } catch { /* ignore */ }
}
