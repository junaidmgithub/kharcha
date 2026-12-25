import React, { useEffect, useRef, useState } from 'react';
import { loadAnim } from '../anims.js';

export default function Anim({ anim, prop, label, size = 180 }) {
  const box = useRef(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let inst = null, dead = false;
    setFailed(false);
    (async () => {
      try {
        const [data, lottie] = await Promise.all([loadAnim(anim, prop), import('lottie-web/build/player/lottie_light')]);
        if (dead) return;
        if (!data) return setFailed(true);
        const L = lottie.default || lottie;
        inst = L.loadAnimation({ container: box.current, renderer: 'svg', loop: true, autoplay: true, animationData: data });
      } catch (e) { if (!dead) setFailed(true); }
    })();
    return () => { dead = true; if (inst) inst.destroy(); };
  }, [anim, prop]);
  return (
    <div style={{ width: size, height: size }} className="relative mx-auto" aria-label={label} role="img">
      <div ref={box} className="absolute inset-0" />
      {failed ? <div className="absolute inset-0 flex items-center justify-center text-center text-slate-400">{label}</div> : null}
    </div>
  );
}
