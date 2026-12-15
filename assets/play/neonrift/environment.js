// VERAQIS Play — NEON RIFT: the environment art of a level (environment.js) — one object game.js talks to.
//   materials.js — physical texture sets (Blender-baked, tileable) on the level geometry
//   props.js     — the biome's modelled props (Blender, baked atlases) dressing the level, no collision
//   atmosphere.js — height mist, the floors' contact-AO map, light tuning per biome and quality tier
// game.js: createEnvironment(ctx) once the world is built · env.update(dt) every frame · env.dispose().
// ?debug&noenv turns all of it off (to compare and to measure what it costs).
import { createEnvMaterials } from './materials.js';
import { createAtmosphere } from './atmosphere.js';
import { createProps } from './props.js';

const OFF = (() => { try { const q = new URLSearchParams(window.location.search); return q.has('noenv'); } catch { return false; } })();
const NOPROPS = (() => { try { return new URLSearchParams(window.location.search).has('noprops'); } catch { return false; } })();

export function createEnvironment({ R, W, def, scene, camera, index = 0, touch = false, debug = false }) {
  if (OFF || !R || !def || def.arena) return null;
  const theme = def.theme || 'neon';
  const quality = () => R.quality || 'high';
  const parts = [];
  const safe = (name, fn) => { try { const p = fn(); if (p) parts.push(p); return p; } catch (err) { if (debug) console.warn(`Neon Rift: ${name} off`, err); else console.info(`Neon Rift: ${name} off`); return null; } };
  const atmo = safe('atmosphere', () => createAtmosphere({ R, def, scene, theme, quality: quality(), touch }));
  const shared = atmo ? atmo.shared : {};
  const mats = safe('materials', () => createEnvMaterials({ R, theme, quality: quality(), touch, shared }));
  const state = { materials: 0, props: 0, ready: false };
  const blocks = (Array.isArray(def.blocks) ? def.blocks : []).filter((b) => b && Array.isArray(b.p) && Array.isArray(b.s));
  if (mats) {
    mats.apply(scene, blocks).then((n) => { state.materials = n; state.ready = true; }).catch((err) => { if (debug) console.warn('Neon Rift: env materials', err); });
  }
  const props = NOPROPS ? null : safe('props', () => createProps({ R, W, def, scene, theme, quality: quality(), touch, seed: index + 1, shared, debug }));
  let q = quality();
  return {
    atmo, mats, props, state,
    update(dt, t) {
      if (R.quality !== q) { q = R.quality; for (const p of parts) { try { p.setQuality?.(q); } catch { /* ignore */ } } }
      for (const p of parts) { try { p.update?.(dt, t, camera); } catch { /* ignore */ } }
    },
    stats() { return { ...state, props: props ? props.count() : 0 }; },
    dispose() { for (const p of parts.slice().reverse()) { try { p.dispose(); } catch { /* ignore */ } } parts.length = 0; },
  };
}
