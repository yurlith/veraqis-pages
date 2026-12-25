// The toy key shared by scenes 1 and 2.
import { CURVES, Curve } from './curve.js';
const cache = new Map();
export const curveOf = (id) => { if (!cache.has(id)) cache.set(id, new Curve(CURVES.find((c) => c.id === id))); return cache.get(id); };
export const key = Object.assign(new EventTarget(), { curve: curveOf('c5'), d: 11 });
export function setKey(patch, from) {
  if (patch.curve) { key.curve = curveOf(patch.curve); key.d = Math.min(key.d, key.curve.r - 1); }
  if (patch.d) key.d = patch.d;
  key.dispatchEvent(new CustomEvent('key', { detail: from }));
}
