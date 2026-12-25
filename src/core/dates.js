// Local-date helpers. Days are 'YYYY-MM-DD' strings in the phone's timezone.
export const pad = (n) => (n < 10 ? '0' : '') + n;
export const dayKey = (t = Date.now()) => {
  const d = new Date(t);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
};
export const parseDay = (k) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d, 12).getTime(); // noon: safe against DST edges
};
export const addDays = (k, n) => dayKey(parseDay(k) + n * 864e5);
export const diffDays = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 864e5);
export const weekday = (k) => new Date(parseDay(k)).getDay(); // 0 = Sunday
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const shortDate = (k) => {
  const d = new Date(parseDay(k));
  return d.getDate() + ' ' + MONTHS[d.getMonth()].slice(0, 3);
};
export const fmtClock = (secs) => {
  const s = Math.max(0, Math.round(secs));
  return Math.floor(s / 60) + ':' + pad(s % 60);
};
