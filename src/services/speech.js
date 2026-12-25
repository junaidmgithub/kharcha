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
  if (!text) return { ok: false, error: 'no text' };
  const rate = opts.rate || 1, pitch = opts.pitch || 1;
  if (isNative()) {
    const p = await plugin(); if (!p) return { ok: false, error: 'Speech plugin did not load' };
    // try the full options, then simpler ones: some engines reject optional fields
    const attempts = [
      { text, lang: 'en-US', rate, pitch, volume: 1, category: 'ambient', queueStrategy: opts.flush === false ? 1 : 0 },
      { text, lang: 'en-US', rate, pitch, volume: 1 },
      { text },
    ];
    let last = '';
    for (const a of attempts) {
      try { await p.speak(a); return { ok: true }; } catch (e) { last = String((e && e.message) || e); }
    }
    return { ok: false, error: last || 'Speech failed' };
  }
  try {
    const synth = window.speechSynthesis; if (!synth) return { ok: false, error: 'No speech engine' };
    if (opts.flush !== false) synth.cancel();
    const u = new SpeechSynthesisUtterance(text); u.rate = rate; u.pitch = pitch; u.lang = 'en-US';
    synth.speak(u);
    return { ok: true };
  } catch (e) { return { ok: false, error: String(e) }; }
}

export async function stopSpeaking() {
  if (isNative()) { const p = await plugin(); try { p && await p.stop(); } catch { /* ignore */ } return; }
  try { window.speechSynthesis && window.speechSynthesis.cancel(); } catch { /* ignore */ }
}

// Why is there no sound? Reports what the phone's speech engine offers.
export async function diagnose() {
  if (!isNative()) return 'Browser preview: uses the browser voice.';
  const p = await plugin(); if (!p) return 'Speech plugin did not load.';
  try {
    const { languages } = await p.getSupportedLanguages();
    if (!languages || !languages.length) return 'No speech engine or voice data found. Install "Speech Services by Google" and download English voice data.';
    return `Speech engine found (${languages.length} languages).`;
  } catch (e) { return 'Could not query the speech engine: ' + String((e && e.message) || e); }
}
