import { Capacitor } from '@capacitor/core';
export const isNative = () => { try { return Capacitor.isNativePlatform(); } catch { return false; } };
export const platform = () => { try { return Capacitor.getPlatform(); } catch { return 'web'; } };
