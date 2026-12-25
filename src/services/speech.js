import { isNative } from './platform.js';

let tts = null;
async function plugin() {
  if (tts === null) {
    try { tts = (await import('@capacitor-community/text-to-speech')).TextToSpeech; } catch { tts = false; }
  }
  return tts;
}

// opts: {rate, pitch, flush}. Spoken at ambient category on iOS so background music is mixed/ducked.
// Android has no equivalent option in this plugin, so ducking there is up to the system TTS engine.
export async function speak(text, opts = {}) {
  if (!text) return;
  const rate = opts.rate || 1, pitch = opts.pitch || 1;
  if (isNative()) {
    const p = await plugin(); if (!p) return;
    try {
      await p.speak({ text, lang: 'en-US', rate, pitch, volume: 1, category: 'ambient', queueStrategy: opts.flush === false ? 1 : 0 });
    } catch (e) { /* a failed cue must never break the workout */ }
    return;
  }
  try {
    const synth = window.speechSynthesis; if (!synth) return;
    if (opts.flush !== false) synth.cancel();
    const u = new SpeechSynthesisUtterance(text); u.rate = rate; u.pitch = pitch; u.lang = 'en-US';
    synth.speak(u);
  } catch { /* ignore */ }
}

export async function stopSpeaking() {
  if (isNative()) { const p = await plugin(); try { p && await p.stop(); } catch { /* ignore */ } return; }
  try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch { /* ignore */ }
}
