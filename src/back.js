// A tiny stack of "layers" that want to handle the Android back button (dialogs, the player...).
const stack = [];
export function pushBack(fn) { stack.push(fn); return () => { const i = stack.lastIndexOf(fn); if (i >= 0) stack.splice(i, 1); }; }
export function handleBack() { if (!stack.length) return false; stack[stack.length - 1](); return true; }
