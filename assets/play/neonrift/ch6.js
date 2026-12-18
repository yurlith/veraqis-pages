// VERAQIS Play — NEON RIFT: chapters 6 and 7 at runtime (ch6.js) — the Drowned Line and the Glass Desert.
// Everything here is driven by the level data (levels6.js) and talks to the world only through its public hooks
// (W.debug lists, W.signal / W.setSignal / W.setSwitch, W.raycast) and to the game through a small context
// (hurt, fall, speak, toast, banner, shake, the wind). Design: _dev/ch6/DESIGN.md.
//   tides     — def.tides [{ id, low, high, when, unless, invert, rate }]: a water surface (def.surfaces[i].tide = id)
//               whose level follows its signals. The world's water physics does the rest: heroes swim at their
//               float line, crates float and carry whoever stands on them.
//   live      — def.surfaces[i].live = { unless }: electrified water, a heart per second while the power is on.
//   rails     — def.rails [{ from, to, unless }]: live third rails that sting and throw you off.
//   trains    — def.movers[i].train: a mover drawn as a ghost-train carriage; its nose hurts; `unless` stops it.
//   sands     — def.surfaces[i].sand: quicksand — Vera and Pix wade, Brick sinks (back to the checkpoint).
//   mirrors   — def.mirrors { y, sun, list, targets, shuffleOn }: sunbeams bent by mirrors (switches) onto receivers
//               (signals). The beam burns Vera and Pix; Brick walks through it; crates and walls stop it.
//   sandstorm — def.sandstorm { every, last, push, dir }: gusts that shove everyone in the open (Brick barely).
// It also registers the two new themes with render.js and hands game.js the new looks, cast and faces.
import * as THREE from '../vendor/three.min.js';
import { registerTheme } from './render.js';
import { THEMES6, sceneryMetro, sceneryDunes, makeEnemy6, makeTrain, makeMirror, makeReceiver, makeSunWindow, buildDressing, CAST6, FACES6 } from './ch6art.js';

export { CAST6, FACES6 };
registerTheme('metro', THEMES6.metro, sceneryMetro);
registerTheme('dunes', THEMES6.dunes, sceneryDunes);

const T = (en, ru) => ({ en, ru });
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const LIGHT = { vera: 1, pix: 1.35, brick: 0.12 };      // how hard a sandstorm shoves each hero

// the models namespace world.js gets: the new looks first, models.js for everything else
export function modelsWith6(models) {
  return { ...models, makeEnemy: (type) => makeEnemy6(type, models) || models.makeEnemy(type) };
}
// does this level use anything from here?
export function wants6(def) {
  if (!def) return false;
  if (def.theme === 'metro' || def.theme === 'dunes') return true;
  return !!(def.tides || def.rails || def.mirrors || def.sandstorm || (def.surfaces || []).some((s) => s && (s.sand || s.live || s.tide)) || (def.movers || []).some((m) => m && m.train));
}

export function createCh6(ctx) {
  const { def, W, scene, heroes, fx = {}, sfx = null } = ctx;
  const group = new THREE.Group();
  group.name = 'ch6';
  scene.add(group);
  const own = [];
  const keep = (x) => { own.push(x); return x; };
  const parts = [];                      // disposables with dispose()
  const on = (id) => !!id && (Array.isArray(id) ? id.every((x) => W.signal(x)) : W.signal(id));
  const V = (p, dy = 0) => new THREE.Vector3(p[0], p[1] + dy, p[2]);
  const tmp = new THREE.Vector3(); const tmp2 = new THREE.Vector3();
  const said = new Set();
  const once = (key, text, kind = 'info', ms = 3600) => { if (said.has(key)) return; said.add(key); try { ctx.toast?.(text, kind, ms); } catch { /* ignore */ } };
  const hurt = (hh, dmg, from) => { try { ctx.hurt?.(hh.id, dmg, from); } catch { /* ignore */ } };
  const tone = (...a) => { try { sfx?.tone?.(...a); } catch { /* ignore */ } };
  const dbg = W.debug || {};
  let clock = 0;

  // ------------------------------------------------------------ set dressing
  let dressing = null;
  try { if (def.theme === 'metro' || def.theme === 'dunes') { dressing = buildDressing({ scene, def, theme: def.theme, quality: ctx.quality || 'high', seed: (ctx.index || 0) + 1 }); parts.push(dressing); } } catch (err) { if (ctx.debug) console.warn('ch6 dressing', err); }

  // ------------------------------------------------------------ tides
  const surf = (dbg.surfaces || []);
  const tides = (def.tides || []).map((t) => {
    const recs = surf.filter((s) => s.src && s.src.tide === t.id);
    const level = recs.length ? recs[0].top : t.low;
    return { ...t, recs, level, moving: false, rate: t.rate || 0.9 };
  }).filter((t) => t.recs.length);
  const tideHigh = (t) => { let hi = t.when === undefined ? true : on(t.when); if (t.unless && on(t.unless)) hi = false; return t.invert ? !hi : hi; };
  // the level a tide wants now: high / low, or with `steps` the highest step whose signals are all on
  const tideWant = (t) => { if (t.steps) { let y = t.low; for (const st of t.steps) if (on(st.when)) y = Math.max(y, st.y); return y; } return tideHigh(t) ? t.high : t.low; };
  // cracked blocks with an id are valve seals: broken → their signal is on (validate.mjs knows this too)
  const seals = (dbg.cracked || []).filter((c) => c.src && c.src.id);
  function updTides(dt) {
    for (const c of seals) { const b = !c.solid; if (b !== c._sealOn) { c._sealOn = b; try { W.setSignal(c.src.id, b); } catch { /* ignore */ } } }
    for (const t of tides) {
      const want = tideWant(t);
      const d = want - t.level;
      const was = t.moving;
      t.moving = Math.abs(d) > 0.01;
      if (t.moving && !was) {
        tone(d > 0 ? 110 : 160, 0.7, 'sine', 0.05, d > 0 ? 160 : 90);
        if (t.say !== false) once(`tide:${t.id}:${d > 0 ? 'up' : 'down'}`, d > 0 ? T('The water is rising…', 'Вода поднимается…') : T('The water is draining away…', 'Вода уходит…'), 'info', 2400);
      }
      t.level += clamp(d, -t.rate * dt, t.rate * dt);
      for (const r of t.recs) { r.top = t.level; if (r.vis && r.vis.mesh) r.vis.mesh.position.y = t.level; if (r.sandMesh) r.sandMesh.position.y = t.level + 0.01; if (r.arcs) r.arcs.group.position.y = t.level + 0.03; }
    }
    // a crate resting on the bottom does not notice the water rising round it (world.js floats only falling crates):
    // lift it a hair off the floor once the water would float it, and the world's own buoyancy takes over
    if (tides.length) for (const c of (dbg.crates || [])) {
      if (!c.solid || !c.ground || c.ground.kind === 'water') continue;
      for (const t of tides) for (const r of t.recs) {
        if (c.x < r.minX || c.x > r.maxX || c.z < r.minZ || c.z > r.maxZ) continue;
        const line = r.top + 0.3 - (c.maxY - c.minY);
        // (a slow frame drops a crate up to G·dt² back onto the floor: lift it by more than that)
        if (line > c.minY + 0.02) { c.y += Math.min(line - c.minY, Math.max(0.3, 3 * dt + 0.02)); try { W.syncBox(c); } catch { /* ignore */ } c.ground = null; c.vy = 0; }
      }
    }
  }

  // ------------------------------------------------------------ electrified water
  // arcs that crawl over the surface: short jagged segments re-drawn several times a second
  function arcField(w, d, color = '#7df9ff') {
    const N = Math.max(6, Math.min(40, Math.round(w * d / 6)));
    const SEG = 5;
    const pos = new Float32Array(N * SEG * 2 * 3);
    const geo = keep(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = keep(new THREE.LineBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.2), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    const lines = new THREE.LineSegments(geo, mat); lines.frustumCulled = false;
    const glowM = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(0.5), transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    const glow = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2)), glowM);
    const g = new THREE.Group(); g.add(lines, glow); group.add(g);
    let t0 = 0;
    return {
      group: g,
      update(t, live) {
        g.visible = live;
        if (!live) return;
        glowM.opacity = 0.16 + 0.1 * Math.sin(t * 23) + 0.06 * Math.sin(t * 7);
        if (t - t0 < 0.07) return;
        t0 = t;
        let k = 0;
        for (let i = 0; i < N; i++) {
          let x = (Math.random() - 0.5) * w * 0.95; let z = (Math.random() - 0.5) * d * 0.95;
          const a = Math.random() * TAU; const step = 0.25 + Math.random() * 0.35;
          for (let j = 0; j < SEG; j++) {
            const nx = clamp(x + Math.cos(a + (Math.random() - 0.5) * 1.6) * step, -w / 2, w / 2); const nz = clamp(z + Math.sin(a + (Math.random() - 0.5) * 1.6) * step, -d / 2, d / 2);
            pos[k++] = x; pos[k++] = 0.02; pos[k++] = z; pos[k++] = nx; pos[k++] = 0.02; pos[k++] = nz;
            x = nx; z = nz;
          }
        }
        geo.attributes.position.needsUpdate = true;
      },
    };
  }
  const lives = surf.filter((s) => s.src && s.src.live).map((s) => {
    const w = s.maxX - s.minX; const d = s.maxZ - s.minZ;
    const a = arcField(w, d);
    a.group.position.set((s.minX + s.maxX) / 2, s.top + 0.03, (s.minZ + s.maxZ) / 2);
    s.arcs = a;
    return { rec: s, arcs: a, unless: s.src.live.unless, buzz: 0 };
  });
  const powered = (L) => !(L.unless && on(L.unless));
  function inside(rec, p, pad = 0) { return p.x >= rec.minX - pad && p.x <= rec.maxX + pad && p.z >= rec.minZ - pad && p.z <= rec.maxZ + pad; }
  function updLive(dt) {
    for (const L of lives) {
      const live = powered(L);
      L.arcs.update(clock, live);
      if (!live) continue;
      L.buzz -= dt;
      for (const hh of heroes) {
        if (!hh.alive) continue;
        const b = hh.body;
        if (!inside(L.rec, b.pos) || b.pos.y > L.rec.top + 0.05 || b.pos.y + b.height < L.rec.top - 3) continue;
        if (!b.water && b.pos.y > L.rec.top - 0.2) continue;
        once('live', T('The water is live! Cut the power before you swim.', 'Вода под током! Отключи питание, прежде чем плыть.'), 'bad', 3600);
        hurt(hh, 1, tmp.set(b.pos.x, b.pos.y - 1, b.pos.z));
        try { fx.burst?.(tmp.set(b.pos.x, L.rec.top + 0.2, b.pos.z), '#7df9ff', 14, 3); } catch { /* ignore */ }
      }
      if (L.buzz <= 0) {
        L.buzz = 0.9 + Math.random() * 0.8;
        const hh = heroes.find((x) => x.active);
        if (hh && Math.hypot(hh.body.pos.x - (L.rec.minX + L.rec.maxX) / 2, hh.body.pos.z - (L.rec.minZ + L.rec.maxZ) / 2) < 22) tone(70 + Math.random() * 30, 0.18, 'sawtooth', 0.012);
      }
    }
  }

  // ------------------------------------------------------------ live third rails
  const railG = keep(new THREE.BoxGeometry(1, 1, 1));
  const railOff = keep(new THREE.MeshStandardMaterial({ color: '#4a5552', roughness: 0.4, metalness: 0.9 }));
  const railOn = keep(new THREE.MeshStandardMaterial({ color: '#7fa7c4', roughness: 0.3, metalness: 0.9, emissive: '#38bdf8', emissiveIntensity: 1.4 }));
  const sparkM = keep(new THREE.SpriteMaterial({ map: keep(dotTex()), color: new THREE.Color('#a5f3ff').multiplyScalar(1.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const rails = (def.rails || []).map((r0) => {
    const a = V(r0.from); const b = V(r0.to);
    const len = a.distanceTo(b);
    const m = new THREE.Mesh(railG, railOn);
    m.position.copy(a).add(b).multiplyScalar(0.5); m.position.y += 0.12;
    m.scale.set(0.22, 0.2, len); m.lookAt(b.x, m.position.y, b.z);
    group.add(m);
    const sp = [0, 1, 2].map(() => { const s = new THREE.Sprite(sparkM); s.scale.setScalar(0.5); group.add(s); return s; });
    const dir = tmp2.subVectors(b, a).setY(0).normalize().clone();
    return { a, b, len, dir, mesh: m, sp, unless: r0.unless, y: a.y };
  });
  function updRails(dt) {
    for (const R of rails) {
      const live = !(R.unless && on(R.unless));
      R.mesh.material = live ? railOn : railOff;
      R.sp.forEach((s, i) => { s.visible = live && Math.random() < 0.8; if (s.visible) { const u = (clock * (0.35 + i * 0.17) + i * 0.33) % 1; s.position.copy(R.a).lerp(R.b, u); s.position.y = R.y + 0.25 + Math.random() * 0.1; s.scale.setScalar(0.3 + Math.random() * 0.5); } });
      if (!live) continue;
      for (const hh of heroes) {
        if (!hh.alive || hh.inv > 0) continue;
        const b = hh.body;
        if (b.pos.y > R.y + 0.42 || b.pos.y + b.height < R.y) continue;
        const px = b.pos.x - R.a.x; const pz = b.pos.z - R.a.z;
        const u = clamp(px * R.dir.x + pz * R.dir.z, 0, R.len);
        const side = px * R.dir.z - pz * R.dir.x;
        const qx = R.a.x + R.dir.x * u; const qz = R.a.z + R.dir.z * u;
        if (Math.hypot(b.pos.x - qx, b.pos.z - qz) > 0.16 + b.radius * 0.55) continue;
        once('rail', T('Live rail! Jump over it — never stand on it.', 'Контактный рельс под током! Перепрыгивай — не наступай.'), 'bad', 3200);
        hurt(hh, 1, tmp.set(qx - R.dir.z * Math.sign(side || 1) * 0.5, R.y, qz + R.dir.x * Math.sign(side || 1) * 0.5));
        try { fx.burst?.(tmp.set(qx, R.y + 0.3, qz), '#a5f3ff', 22, 4); } catch { /* ignore */ }
        tone(90, 0.25, 'sawtooth', 0.05, 40);
      }
    }
  }

  // ------------------------------------------------------------ ghost trains
  const trains = (dbg.movers || []).filter((m) => m.src && m.src.train).map((m) => {
    const size = [m.hx * 2, m.hy * 2, m.hz * 2];
    const look = makeTrain({ size, color: m.src.train.color || '#2b5a50' });
    m.prop.root.visible = false;
    look.root.position.set(m.x, m.minY, m.z);
    group.add(look.root);
    parts.push(look);
    return { m, look, speed0: m.speed, horn: 0, was: false };
  });
  function updTrains(dt) {
    for (const tr0 of trains) {
      const m = tr0.m;
      const stop = m.src.unless && on(m.src.unless);
      m.speed = stop ? 0 : tr0.speed0;
      tr0.look.root.position.set(m.x, m.minY, m.z);
      const v = m.vel; const sp = Math.hypot(v.x, v.z);
      tr0.look.update(clock, dt, { moving: sp > 0.3 });
      const moving = sp > 0.3;
      if (moving && !tr0.was) {
        const hh = heroes.find((x) => x.active);
        if (hh && Math.hypot(hh.body.pos.x - m.x, hh.body.pos.z - m.z) < 30) { tone(233, 0.35, 'square', 0.03); tone(277, 0.45, 'square', 0.03, 0, 0.12); }
      }
      tr0.was = moving;
      if (!moving) continue;
      const dx = v.x / sp; const dz = v.z / sp;
      // the nose: a slab 0.7 m deep in front of the leading face, below the roof
      for (const hh of heroes) {
        if (!hh.alive || hh.inv > 0) continue;
        const b = hh.body;
        if (b.pos.y > m.maxY - 0.2 || b.pos.y + b.height < m.minY + 0.1) continue;
        const rx = b.pos.x - m.x; const rz = b.pos.z - m.z;
        const fwd = rx * dx + rz * dz; const side = rx * dz - rz * dx;
        const halfL = Math.abs(dx) > 0.5 ? m.hx : m.hz; const halfW = Math.abs(dx) > 0.5 ? m.hz : m.hx;
        if (fwd < halfL - 0.3 || fwd > halfL + 0.7 + b.radius || Math.abs(side) > halfW + b.radius) continue;
        once('train', T('Ghost train! Get off the track — or ride on the roof.', 'Поезд-призрак! Уходи с путей — или катайся на крыше.'), 'bad', 3200);
        const s = side >= 0 ? 1 : -1;
        hurt(hh, 1, tmp.set(b.pos.x - dx * 1.2 - dz * s * 0.8, b.pos.y, b.pos.z - dz * 1.2 + dx * s * 0.8));
        b.vel.x += dx * 4; b.vel.z += dz * 4;
        try { ctx.shake?.(0.4); } catch { /* ignore */ }
      }
    }
  }

  // ------------------------------------------------------------ quicksand
  const sandTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const c = cv.getContext('2d');
    c.fillStyle = '#d7b37a'; c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 900; i++) { const x = Math.random() * 128; const y = Math.random() * 128; c.fillStyle = Math.random() < 0.5 ? 'rgba(120,84,40,.25)' : 'rgba(255,240,200,.25)'; c.fillRect(x, y, 2, 2); }
    c.strokeStyle = 'rgba(140,100,50,.35)'; c.lineWidth = 2;
    for (let k = 0; k < 9; k++) { c.beginPath(); for (let x = 0; x <= 128; x += 4) { const y = k * 14 + 6 + Math.sin(x * 0.09 + k) * 4; if (x) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); }
    const t = keep(new THREE.CanvasTexture(cv)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  })();
  const sands = surf.filter((s) => s.src && s.src.sand).map((s) => {
    const w = s.maxX - s.minX; const d = s.maxZ - s.minZ;
    if (s.vis && s.vis.mesh) s.vis.mesh.visible = false;
    const tex = sandTex.clone(); keep(tex); tex.needsUpdate = true; tex.repeat.set(w / 3, d / 3);
    const mat = keep(new THREE.MeshStandardMaterial({ map: tex, color: '#f0cf96', roughness: 0.95, metalness: 0 }));
    const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2)), mat);
    mesh.position.set((s.minX + s.maxX) / 2, s.top + 0.01, (s.minZ + s.maxZ) / 2);
    mesh.receiveShadow = true;
    group.add(mesh);
    s.sandMesh = mesh;
    return { rec: s, tex, sink: new Map() };
  });
  function updSands(dt) {
    for (const S of sands) {
      S.tex.offset.x = Math.sin(clock * 0.07) * 0.2; S.tex.offset.y = clock * 0.01;
      for (const hh of heroes) {
        if (!hh.alive) { S.sink.delete(hh.id); continue; }
        const b = hh.body;
        const inS = inside(S.rec, b.pos, -0.05) && b.pos.y < S.rec.top + 0.02 && b.pos.y > S.rec.top - 2.5;
        if (!inS) { S.sink.delete(hh.id); continue; }
        if (Math.random() < 0.15 && (Math.abs(b.vel.x) + Math.abs(b.vel.z)) > 0.5) { try { fx.dust?.(tmp.set(b.pos.x, S.rec.top + 0.05, b.pos.z)); } catch { /* ignore */ } }
        if (!b.heavy) { once('sand', T('Quicksand: Vera and Pix can wade through it. Brick is too heavy — he sinks!', 'Зыбучий песок: Вера и Пикс могут его перейти. Брик слишком тяжёлый — он тонет!'), 'info', 4200); continue; }
        const k = (S.sink.get(hh.id) || 0) + dt;
        S.sink.set(hh.id, k);
        if (k < dt * 1.5) { once('sandB', T('Brick is sinking! Quicksand swallows anything that heavy.', 'Брик тонет! Зыбучий песок глотает всё такое тяжёлое.'), 'bad', 3000); tone(120, 0.5, 'sine', 0.05, 60); }
        if (Math.random() < 0.4) { try { fx.burst?.(tmp.set(b.pos.x, S.rec.top + 0.1, b.pos.z), '#d9b178', 6, 1.6); } catch { /* ignore */ } }
        if (k > 0.75) { S.sink.delete(hh.id); try { ctx.fall?.(hh.id, T('Brick sank into the quicksand', 'Брик утонул в зыбучем песке')); } catch { /* ignore */ } }
      }
    }
  }

  // ------------------------------------------------------------ sun mirrors
  const MI = def.mirrors || null;
  const SUNS = MI ? (Array.isArray(MI.sun) ? MI.sun : MI.sun ? [MI.sun] : []) : [];
  const mirrors = []; const targets = [];
  let beamMesh = null; let beamGlow = null; let flare = null; let beamPts = []; let beams = [];
  if (MI) {
    for (const m0 of MI.list || []) {
      const look = makeMirror();
      look.root.position.set(m0.p[0], m0.p[1], m0.p[2]);
      look.pivot.position.y = (MI.y - m0.p[1]);
      group.add(look.root); parts.push(look);
      const st = m0.start === -1 ? -1 : 1;
      mirrors.push({ ...m0, s: st, rot: -st * Math.PI / 4, look, prev: undefined });
    }
    for (const t0 of MI.targets || []) {
      const look = makeReceiver();
      look.root.position.set(t0.p[0], t0.p[1], t0.p[2]);
      if (t0.face) look.root.rotation.y = t0.face;
      group.add(look.root); parts.push(look);
      targets.push({ ...t0, look, lit: false, r: t0.r || 0.7 });
    }
    for (const sun of SUNS) { const sw = makeSunWindow(); sw.root.position.set(sun.p[0], sun.p[1], sun.p[2]); sw.root.rotation.y = Math.atan2(sun.dir[0], sun.dir[1]); group.add(sw.root); parts.push(sw); }
    const unit = keep(new THREE.BoxGeometry(1, 1, 1));
    beamMesh = new THREE.InstancedMesh(unit, keep(new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff3c4').multiplyScalar(2.6), toneMapped: false, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })), 10 * Math.max(1, SUNS.length));
    beamGlow = new THREE.InstancedMesh(unit, keep(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb347').multiplyScalar(0.9), toneMapped: false, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })), 10 * Math.max(1, SUNS.length));
    for (const b of [beamMesh, beamGlow]) { b.frustumCulled = false; b.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(b); }
    flare = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: keep(dotTex()), color: new THREE.Color('#fff1c4').multiplyScalar(2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    flare.scale.setScalar(1.6); group.add(flare);
  }
  const M4 = new THREE.Matrix4(); const Q4 = new THREE.Quaternion(); const S4 = new THREE.Vector3(); const P4 = new THREE.Vector3(); const UP = new THREE.Vector3(0, 1, 0);
  const DIR = new THREE.Vector3();
  function traceBeam(sun, lit) {
    const y = MI.y;
    let x = sun.p[0]; let z = sun.p[2];
    let dx = sun.dir[0]; let dz = sun.dir[1];
    const pts = [[x, z]];
    for (let step = 0; step < 9; step++) {
      // nearest mirror ahead on the line, nearest target ahead, nearest solid ahead
      let best = Infinity; let hitM = null;
      for (const m of mirrors) {
        const t = dx ? (m.p[0] - x) * dx : (m.p[2] - z) * dz;
        const off = dx ? Math.abs(m.p[2] - z) : Math.abs(m.p[0] - x);
        if (t > 0.05 && off < 0.3 && t < best) { best = t; hitM = m; }
      }
      DIR.set(dx, 0, dz);
      const h = W.raycast(P4.set(x + dx * 0.05, y, z + dz * 0.05), DIR, Math.min(60, best));
      const wallT = h ? h.dist + 0.05 : Infinity;
      for (const tg of targets) {
        const t = (tg.p[0] - x) * dx + (tg.p[2] - z) * dz;
        const off = Math.abs((tg.p[0] - x) * dz - (tg.p[2] - z) * dx);
        if (t > 0 && t < Math.min(best, wallT + 0.6) && off < tg.r && Math.abs(tg.p[1] - y) < 1.2) lit.add(tg.id);
      }
      if (wallT < best || !hitM) { const t = Math.min(wallT, 60); pts.push([x + dx * t, z + dz * t]); break; }
      x = hitM.p[0]; z = hitM.p[2];
      pts.push([x, z]);
      const s = hitM.s;
      const nx = s === 1 ? dz : -dz; const nz = s === 1 ? dx : -dx;
      dx = nx; dz = nz;
    }
    return pts;
  }
  function updMirrors(dt) {
    if (!MI) return;
    for (const m of mirrors) {
      const v = W.signal(m.id);
      if (m.prev === undefined) m.prev = v;
      if (v !== m.prev) { m.s = -m.s; tone(760, 0.07, 'triangle', 0.03); tone(980, 0.06, 'triangle', 0.02, 0, 0.06); }
      m.prev = v;
      const want = -m.s * Math.PI / 4;
      let d = want - m.rot; d = Math.atan2(Math.sin(d), Math.cos(d));
      m.rot += d * Math.min(1, dt * 8);
      m.look.pivot.rotation.y = m.rot;
    }
    const lit = new Set();
    beams = SUNS.map((sun) => traceBeam(sun, lit));
    beamPts = beams[0] || [];
    const res = { lit };
    let k = 0;
    for (const pts of beams) for (let i = 0; i + 1 < pts.length && k < beamMesh.instanceMatrix.count; i++) {
      const a = pts[i]; const b = pts[i + 1];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.01) continue;
      P4.set((a[0] + b[0]) / 2, MI.y, (a[1] + b[1]) / 2);
      Q4.setFromUnitVectors(UP, DIR.set((b[0] - a[0]) / L, 0, (b[1] - a[1]) / L));
      const fl = 1 + 0.08 * Math.sin(clock * 30 + i);
      M4.compose(P4, Q4, S4.set(0.07 * fl, L, 0.07 * fl)); beamMesh.setMatrixAt(k, M4);
      M4.compose(P4, Q4, S4.set(0.3 * fl, L, 0.3 * fl)); beamGlow.setMatrixAt(k, M4);
      k++;
    }
    beamMesh.count = beamGlow.count = k;
    beamMesh.instanceMatrix.needsUpdate = true; beamGlow.instanceMatrix.needsUpdate = true;
    const last = beams[0] || [[0, 0]];
    const end = last[last.length - 1];
    flare.position.set(end[0], MI.y, end[1]); flare.scale.setScalar(1.2 + 0.3 * Math.sin(clock * 20));
    for (const tg of targets) {
      const lit = res.lit.has(tg.id);
      if (lit !== tg.lit) {
        tg.lit = lit;
        try { W.setSignal(tg.id, lit); } catch { /* ignore */ }
        if (lit) {
          tone(880, 0.15, 'triangle', 0.05); tone(1320, 0.25, 'triangle', 0.05, 0, 0.12);
          try { fx.shockwave?.(V(tg.p), '#ffd27a', 2.2); } catch { /* ignore */ }
          once(`lit:${tg.id}`, T('The sunbeam hits the lock — it glows!', 'Солнечный луч попал в замок — он светится!'), 'good', 2600);
        }
      }
      tg.look.set(tg.lit, clock);
    }
    // the beam burns anyone but Brick
    for (const hh of heroes) {
      if (!hh.alive || hh.inv > 0) continue;
      const b = hh.body;
      if (MI.y < b.pos.y - 0.05 || MI.y > b.pos.y + b.height + 0.05) continue;
      let burnt = false;
      for (const pts of beams) for (let i = 0; i + 1 < pts.length && !burnt; i++) {
        const a = pts[i]; const c = pts[i + 1];
        const L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.01) continue;
        const ux = (c[0] - a[0]) / L; const uz = (c[1] - a[1]) / L;
        const px = b.pos.x - a[0]; const pz = b.pos.z - a[1];
        const u = px * ux + pz * uz; if (u < 0 || u > L) continue;
        const side = px * uz - pz * ux;
        if (Math.abs(side) > b.radius + 0.12) continue;
        burnt = true;
        if (b.heavy) { if (Math.random() < 0.25) { try { fx.sparkle?.(tmp.set(b.pos.x, MI.y, b.pos.z), '#ffd27a'); } catch { /* ignore */ } } once('beamB', T('Brick does not mind the sunbeam — stone keeps cool.', 'Брику солнечный луч нипочём — камень не нагревается.'), 'info', 3000); break; }
        once('beam', T('The sunbeam burns! Go round it, zap the mirrors from afar — or let Brick through.', 'Солнечный луч обжигает! Обойди его, поворачивай зеркала разрядом издалека — или пропусти Брика.'), 'bad', 3200);
        const s = side >= 0 ? 1 : -1;
        hurt(hh, 1, tmp.set(b.pos.x - uz * s, MI.y, b.pos.z + ux * s));
      }
    }
  }
  // the boss turns a mirror away whenever its window closes (def.mirrors.shuffleOn = boss id)
  let bossOpen = false;
  function updShuffle() {
    if (!MI || !MI.shuffleOn) return;
    let b = null; try { b = W.boss ? W.boss() : null; } catch { b = null; }
    const open = !!(b && b.open);
    if (bossOpen && !open && b && b.alive && b.phase === 1) {
      const m = mirrors[Math.floor(Math.random() * mirrors.length)];
      if (m) { try { W.setSwitch(m.id, !W.signal(m.id)); } catch { /* ignore */ } once('shuffle', T('He turned a mirror away! Turn it back.', 'Он повернул зеркало! Поверни его обратно.'), 'bad', 2600); }
    }
    bossOpen = open;
  }

  // ------------------------------------------------------------ sunbeams that never move (world lasers with sun: true)
  // The world runs them as lasers (they burn Vera and Pix, Brick walks through, crates and doors cut them short);
  // here they are drawn as shafts of sunlight instead of red beams.
  const sunLasers = (dbg.lasers || []).filter((L) => L.src && L.src.sun);
  let sunMesh = null; let sunGlow = null;
  if (sunLasers.length) {
    const unit = keep(new THREE.BoxGeometry(1, 1, 1));
    sunMesh = new THREE.InstancedMesh(unit, keep(new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff1c4').multiplyScalar(2.2), toneMapped: false, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })), sunLasers.length);
    sunGlow = new THREE.InstancedMesh(unit, keep(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb347').multiplyScalar(0.7), toneMapped: false, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false })), sunLasers.length);
    for (const m of [sunMesh, sunGlow]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); group.add(m); }
    for (const L of sunLasers) if (L.prop && L.prop.root) L.prop.root.visible = false;
  }
  function updSunLasers() {
    if (!sunMesh) return;
    let k = 0;
    for (const L of sunLasers) {
      if (!L.on || L.len < 0.05) continue;
      P4.set(L.fx + L.dx * L.len / 2, L.fy + L.dy * L.len / 2, L.fz + L.dz * L.len / 2);
      Q4.setFromUnitVectors(UP, DIR.set(L.dx, L.dy, L.dz));
      const fl = 1 + 0.1 * Math.sin(clock * 24 + k);
      M4.compose(P4, Q4, S4.set(0.06 * fl, L.len, 0.06 * fl)); sunMesh.setMatrixAt(k, M4);
      M4.compose(P4, Q4, S4.set(0.26 * fl, L.len, 0.26 * fl)); sunGlow.setMatrixAt(k, M4);
      k++;
    }
    sunMesh.count = sunGlow.count = k;
    sunMesh.instanceMatrix.needsUpdate = true; sunGlow.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------ sandstorm
  const SS = def.sandstorm || null;
  const DUST_COL = new THREE.Color(0.86, 0.66, 0.42);   // a Color: lerping the fog towards a Vector3 (tmp) made it NaN — a black screen
  const storm = SS ? { st: 'calm', t: SS.first ?? 6, k: 0, base: null, dir: SS.dir ?? 0, fog0: scene.fog ? scene.fog.density : 0, col0: scene.fog ? scene.fog.color.clone() : null } : null;
  let dust = null;
  if (storm) {
    const N = 900; const pos = new Float32Array(N * 3); const seed = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 40; pos[i * 3 + 1] = Math.random() * 10; pos[i * 3 + 2] = (Math.random() - 0.5) * 40; seed[i] = Math.random(); }
    const geo = keep(new THREE.BufferGeometry()); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = keep(new THREE.PointsMaterial({ map: keep(dotTex()), color: '#e9c48c', size: 0.35, transparent: true, opacity: 0, depthWrite: false, sizeAttenuation: true }));
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; group.add(pts);
    dust = { pts, geo, mat, pos, N, seed };
  }
  const sheltered = (b) => {
    DIR.set(-Math.sin(storm.dir), 0, -Math.cos(storm.dir));
    const h = W.raycast(P4.set(b.pos.x, b.pos.y + Math.min(0.7, b.height * 0.5), b.pos.z), DIR, 4.5);
    return !!h;
  };
  function updStorm(dt) {
    if (!storm) return;
    storm.t -= dt;
    const wind = ctx.wind;
    if (wind && storm.base === null) storm.base = wind.base;
    const allowed = !SS.when || on(SS.when);
    if (storm.st === 'calm' && storm.t <= 0 && !allowed) storm.t = 1;
    if (storm.st === 'calm' && storm.t <= 0) {
      storm.st = 'warn'; storm.t = 2.2;
      try { ctx.toast?.(T('Sandstorm coming — get behind a wall!', 'Идёт песчаная буря — прячься за стену!'), 'bad', 2400); } catch { /* ignore */ }
      tone(90, 1.6, 'sawtooth', 0.025, 160);
    } else if (storm.st === 'warn' && storm.t <= 0) { storm.st = 'gust'; storm.t = SS.last || 4.5; try { ctx.shake?.(0.25); } catch { /* ignore */ } }
    else if (storm.st === 'gust' && storm.t <= 0) { storm.st = 'calm'; const e = SS.every || [9, 14]; storm.t = e[0] + Math.random() * (e[1] - e[0]); }
    const want = storm.st === 'gust' ? 1 : storm.st === 'warn' ? 0.25 : 0;
    storm.k += (want - storm.k) * Math.min(1, dt * 1.8);
    if (wind) { wind.base = storm.base + storm.k * (SS.wind || 9); if (storm.k > 0.05) wind.dir = storm.dir; }
    if (scene.fog && storm.col0) { scene.fog.density = storm.fog0 * (1 + 2.2 * storm.k); scene.fog.color.copy(storm.col0).lerp(DUST_COL, storm.k * 0.6); }
    if (storm.st === 'gust') {
      const px = Math.sin(storm.dir); const pz = Math.cos(storm.dir);
      for (const hh of heroes) {
        if (!hh.alive) continue;
        const b = hh.body;
        if (sheltered(b)) continue;
        const k = (SS.push || 2.2) * (LIGHT[hh.id] ?? 1) * storm.k * (b.grounded ? 1 : 1.3);
        b.pos.x += px * k * dt; b.pos.z += pz * k * dt;
        if (hh.active) once('gust', T('The storm shoves you — Pix the most. Walls and pillars give shelter.', 'Буря толкает — Пикс сильнее всех. Стены и колонны защищают.'), 'info', 3000);
      }
    }
    if (dust) {
      const hh = heroes.find((x) => x.active) || heroes[0];
      const c = hh ? hh.body.pos : tmp.set(0, 0, 0);
      dust.mat.opacity = 0.75 * storm.k;
      dust.pts.visible = storm.k > 0.02;
      if (dust.pts.visible) {
        const vx = Math.sin(storm.dir) * 14; const vz = Math.cos(storm.dir) * 14;
        for (let i = 0; i < dust.N; i++) {
          let x = dust.pos[i * 3] + vx * dt * (0.6 + dust.seed[i]); let z = dust.pos[i * 3 + 2] + vz * dt * (0.6 + dust.seed[i]);
          let y = dust.pos[i * 3 + 1] + Math.sin(clock * 3 + i) * dt;
          if (x - c.x > 20) x -= 40; else if (x - c.x < -20) x += 40;
          if (z - c.z > 20) z -= 40; else if (z - c.z < -20) z += 40;
          if (y - c.y > 8) y -= 10; else if (y - c.y < -2) y += 10;
          dust.pos[i * 3] = x; dust.pos[i * 3 + 1] = y; dust.pos[i * 3 + 2] = z;
        }
        dust.geo.attributes.position.needsUpdate = true;
      }
    }
  }

  // ------------------------------------------------------------ the frame
  const api = {
    tides, lives, rails, trains, sands, mirrors, targets, storm,
    update(dt, t, mode, over) {
      clock = t;
      dt = Math.min(0.1, Math.max(0, dt || 0));
      try { dressing?.update(t); } catch { /* ignore */ }
      updTides(dt);
      updTrains(dt);
      updMirrors(dt);
      updSunLasers();
      if (mode !== 'play' || over) { for (const L of lives) L.arcs.update(clock, powered(L)); return; }
      updLive(dt);
      updRails(dt);
      updSands(dt);
      updShuffle();
      updStorm(dt);
    },
    state() {
      return {
        tides: tides.map((t) => ({ id: t.id, level: +t.level.toFixed(2), high: tideHigh(t), want: tideWant(t) })),
        live: lives.map((L) => powered(L)), trains: trains.map((x) => ({ x: +x.m.x.toFixed(1), z: +x.m.z.toFixed(1), speed: x.m.speed })),
        mirrors: mirrors.map((m) => ({ id: m.id, s: m.s })), targets: targets.map((x) => ({ id: x.id, lit: x.lit })), beams: beams.map((b) => b.map((p) => p.map((v) => +v.toFixed(1)))),
        storm: storm ? { st: storm.st, k: +storm.k.toFixed(2) } : null,
      };
    },
    dispose() {
      if (storm && scene.fog && storm.col0) { scene.fog.density = storm.fog0; scene.fog.color.copy(storm.col0); }
      if (storm && ctx.wind && storm.base !== null) ctx.wind.base = storm.base;
      for (const p of parts) { try { p.dispose(); } catch { /* ignore */ } }
      scene.remove(group);
      group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
      for (const x of own) { try { x.dispose(); } catch { /* ignore */ } }
    },
  };
  return api;
}

function dotTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 32;
  const c = cv.getContext('2d');
  const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(cv);
}
