import { isNative } from './platform.js';

// Shrinks a picked image to max 1080px JPEG so progress photos stay small.
export function compress(file, max = 1080, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file); const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read image')); };
    img.src = url;
  });
}

// Saves a data URL and returns the stored path. Native: app-private Data directory. Web preview: the data URL itself.
export async function savePhoto(dataUrl, day) {
  if (!isNative()) return dataUrl;
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const path = `photos/${day}-${Date.now()}.jpg`;
  await Filesystem.writeFile({ path, data: dataUrl.split(',')[1], directory: Directory.Data, recursive: true });
  return path;
}
export async function loadPhoto(path) {
  if (!isNative() || path.startsWith('data:')) return path;
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const r = await Filesystem.readFile({ path, directory: Directory.Data });
  return `data:image/jpeg;base64,${r.data}`;
}
export async function removePhoto(path) {
  if (!isNative() || path.startsWith('data:')) return;
  try {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    await Filesystem.deleteFile({ path, directory: Directory.Data });
  } catch { /* already gone */ }
}
