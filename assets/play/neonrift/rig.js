// VERAQIS Play — NEON RIFT: the heroes built in Blender (see _dev/blender/heroes.py) — skinned meshes with
// a skeleton and one animation clip per action, loaded from heroes/<id>.glb.
//
// makeRigHero(id, makeFallback) returns a hero model with the same interface as models.js makeHero():
// { root, update(t, dt, s), id, radius, height, anchors: { hand, head }, dispose }. It starts with the
// procedural model and swaps in the Blender hero as soon as its file is parsed (they are fetched when this
// module loads, so normally before the level starts); if the file cannot be loaded the procedural hero stays.
//
// On top of the clips: cross-fades between actions, run speed matched to the ground speed, a gun-holding /
// aiming upper body blended over any locomotion, lean into acceleration and banking in turns, a forward flip
// on the double jump, a landing dip scaled by the fall, despawn / respawn, the hurt flash and the active ring.
import * as THREE from '../vendor/three.min.js';
import { rimify, HERO_SPEC, makeHeroRing } from './models.js';

const BASE = new URL('./heroes/', import.meta.url).href;
const IDS = ['vera', 'pix', 'brick'];
// each hero's file: a .glb, or a .gltf with its .bin and textures next to it (plain files: the CSP has no blob:)
const FILES = { vera: 'vera.gltf', pix: 'pix.glb', brick: 'brick.glb' };
const files = new Map();
export function heroFile(id, url) { FILES[id] = url; files.delete(id); }
function fetchHero(id) {
  if (!files.has(id)) {
    const url = new URL(FILES[id] || id + '.glb', BASE).href;
    const gltf = /\.gltf(\?|$)/.test(url);
    files.set(id, fetch(url).then((r) => (r.ok ? (gltf ? r.text() : r.arrayBuffer()) : null)).then((data) => (data ? { data, base: url.slice(0, url.lastIndexOf('/') + 1) } : null)).catch(() => null));
  }
  return files.get(id);
}
export function preloadHeroes(ids = IDS) { return Promise.all(ids.map(fetchHero)); }
// HUD portraits rendered from the Blender heroes (only while those are in use)
const PORTRAITS = { vera: '/assets/play/neonrift/heroes/vera_face.jpg' };
export function rigPortrait(id) { return off ? null : PORTRAITS[id] || null; }
// the Blender heroes are opt-in for now (?heroes=new): the game ships with the hand-built ones until the
// final character models are in
let off = true;
try { const q = new URLSearchParams(location.search); off = q.get('heroes') !== 'new' || q.has('classic'); } catch { off = true; }
if (!off) preloadHeroes();

const RIM = { vera: ['#b48cff', 0.55], pix: ['#3ee9ff', 0.45], brick: ['#ffbe3d', 0.4] };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const approach = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
// bones whose pose the aim / zap / guard overlay replaces (upper body only)
const AIM_BONES = ['spine', 'chest', 'neck', 'head', 'upper_armR', 'forearmR', 'handR', 'upper_armL', 'forearmL', 'handL'];
const ONCE = new Set(['jump', 'land', 'jumpS', 'landS', 'hurt', 'dead', 'kick', 'roll']);
// per rigged hero: metres one cycle of its run and walk clips covers; real = motion capture on a realistic body
const RIG_SPEC = { vera: { stride: 3.05, walk: 1.49, real: true } };
// secondary motion: chains of bones that lag behind the body and stream in the wind
// k: stiffness toward the animated pose, damp, g: gravity, wind: how much the wind pushes it
const CHAINS = [
  { names: ['tail1', 'tail2', 'tail3', 'tail4'], k: 70, damp: 7, g: 1.5, wind: 2.2 },
  { names: ['earL'], k: 160, damp: 12, g: 0, wind: 1.5 },
  { names: ['earR'], k: 160, damp: 12, g: 0, wind: 1.5 },
  { names: ['sash1L', 'sash2L', 'sash3L'], k: 26, damp: 4.5, g: 8, wind: 2.6 },
  { names: ['sash1R', 'sash2R', 'sash3R'], k: 26, damp: 4.5, g: 8, wind: 2.6 },
  { names: ['scarf1', 'scarf2'], k: 20, damp: 3.5, g: 6, wind: 3.2 },
  { names: ['pony1', 'pony2', 'pony3', 'pony4', 'pony5'], k: 90, damp: 3.2, g: 26, wind: 2.0 },
];

// dev: try a hero's clip metrics without editing this file (the viewer's ?spec=id:stride=3,walk=1.5,real=1)
export function rigSpec(id, o) { RIG_SPEC[id] = { ...(RIG_SPEC[id] || {}), ...o }; }

export function makeRigHero(id, makeFallback) {
  const spec = { ...(HERO_SPEC[id] || HERO_SPEC.vera), ...(RIG_SPEC[id] || {}) };
  const fallback = makeFallback(id);
  const root = new THREE.Group();
  root.name = 'rig-' + id;
  root.add(fallback.root);
  const anchors = { hand: fallback.anchors && fallback.anchors.hand, head: fallback.anchors && fallback.anchors.head };
  const model = {
    root, id, radius: fallback.radius, height: fallback.height, anchors, rig: null,
    update: (t, dt, s) => fallback.update(t, dt, s),
    // the contacts of its feet this frame (motion.js), for the footsteps and the dust
    get steps() { return built ? built.steps : fallback.steps; }, get nSteps() { return built ? built.nSteps : fallback.nSteps; },
    dispose() { disposed = true; try { fallback.dispose(); } catch { /* ignore */ } if (built) built.dispose(); root.removeFromParent(); },
  };
  let disposed = false;
  let built = null;
  if (off) return model;
  fetchHero(id).then((file) => {
    if (!file || disposed) return;
    const loader = new THREE.GLTFLoader();
    loader.parse(file.data, file.base, (gltf) => {
      if (disposed) return;
      try {
        built = build(id, spec, gltf, root);
        root.remove(fallback.root);
        try { fallback.dispose(); } catch { /* ignore */ }
        anchors.hand = built.hand; anchors.head = built.head;
        model.update = built.update;
        model.rig = built;
      } catch (err) { console.warn('Neon Rift: hero model', id, err); }
    }, (err) => console.warn('Neon Rift: hero model', id, err));
  });
  return model;
}

function build(id, spec, gltf, root) {
  const tilt = new THREE.Group();            // lean / bank / landing dip, pivots at the feet
  const spin = new THREE.Group();            // the double-jump flip, pivots at the middle of the body
  const body = new THREE.Group();
  root.add(tilt); tilt.add(spin); spin.add(body);
  spin.position.y = spec.cy; body.position.y = -spec.cy;
  const scene = gltf.scene;
  body.add(scene);
  const flash = { value: new THREE.Color(0, 0, 0) };
  const [rimHex, rimK] = RIM[id] || RIM.vera;
  const mats = [];
  scene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
    const list = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of list) {
      if (mats.includes(m)) continue;
      mats.push(m);
      if (m.transparent) { m.depthWrite = false; continue; }
      if (m.emissiveIntensity > 1.5) continue;           // glowing parts stay as they are
      m.envMapIntensity = 1.0;
      rimify(m, rimHex, rimK, 2.6, flash);
    }
  });
  const bones = {};
  scene.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  // where the gun sits and where Vera's zap leaves from: just inside the right hand
  const hand = new THREE.Object3D();
  (bones.handR || scene).add(hand);
  hand.position.set(0, (bones.handR ? 0.05 : 0.7) * (id === 'brick' ? 2.2 : id === 'pix' ? 0.6 : 1), 0);
  const head = new THREE.Object3D();
  (bones.head || scene).add(head);
  head.position.set(0, id === 'pix' ? 0.08 : 0.12, 0);

  const mixer = new THREE.AnimationMixer(scene);
  const clips = {};
  for (const c of gltf.animations) clips[c.name] = c;
  const acts = {};
  for (const name in clips) {
    const a = mixer.clipAction(clips[name]);
    if (ONCE.has(name) || name === 'tuck') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    acts[name] = a;
  }
  // static poses for the upper-body overlay, read from the first key of the 'aim' and 'zap' clips
  const pose = (name) => {
    const out = {};
    const c = clips[name];
    if (!c) return out;
    for (const tr of c.tracks) {
      const [bn, prop] = tr.name.split('.');
      if (prop !== 'quaternion' || !AIM_BONES.includes(bn)) continue;
      out[bn] = new THREE.Quaternion().fromArray(tr.values, 0);
    }
    return out;
  };
  const AIM = pose('aim');
  const ZAP = pose('zap');
  const GUARD = pose('guard');
  const runDur = clips.run ? clips.run.duration : 0.667;
  const walkDur = clips.walk ? clips.walk.duration : 1;
  const real = !!spec.real;      // motion capture on a realistic body: no cartoon squash, the clips carry the weight
  // spring chains: per bone a simulated tail point (world), its velocity, and the bone's length
  scene.updateMatrixWorld(true);
  const springs = [];
  for (const C of CHAINS) {
    const list = C.names.map((n) => bones[n]).filter(Boolean);
    if (!list.length) continue;
    const lens = list.map((b, j) => {
      const next = list[j + 1] || b.children.find((c) => c.isBone);
      if (next) return b.getWorldPosition(new THREE.Vector3()).distanceTo(next.getWorldPosition(new THREE.Vector3()));
      return 0;
    });
    for (let j = 0; j < lens.length; j++) if (!lens[j]) lens[j] = (lens[j - 1] || 0.1) * 0.8;
    springs.push({ ...C, bones: list, lens, X: list.map(() => new THREE.Vector3()), Vv: list.map(() => new THREE.Vector3()), init: false });
  }
  const sp = { h: new THREE.Vector3(), ta: new THREE.Vector3(), f: new THREE.Vector3(), d0: new THREE.Vector3(), d1: new THREE.Vector3(),
    q: new THREE.Quaternion(), wq: new THREE.Quaternion(), pq: new THREE.Quaternion(), last: new THREE.Vector3(), lastOk: false };
  function stepSprings(dt, wind) {
    if (!springs.length || dt <= 0) return;
    root.updateMatrixWorld(true);
    root.getWorldPosition(sp.f);
    const jump = sp.lastOk && sp.f.distanceTo(sp.last) > 3;
    sp.last.copy(sp.f); sp.lastOk = true;
    const wx = wind ? wind.x || 0 : 0; const wz = wind ? wind.z || 0 : 0;
    // a little flutter on top of the gusts
    const fl = 1 + 0.25 * Math.sin(performance.now() * 0.011) * Math.sin(performance.now() * 0.0037);
    for (const c of springs) {
      for (let j = 0; j < c.bones.length; j++) {
        const b = c.bones[j];
        b.getWorldPosition(sp.h);
        sp.ta.set(0, c.lens[j], 0).applyMatrix4(b.matrixWorld);
        const X = c.X[j]; const V = c.Vv[j];
        if (!c.init || jump) { X.copy(sp.ta); V.set(0, 0, 0); continue; }
        sp.f.copy(sp.ta).sub(X).multiplyScalar(c.k);
        sp.f.x += wx * c.wind * fl; sp.f.z += wz * c.wind * fl; sp.f.y -= c.g;
        V.addScaledVector(sp.f, dt).multiplyScalar(Math.exp(-c.damp * dt));
        X.addScaledVector(V, dt);
        // keep the bone's length, and never bend more than ~70° from the animated pose
        sp.d0.copy(sp.ta).sub(sp.h).normalize();
        sp.d1.copy(X).sub(sp.h).normalize();
        if (sp.d0.dot(sp.d1) < 0.34) { sp.d1.lerp(sp.d0, 0.5).normalize(); }
        X.copy(sp.h).addScaledVector(sp.d1, c.lens[j]);
        sp.q.setFromUnitVectors(sp.d0, sp.d1);
        b.getWorldQuaternion(sp.wq);
        b.parent.getWorldQuaternion(sp.pq);
        b.quaternion.copy(sp.pq.invert().multiply(sp.q).multiply(sp.wq));
        b.updateMatrixWorld(true);
      }
      c.init = true;
    }
  }
  const { mesh: ring, mat: ringMat } = makeHeroRing(id);
  root.add(ring);

  const d = {
    cur: null, curName: '', act: '', actT: 0, grounded: true, minVy: 0, landT: 9, landK: 0, aimW: 0, zapW: 0, guardW: 0,
    px: 0, pz: 0, vx: 0, vz: 0, ax: 0, az: 0, yaw: 0, yawRate: 0, bank: 0, lean: 0, ready: false,
    flipT: 9, deadT: 9, spawnT: 9, hurtT: 9, activeK: 0, dip: 0, dipV: 0,
  };
  function play(name, fade = 0.18) {
    if (!acts[name]) name = name === 'glide' || name === 'pound' ? 'fall' : 'idle';
    if (d.curName === name && !ONCE.has(name)) return;
    const next = acts[name];
    next.reset();
    next.setEffectiveTimeScale(1);
    next.setEffectiveWeight(1);
    next.play();
    if (d.cur && d.cur !== next) d.cur.crossFadeTo(next, fade, false);
    d.cur = next; d.curName = name;
  }
  play('idle', 0);
  const qa = new THREE.Quaternion();

  function update(t, dt, s) {
    dt = Math.min(dt, 0.1);
    const act = typeof s.action === 'string' ? s.action : 'idle';
    const g = s.grounded !== false;
    const vy = +s.vy || 0;
    const speed = Math.max(0, +s.speed || 0);
    if (act !== d.act) {
      if (act === 'double') d.flipT = 0;
      else if (act === 'hurt') d.hurtT = 0;
      else if (act === 'dead') d.deadT = 0;
      if (d.act === 'dead') d.spawnT = 0;
      d.act = act; d.actT = 0;
    } else d.actT += dt;
    d.flipT += dt; d.deadT += dt; d.spawnT += dt; d.hurtT += dt; d.landT += dt;
    // landing: a dip and the land clip, harder the faster the fall
    if (g && !d.grounded) {
      const k = clamp(-d.minVy / 16);
      d.dipV -= 0.6 + 2.6 * k;
      d.landK = k; d.landT = 0;
    }
    if (g) d.minVy = 0; else if (vy < d.minVy) d.minVy = vy;
    d.grounded = g;

    // which clip
    let want = 'idle';
    if (act === 'dead') want = 'dead';
    else if (act === 'cheer') want = 'cheer';
    else if (act === 'hurt') want = 'hurt';
    else if (act === 'glide') want = 'glide';
    else if (act === 'dash') want = 'dash';
    else if (act === 'kick' || act === 'roll' || act === 'slide') want = act;
    else if (act === 'pound') want = g ? 'land' : 'pound';
    else if (act === 'double') want = 'tuck';
    else if (act === 'jump') want = d.curName === 'jumpS' || (d.curName !== 'jump' && acts.jumpS && speed < 1.5) ? 'jumpS' : 'jump';
    else if (act === 'fall') want = (d.curName === 'jump' || d.curName === 'jumpS') && d.actT < 0.12 ? d.curName : 'fall';
    else if (act === 'push') want = 'push';
    else if (act === 'run') want = 'run';
    else if (act === 'zap') want = !g ? 'fall' : speed > 0.5 ? 'run' : 'idle';
    // a motion-captured hero walks below a jog (its run clip slowed down would float)
    if (want === 'run' && acts.walk && spec.walk) {
      const lim = spec.walk / walkDur * 1.55;
      if (speed < (d.curName === 'walk' ? lim * 1.12 : lim)) want = 'walk';
    }
    if ((want === 'idle' || want === 'run' || want === 'walk') && d.landT < (real ? 0.3 : 0.22) && d.landK > 0.25) {
      want = d.curName === 'landS' || (d.curName !== 'land' && acts.landS && speed < 1.5) ? 'landS' : 'land';
    }
    if (want !== d.curName) play(want, want === 'roll' ? 0.06 : want === 'kick' ? 0.08 : want === 'slide' ? 0.1 : want === 'dead' || want === 'hurt' ? 0.08 : want === 'land' || want === 'landS' ? (real ? 0.1 : 0.06) : want === 'jump' || want === 'jumpS' ? 0.08 : want === 'run' && d.curName === 'walk' ? 0.3 : 0.2);
    if (d.curName === 'run') d.cur.setEffectiveTimeScale(real ? clamp(speed / spec.stride * runDur, 0.8, 1.3) : clamp(speed / spec.stride * runDur, 0.55, 2.6));
    else if (d.curName === 'walk') d.cur.setEffectiveTimeScale(clamp(speed / spec.walk * walkDur, 0.5, 1.6));
    else if (d.curName === 'push') d.cur.setEffectiveTimeScale(clamp(speed * 0.9, 0.4, 1.4));
    mixer.update(dt);

    // gun held / zap: the upper body takes the aiming pose over whatever the legs do
    const busy = want === 'dead' || want === 'hurt' || want === 'cheer' || want === 'glide' || want === 'tuck' || want === 'pound' || want === 'dash'
      || want === 'kick' || want === 'roll' || want === 'slide';
    d.aimW = approach(d.aimW, s.gun && !busy ? (s.firing ? 1 : 0.8) : 0, 12, dt);
    d.zapW = approach(d.zapW, act === 'zap' && !s.gun ? 1 : 0, 18, dt);
    if (d.aimW > 0.01) for (const bn in AIM) if (bones[bn]) bones[bn].quaternion.slerp(AIM[bn], d.aimW);
    if (d.zapW > 0.01) for (const bn in ZAP) if (bones[bn]) bones[bn].quaternion.slerp(ZAP[bn], d.zapW);
    // guard: fists up in front of the face over whatever the legs do
    d.guardW = approach(d.guardW, s.guard && !busy && !s.gun ? 1 : 0, 16, dt);
    if (d.guardW > 0.01) for (const bn in GUARD) if (bones[bn]) bones[bn].quaternion.slerp(GUARD[bn], d.guardW);

    // measured motion: lean into acceleration, bank into turns
    root.updateWorldMatrix(true, false);
    const el = root.matrixWorld.elements;
    const px = el[12]; const pz = el[14];
    const yaw = root.rotation.y || 0;
    if (!d.ready || dt <= 0 || Math.abs(px - d.px) + Math.abs(pz - d.pz) > 4) { d.vx = d.vz = d.ax = d.az = 0; d.yaw = yaw; d.ready = true; }
    else {
      const nvx = approach(d.vx, (px - d.px) / dt, 18, dt); const nvz = approach(d.vz, (pz - d.pz) / dt, 18, dt);
      d.ax = approach(d.ax, clamp((nvx - d.vx) / dt, -60, 60), 10, dt); d.az = approach(d.az, clamp((nvz - d.vz) / dt, -60, 60), 10, dt);
      d.vx = nvx; d.vz = nvz;
    }
    d.px = px; d.pz = pz;
    const sy = Math.sin(yaw); const cy = Math.cos(yaw);
    const accF = d.ax * sy + d.az * cy;
    const dyaw = wrap(yaw - d.yaw); d.yaw = yaw;
    d.yawRate = approach(d.yawRate, dt > 0 ? clamp(dyaw / dt, -10, 10) : 0, 8, dt);
    d.bank = approach(d.bank, g ? clamp(-d.yawRate * speed * 0.022, -0.3, 0.3) : 0, 7, dt);
    d.lean = approach(d.lean, g ? clamp(accF * 0.006, -0.12, 0.14) : 0, 8, dt);
    // landing dip: a damped spring on the height
    d.dipV += (-d.dip * 140 - d.dipV * 13) * dt;
    d.dip += d.dipV * dt;
    tilt.rotation.set(d.lean, 0, d.bank);
    const sq = real ? 1 : clamp(1 + d.dip * 0.08, 0.86, 1.06);
    tilt.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    // double jump: one forward flip
    spin.rotation.x = d.flipT < 0.46 ? sstep(0, 0.46, d.flipT) * Math.PI * 2 : 0;
    // despawn on death, pop back in on respawn
    let vis = 1;
    if (act === 'dead') vis = 1 - sstep(1.1, 1.5, d.deadT);
    else if (d.spawnT < 0.45) { const k = clamp(d.spawnT / 0.42); vis = 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2); }
    body.scale.setScalar(Math.max(0.001, vis));
    body.visible = vis > 0.01 && !(s.blink && (t * 14) % 1 < 0.38);
    try { stepSprings(dt, s.wind); } catch { /* ignore */ }
    // flash: red on a hit, white on dying and respawning
    let r = 0; let gg = 0; let b = 0;
    if (d.hurtT < 0.45) { const k = (1 - d.hurtT / 0.45) * (0.5 + 0.5 * Math.cos(d.hurtT * 48)); r += 0.75 * k; gg += 0.12 * k; b += 0.2 * k; }
    if (act === 'dead') { const k = sstep(0.7, 1.3, d.deadT); r += 0.9 * k; gg += 0.8 * k; b += 1.2 * k; }
    if (d.spawnT < 0.5) { const k = 1 - d.spawnT / 0.5; r += 0.7 * k; gg += 0.7 * k; b += 1.0 * k; }
    flash.value.setRGB(r, gg, b);
    // the ring under the active hero
    d.activeK = approach(d.activeK, s.active ? 1 : 0, 6, dt);
    const ra = d.activeK * (g ? 0.8 : 0.2) * (0.85 + 0.15 * Math.sin(t * 3.2)) * Math.min(1, vis * 2);
    ringMat.opacity = ra; ring.visible = ra > 0.01; ring.rotation.y = t * 0.7;
  }
  return {
    update, hand, head, bones, mixer, acts,
    get clip() { return d.curName; },
    dispose() {
      mixer.stopAllAction();
      scene.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); const l = Array.isArray(o.material) ? o.material : [o.material]; for (const m of l) m.dispose(); } });
      ringMat.dispose();
      tilt.removeFromParent();
      ring.removeFromParent();
    },
  };
}
