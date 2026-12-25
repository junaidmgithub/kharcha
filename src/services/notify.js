import { isNative } from './platform.js';

const BASE_ID = 101; // 101..107, one per weekday
// days: capacitor weekdays 1=Sunday .. 7=Saturday. time: "HH:MM"
export async function applyReminders({ enabled, days, time }) {
  if (!isNative()) return { ok: false, reason: 'web' };
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  try {
    await LocalNotifications.cancel({ notifications: [1, 2, 3, 4, 5, 6, 7].map((d) => ({ id: BASE_ID + d - 1 })) });
    if (!enabled || !days.length) return { ok: true, count: 0 };
    let perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') perm = await LocalNotifications.requestPermissions();
    if (perm.display !== 'granted') return { ok: false, reason: 'denied' };
    const [hour, minute] = time.split(':').map(Number);
    await LocalNotifications.schedule({
      notifications: days.map((weekday) => ({
        id: BASE_ID + weekday - 1,
        title: 'Workout time',
        body: 'Your coach is ready. Today\'s session takes about 30 minutes.',
        schedule: { on: { weekday, hour, minute }, allowWhileIdle: true },
      })),
    });
    return { ok: true, count: days.length };
  } catch (e) { return { ok: false, reason: String(e && e.message || e) }; }
}
