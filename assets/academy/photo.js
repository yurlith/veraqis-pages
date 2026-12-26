// The learner's own photo: cut square, made small and kept as text in this browser (and in the learner's own cloud save).
// It is drawn on a canvas, never shown to anybody else and never put into a link.
export const MAX = 16000; export const isPhoto = (v) => typeof v === 'string' && v.length > 100 && v.length <= MAX && /^[A-Za-z0-9+/]+=*$/.test(v);
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
async function toText(canvas) {
  for (const [type, q] of [['image/webp', 0.82], ['image/webp', 0.6], ['image/jpeg', 0.72], ['image/jpeg', 0.5], ['image/jpeg', 0.3]]) {
    const b = await new Promise((r) => canvas.toBlob(r, type, q)); if (!b || b.type !== type) continue; const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (const x of u) s += String.fromCharCode(x); const t = btoa(s); if (t.length <= MAX) return t;
  }
  throw new Error('size');
}
/** A picture file → the text that is stored. view = { x, y, zoom } moves the cut: 0…1, zoom from 1. */
export async function open(file) { if (!file || !/^image\//.test(file.type || 'image/')) throw new Error('type'); if (file.size > 30e6) throw new Error('big'); try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error('type'); } }
export function cut(bmp, canvas, { x = 0.5, y = 0.5, zoom = 1 } = {}) { const side = Math.min(bmp.width, bmp.height) / zoom, sx = (bmp.width - side) * x, sy = (bmp.height - side) * y, g = canvas.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); g.drawImage(bmp, sx, sy, side, side, 0, 0, canvas.width, canvas.height); }
export async function store(bmp, view) { const c = document.createElement('canvas'); c.width = c.height = 160; cut(bmp, c, view); return toText(c); }
/** Draws a stored photo; resolves to the canvas or null. */
export async function draw(text, size = 160, cls = 'ac-photo') { if (!isPhoto(text)) return null; try { const bmp = await createImageBitmap(new Blob([bytes(text)])); const c = document.createElement('canvas'); c.width = c.height = size; c.className = cls; c.setAttribute('role', 'img'); cut(bmp, c); return c; } catch { return null; } }
