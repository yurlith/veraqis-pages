// VERAQIS Play — NEON RIFT: the living world (living.js) — one object game.js talks to.
// It ties together what makes a level feel alive and worth replaying:
//   physprops.js — platforms that sag under weight, rope bridges, lifts, wind carts; lanterns, banners, grass, leaves
//   critters.js  — fireflies, butterflies, dragonflies, moths, beetles, birds (cheap, instanced, near the camera)
//   depth.js     — background silhouettes, mid-ground props and foreground details per world
//   puzzles.js   — puzzle objectives on every level (weights, riddles, beams, wind) with their rewards
//   economy.js   — coins in the bank, diamonds, quests, the level-end chest and the equipment shop
//   buildings.js — enterable buildings (Blender models): their walls as solids, the cut-away indoors, coins and notes
// game.js calls: prepLevel(def, i) before buildWorld · heroStats(id, S) for perks · createLiving(ctx) once the level
// is up · live.update(...) every frame · live.jumpBoost(body, v) in jump() · live.finish(r) in win() · live.dispose().
import { prepPhys, createPhys } from './physprops.js';
import { createCritters } from './critters.js';
import { buildDepth } from './depth.js';
import { augmentLevel, createPuzzles } from './puzzles.js';
import { heroPerks, createRunEconomy, withEconomy } from './economy.js';
import { prepBuildings, createBuildings } from './buildings.js';

export { withEconomy };

// the level data the world is built from: puzzle props added, free-floating blocks handed to the physics
// ?debug&nolive turns all of it off (to measure what it costs)
const OFF = (() => { try { const q = new URLSearchParams(window.location.search); return q.has('debug') && q.has('nolive'); } catch { return false; } })();

export function prepLevel(def, index) {
  let d = def || {};
  if (OFF) return d;
  try { d = augmentLevel(d, index); } catch (err) { console.warn('Neon Rift: puzzles off', err); }
  try { d = prepPhys(d); } catch (err) { console.warn('Neon Rift: physics props off', err); }
  try { d = prepBuildings(d, index); } catch (err) { console.warn('Neon Rift: buildings off', err); }
  return d;
}

// a hero's stats with the equipment the player owns and wears (a copy; HEROES stays as it is)
export function heroStats(id, S) {
  try { return heroPerks(id, S); } catch { return S; }
}

export function createLiving(ctx) {
  if (OFF) return null;
  const { def, W, R, scene, heroes, index = 0, debug = false } = ctx;
  const parts = [];
  const safe = (name, fn) => { try { const p = fn(); if (p) parts.push(p); return p; } catch (err) { if (debug) console.warn(`Neon Rift: ${name} off`, err); else console.info(`Neon Rift: ${name} off`); return null; } };
  const quality = () => (R && R.quality) || 'high';
  const phys = safe('physics', () => createPhys({ scene, W, R, def, heroes, quality: quality(), sfx: ctx.sfx, seed: index + 1, debug }));
  const depth = def.arena ? null : safe('depth', () => buildDepth({ scene, def, theme: def.theme || 'neon', quality: quality(), seed: index + 1, R }));
  const critters = def.arena ? null : safe('critters', () => createCritters({ scene, def, theme: def.theme || 'neon', quality: quality(), seed: index + 1, W }));
  const econ = safe('economy', () => createRunEconomy({ ...ctx, phys }));
  const puzzles = def.arena ? null : safe('puzzles', () => createPuzzles({ ...ctx, phys, econ }));
  const buildings = def.arena ? null : safe('buildings', () => createBuildings(ctx));   // buildings.js: enterable buildings
  let q = quality();
  const cam = ctx.camera;
  const live = {
    phys, depth, critters, econ, puzzles, buildings,
    update(dt, clock, wind, mode, over) {
      if (R && R.quality !== q) { q = R.quality; for (const p of parts) { try { p.setQuality?.(q); } catch { /* ignore */ } } }
      const camPos = cam ? cam.position : null;
      if (phys) phys.update(dt, clock, wind, camPos, heroes);
      if (depth) depth.update?.(dt, clock, wind, camPos);
      if (critters) critters.update(dt, clock, wind, camPos, heroes);
      if (puzzles) puzzles.update(dt, clock, mode, over);
      if (econ) econ.update(dt, clock, mode, over);
      if (buildings) buildings.update(dt, clock);
    },
    jumpBoost(body, v, dbl) { return phys && !dbl ? phys.jumpBoost(body, v) : v; },
    // the level is won: puzzles and economy add their lines to the result and bank the rewards
    finish(r) {
      const out = { stats: [], score: 0 };
      try { if (puzzles) { const p = puzzles.finish(r); out.stats.push(...p.stats); out.score += p.score; } } catch (err) { if (debug) console.warn(err); }
      try { if (econ) { const e = econ.finish({ ...r, puzzles: puzzles ? puzzles.summary() : null }); out.stats.push(...e.stats); out.score += e.score; } } catch (err) { if (debug) console.warn(err); }
      return out;
    },
    state() {
      return { phys: phys?.state(), critters: critters?.state?.(), depth: depth?.state?.(), puzzles: puzzles?.state?.(), econ: econ?.state?.(), buildings: buildings?.state?.() };
    },
    dispose() { for (const p of parts.slice().reverse()) { try { p.dispose(); } catch { /* ignore */ } } parts.length = 0; },
  };
  return live;
}
