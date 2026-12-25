// Lazy loaders for the bundled Lottie JSON files (each becomes its own chunk).
const files = import.meta.glob('./assets/anim/*.json');

export async function loadAnim(anim, prop) {
  const key = (n) => `./assets/anim/${n}.json`;
  const loader = (prop && files[key(`${anim}__${prop}`)]) || files[key(anim)] || files[key(`${anim}__dumbbell`)];
  if (!loader) return null;
  const m = await loader();
  return m.default || m;
}
