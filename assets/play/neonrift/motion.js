// VERAQIS Play — NEON RIFT: how bodies move (motion.js).
// Pure maths, no three.js and no DOM, so Node can test it (tools: motion_test.mjs). models.js turns the numbers
// into poses; nothing in here ever moves a hero in the game's world — it only decides how the movement looks.
//   springTo  — a damped spring solved exactly, so it is stable at any frame time
//   ik2       — two-bone legs and arms: hip / knee angles for a foot at a given place
//   Gait      — feet: a step cycle driven by the distance covered; a foot on the ground is locked to the ground
//               (and rides on it), a foot in the air flies to where the body will be when it lands
//   Mover     — the body over the feet: weight, leaning into acceleration, banking by v²/r, landing on bent legs
//   Rope      — tails and antennas: points that trail behind with inertia, drag, wind and gravity
//   Ragdoll   — a limp body: particles, bones, joint limits, contact with the level
//   Tumble    — a dead drone or beetle: thrown, spinning, bouncing and rolling to rest
const TAU = Math.PI * 2;
export const G = 26;                      // the game's gravity (m/s²)
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const sstep = (a, b, v) => { const x = clamp((v - a) / (b - a)); return x * x * (3 - 2 * x); };
const wrap = (a) => a - TAU * Math.floor((a + Math.PI) / TAU);
const near = (cur, to, rate, dt) => cur + (to - cur) * (1 - Math.exp(-rate * dt));

// ---------- the level under the bodies: game.js hands over a ray function, models only ask ----------
// cast(x, y, z, dx, dy, dz, len) → distance or -1; the normal of the surface is left in N
export const N = { x: 0, y: 1, z: 0 };
export const env = { cast: null, calm: false, t: 0 };
const cast = (x, y, z, dx, dy, dz, len) => (env.cast ? env.cast(x, y, z, dx, dy, dz, len) : -1);
// height of the ground at (x, z), looked for between y + up and y - down; NaN when there is none
export function groundAt(x, y, z, up = 0.55, down = 0.75) {
  const t = cast(x, y + up, z, 0, -1, 0, up + down);
  return t >= 0 ? y + up - t : NaN;
}
// pushes with a direction (shots, blasts, slams): a model that is hit looks up what hit it
const PUSH = [0, 1, 2, 3, 4, 5].map(() => ({ x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, k: 0, r: 0, t: -9 }));
let pushI = 0;
export function push(x, y, z, dx, dy, dz, k, r = 0) {
  const p = PUSH[pushI = (pushI + 1) % PUSH.length];
  p.x = x; p.y = y; p.z = z; p.dx = dx; p.dy = dy; p.dz = dz; p.k = k; p.r = r; p.t = env.t;
}
// the newest push that reached (x, y, z): out.x/y/z = its velocity kick (m/s for a body of 1 mass unit), or null
const OUT = { x: 0, y: 0, z: 0 };
export function pushedAt(x, y, z, within = 2.2) {
  let best = null;
  for (const p of PUSH) if (env.t - p.t < 0.3 && (!best || p.t >= best.t) && Math.hypot(p.x - x, p.y - y, p.z - z) < Math.max(within, p.r + 1)) best = p;
  if (!best) return null;
  if (best.r > 0) {                       // a blast pushes outward from its centre, less with distance
    const dx = x - best.x; const dy = y - best.y + 0.4; const dz = z - best.z; const d = Math.hypot(dx, dy, dz) || 1;
    const k = best.k * clamp(1.2 - d / (best.r + 1), 0.25, 1) / d;
    OUT.x = dx * k; OUT.y = dy * k; OUT.z = dz * k;
  } else { OUT.x = best.dx * best.k; OUT.y = best.dy * best.k; OUT.z = best.dz * best.k; }
  return OUT;
}

// ---------- springs ----------
export function spring(x = 0) { return { x, v: 0 }; }
// one exact step toward `to`: w = stiffness (rad/s), z = damping ratio (1 = critical, below = overshoots a little)
export function springTo(s, to, w, z, dt) {
  const y = s.x - to; const v = s.v;
  if (z > 0.999) {
    const e = Math.exp(-w * dt); const c = v + w * y;
    s.x = to + (y + c * dt) * e; s.v = (v - w * c * dt) * e;
  } else {
    const wd = w * Math.sqrt(1 - z * z); const e = Math.exp(-z * w * dt); const c = Math.cos(wd * dt); const n = Math.sin(wd * dt) / wd;
    s.x = to + e * (y * c + (v + z * w * y) * n); s.v = e * (v * c - (z * w * v + w * w * y) * n);
  }
  return s.x;
}
// a value that may not pass ±m but gets there softly
export const soft = (x, m) => m * Math.tanh(x / m);

// ---------- two-bone IK ----------
// Target (x, y, z) from the hip, in the space the hip turns in (y up, z forward); bones a and b. Result for
// hip.rotation = (g, 0, gz) and knee.rotation.x = k; bend = 1: a knee (folds back), -1: an elbow (folds forward).
// A target out of reach is pulled onto the reach: bones never stretch; `far` says by how much it was pulled.
export function ik2(o, x, y, z, a, b, bend = 1) {
  let d = Math.sqrt(x * x + y * y + z * z);
  const max = (a + b) * 0.9995; const min = Math.max(Math.abs(a - b) * 1.02, (a + b) * 0.38);
  if (!(d > 1e-6)) { x = 0; y = -min; z = 0; d = min; }
  const f = d > max ? max / d : d < min ? min / d : 1;
  o.far = f < 1 ? d - max : 0;
  x *= f; y *= f; z *= f; d *= f;
  const k = Math.acos(clamp((d * d - a * a - b * b) / (2 * a * b), -1, 1)) * bend;
  const Y = a + b * Math.cos(k); const Z = b * Math.sin(k);
  const gz = Math.asin(clamp(x / (Y > 1e-3 ? Y : 1e-3), -0.95, 0.95));
  o.k = k; o.gz = gz; o.g = wrap(Math.atan2(-z, -y) - Math.atan2(Z, Y * Math.cos(gz)));
  return o;
}
// where that puts the foot (the test's check, and the free pose of a leg in the air)
export function fk2(o, g, gz, k, a, b) {
  const Y = a + b * Math.cos(k); const Z = b * Math.sin(k); const Yc = Y * Math.cos(gz);
  o.x = Y * Math.sin(gz); o.y = -Yc * Math.cos(g) + Z * Math.sin(g); o.z = -Yc * Math.sin(g) - Z * Math.cos(g);
  return o;
}

// ---------- feet ----------
// cfg: legs [[x, z, phase], …] resting places in the body's frame and phase offsets; stride(v) metres per cycle;
// travel: how far the body passes over a planted foot; lift(v) height of a step; slack: how far a standing foot may
// be from its place before it steps; stepT: seconds of such a step; reach: planted feet further away let go
export class Gait {
  constructor(cfg) {
    this.cfg = cfg; this.n = cfg.legs.length; this.ph = 0; this.moving = false; this.duty = 0.5; this.stride = 1; this.ok = false;
    this.off = cfg.legs.map((l) => l[2]); this.offTo = this.off.slice();
    this.legs = cfg.legs.map(() => ({ x: 0, y: 0, z: 0, yaw: 0, roll: 0, sw: -1, rem: 0, go: 0, held: false, fx: 0, fy: 0, fz: 0, fyaw: 0, ty: 0, dur: 0, hold: 0, vy: 0 }));
    this.hits = 0;                                   // contacts made this step …
    this.hit = cfg.legs.map(() => ({ leg: 0, x: 0, y: 0, z: 0, v: 0 }));   // … and where, how hard
  }
  use(cfg, offs) { this.cfg = cfg; this.offTo = offs; }
  // all feet at their places (a respawn, a teleport, a landing)
  place(b, lead = 0) {
    const s = Math.sin(b.yaw); const c = Math.cos(b.yaw);
    for (let i = 0; i < this.n; i++) {
      const L = this.legs[i]; const [ox, oz] = this.cfg.legs[i];
      L.x = b.x + ox * c + oz * s + b.vx * lead; L.z = b.z - ox * s + oz * c + b.vz * lead;
      const g = groundAt(L.x, b.y, L.z); L.y = Number.isFinite(g) ? g : b.y;
      L.yaw = b.yaw; L.sw = -1; L.roll = 0; L.held = true; L.hold = 0;
    }
    this.ok = true;
  }
  land(i, v) { const h = this.hit[this.hits++]; const L = this.legs[i]; h.leg = i; h.x = L.x; h.y = L.y; h.z = L.z; h.v = v; }
  lift(L, f) { L.sw = 0; L.rem = 1 - f; L.go = 0; L.fx = L.x; L.fy = L.y; L.fz = L.z; L.fyaw = L.yaw; L.held = false; L.hold = 0; }
  // a step is measured in the cycle: rem = how much of it is left until the foot lands, go = how much has passed
  // b: { x, y, z, yaw, vx, vz (over the ground), dx, dy, dz (the ground's own movement this frame) }, n = legs in use
  update(dt, b, n = this.n) {
    this.hits = 0;
    if (!this.ok) this.place(b);
    const cfg = this.cfg; const v = Math.hypot(b.vx, b.vz); const s = Math.sin(b.yaw); const c = Math.cos(b.yaw);
    const was = this.moving;
    this.moving = v > (was ? 0.35 : 0.6);
    const S = this.stride = cfg.stride(v); const D = this.duty = clamp(cfg.travel / S, 0.1, 0.64);
    for (let i = 0; i < this.n; i++) { // feet on a moving platform go with it
      const L = this.legs[i];
      if (b.dx || b.dy || b.dz) { L.x += b.dx; L.y += b.dy; L.z += b.dz; L.fx += b.dx; L.fy += b.dy; L.fz += b.dz; L.ty += b.dy; }
      const d = wrap((this.offTo[i] - this.off[i]) * TAU) / TAU;
      this.off[i] += clamp(d, -3 * dt, 3 * dt);
    }
    if (this.moving) {
      if (!was) { // set off with the foot that is further behind
        let bi = 0; let bd = Infinity;
        for (let i = 0; i < Math.min(2, n); i++) { const L = this.legs[i]; const d = ((L.x - b.x) * b.vx + (L.z - b.z) * b.vz) / v; if (d < bd - 0.01) { bd = d; bi = i; } }
        this.ph = D - this.off[bi] + 1e-4;
        for (let i = 0; i < this.n; i++) { const L = this.legs[i]; L.held = i !== bi; if (L.sw >= 0) { let f = this.ph + this.off[i]; f -= Math.floor(f); L.dur = 0; L.rem = Math.max(0.12, 1 - f); L.go = L.sw * L.rem; } }
      }
      this.ph += v * dt / S;
      this.ph -= Math.floor(this.ph);
    }
    const dph = this.moving ? v * dt / S : 0;
    for (let i = 0; i < n; i++) {
      const L = this.legs[i]; const [ox, oz] = cfg.legs[i];
      const rx = b.x + ox * c + oz * s; const rz = b.z - ox * s + oz * c;      // the foot's place under the body now
      let f = this.ph + this.off[i]; f -= Math.floor(f);
      if (this.moving) {
        const gone = Math.hypot(L.x - rx, L.z - rz) > cfg.reach;
        if (L.sw < 0) {
          if (f < D) L.held = false;
          if ((f >= D && !L.held) || (gone && f >= D * 0.5) || (gone && L.held)) this.lift(L, Math.min(f, 0.88));
        }
        if (L.sw >= 0) {
          L.go += dph; L.sw = Math.max(L.sw, clamp(L.go / L.rem));
          const left = Math.max(0, L.rem - L.go) * S / v;                      // seconds until it lands …
          const lead = left + D * S / v * 0.5;                                 // … half a stance ahead of the body
          const tx = rx + b.vx * lead; const tz = rz + b.vz * lead;
          this.fly(L, L.sw, tx, tz, b, lerp(1, 0.45, clamp(v / 6)), cfg.lift(v), v);
          const u1 = L.sw; const k = cfg.toe * clamp(v / 2.5, 0.25, 1);
          L.roll = near(L.roll, k * (1 - sstep(0, 0.55, u1)) + 0.25 * k * Math.sin(Math.PI * u1) - cfg.heel * sstep(0.6, 1, u1), 45, dt);
          if (L.sw >= 1) { L.sw = -1; L.y = L.ty; L.hold = 0; L.held = f >= D; this.land(i, 0.35 + 0.16 * v); }
        } else {
          const p = L.held ? 0 : f / D; const k = clamp(v / 2.5, 0.25, 1);
          L.roll = near(L.roll, p < 0.2 ? -cfg.heel * (1 - p / 0.2) : p > 0.5 ? cfg.toe * k * ((p - 0.5) * 2) ** 1.5 : 0, 45, dt);
        }
      } else {
        // standing: a foot that is out of place steps back under the body, one at a time (a pair is i ^ 1)
        if (L.sw < 0) {
          L.hold += dt;
          const e = Math.hypot(L.x - rx, L.z - rz); const o = this.legs[i ^ 1];
          const oe = o ? Math.hypot(o.x - b.x - this.cfg.legs[i ^ 1][0] * c, o.z - b.z + this.cfg.legs[i ^ 1][0] * s) : 0;
          if ((e > cfg.slack || Math.abs(wrap(b.yaw - L.yaw)) > 0.55) && (!o || o.sw < 0 || o.sw > 0.85) && (e >= oe - 0.02 || e > cfg.reach)) { this.lift(L, 0); L.dur = cfg.stepT; }
          L.roll = near(L.roll, 0, 18, dt);
        }
        if (L.sw >= 0) {
          if (!(L.dur > 0)) { L.dur = cfg.stepT * 0.6; L.fx = L.x; L.fy = L.y; L.fz = L.z; L.fyaw = L.yaw; L.sw = 0; }
          L.sw = Math.min(1, L.sw + dt / L.dur);
          this.fly(L, L.sw, rx, rz, b, 1, cfg.lift(0.8), 0);
          L.roll = near(L.roll, 0.3 * Math.sin(Math.PI * L.sw), 30, dt);
          if (L.sw >= 1) { L.sw = -1; L.y = L.ty; L.dur = 0; this.land(i, 0.3); }
        }
      }
    }
    return this;
  }
  // a foot in the air: from where it left to (tx, tz); it leaves and lands without skidding, clears steps
  fly(L, u, tx, tz, b, ez, lift, v) {
    let g = groundAt(tx, b.y, tz);
    if (!Number.isFinite(g)) { // no floor there: a shorter step, or level with the body
      const hx = lerp(b.x, tx, 0.5); const hz = lerp(b.z, tz, 0.5); g = groundAt(hx, b.y, hz);
      if (Number.isFinite(g) && v < 1) { tx = hx; tz = hz; } else g = b.y;
    }
    L.ty = g;
    const e = lerp(u, u * u * (3 - 2 * u), lerp(ez, 1, sstep(0.55, 1, u))); const up = Math.sin(Math.PI * u ** 0.8) ** 0.8;
    L.x = lerp(L.fx, tx, e); L.z = lerp(L.fz, tz, e);
    const y = lerp(L.fy, g, sstep(0, g > L.fy ? 0.55 : 1, u)) + (lift + 0.35 * Math.abs(g - L.fy)) * up;
    const here = groundAt(L.x, Math.max(b.y, y), L.z);      // the edge of a step under its way
    L.y = Math.max(y, Number.isFinite(here) ? here : Math.min(L.fy, g));
    L.yaw = L.fyaw + wrap(b.yaw - L.fyaw) * sstep(0.1, 0.8, u);
  }
}
// the ankle of a foot that rolls over its toe (roll > 0) or its heel: p = the planted point, out = the ankle
export function ankle(o, L, sole, toe, heel) {
  const r = L.roll; const a = r >= 0 ? toe : -heel;       // the point that stays on the ground, ahead of the ankle
  const y = sole * Math.cos(r) + a * Math.sin(r); const z = a + sole * Math.sin(r) - a * Math.cos(r);
  o.x = L.x + Math.sin(L.yaw) * z; o.y = L.y + y; o.z = L.z + Math.cos(L.yaw) * z;
  return o;
}

// ---------- the body over the feet ----------
// cfg: legs L (length to the ankle), hip (height of the hip joint at rest), sole; cush: [w, z, share, max] the
// legs as a spring; lean, bank: how much of the acceleration shows; w: how quick the trunk is
export class Mover {
  constructor(cfg) {
    this.cfg = cfg; this.gait = new Gait(cfg.gait);
    this.b = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, dx: 0, dy: 0, dz: 0 };
    this.ready = false; this.v = 0; this.vF = 0; this.vS = 0; this.aF = 0; this.aS = 0; this.ax = 0; this.az = 0; this.yawRate = 0;
    this.cush = spring(); this.lean = spring(); this.bank = spring(); this.head = spring(); this.nod = spring(); this.arm = spring(); this.wide = spring();
    this.sx = spring(); this.sz = spring(); this.twist = spring();
    this.stepY = 0; this.hipY = 0; this.lim = 9; this.on = 1; this.air = 0; this.wasG = true; this.minVy = 0; this.landV = 0; this.tookOff = 9; this.landed = 9;
    this.reachT = 0; this.below = NaN; this.teleported = false; this.bob = 0; this.sway = 0; this.rest = 0; this.seed = (cfg.gait.travel * 97) % 7;
  }
  // root pose (world), grounded, vy, and the ground's own movement this frame; want = where the player steers (yaw)
  update(dt, x, y, z, yaw, grounded, vy, gx, gy, gz, want, legs) {
    const C = this.cfg; const b = this.b; const k = env.calm ? 0.45 : 1;
    this.landV = 0; this.tookOff += dt; this.landed += dt; this.gait.hits = 0;
    let mx = x - b.x - gx; const my = y - b.y - gy; let mz = z - b.z - gz;
    this.teleported = !this.ready || Math.abs(mx) + Math.abs(mz) + Math.abs(my) > 2.5 + 40 * dt;
    if (this.teleported) {
      this.ready = true; mx = mz = 0; b.vx = b.vz = 0; this.v = this.aF = this.aS = this.ax = this.az = this.yawRate = 0; this.stepY = 0; this.wasG = grounded; this.on = grounded ? 1 : 0; this.air = 0; this.minVy = 0;
      b.yaw = yaw; b.x = x; b.y = y; b.z = z; this.gait.place(b); this.gait.moving = false;
    }
    if (!(dt > 0)) return this;
    const dy = this.teleported ? 0 : my;
    b.x = x; b.y = y; b.z = z; b.dx = gx; b.dy = gy; b.dz = gz;
    const ox = b.vx; const oz = b.vz;
    b.vx = near(b.vx, mx / dt, 40, dt); b.vz = near(b.vz, mz / dt, 40, dt);
    this.ax = near(this.ax, clamp((b.vx - ox) / dt, -90, 90), 16, dt); this.az = near(this.az, clamp((b.vz - oz) / dt, -90, 90), 16, dt);
    const dyaw = wrap(yaw - b.yaw); b.yaw = yaw;
    this.yawRate = near(this.yawRate, clamp(dyaw / dt, -14, 14), 14, dt);
    const s = Math.sin(yaw); const c = Math.cos(yaw);
    this.v = Math.hypot(b.vx, b.vz); this.vF = b.vx * s + b.vz * c; this.vS = b.vx * c - b.vz * s;
    this.aF = this.ax * s + this.az * c; this.aS = this.ax * c - this.az * s;

    // landing, taking off, stairs
    if (grounded && !this.wasG) {
      const vi = Math.min(26, -this.minVy); this.landV = vi; this.landed = 0;
      this.cush.v = Math.min(this.cush.v, 0) - vi * C.cush[2]; this.nod.v += vi * 0.32 * k; this.arm.v -= vi * 0.35 * k; this.wide.v += vi * 0.22 * k; this.lean.v += vi * C.fold * k;
      this.gait.place(b, clamp(0.05 * this.v, 0, 0.04)); this.gait.moving = false;
      for (let i = 0; i < legs; i++) this.gait.land(i, vi / Math.sqrt(legs));
      this.stepY = 0;
    } else if (!grounded && this.wasG) { this.tookOff = 0; if (vy > 2) this.cush.v -= vy * C.cush[2] * 0.75; } else if (grounded && Math.abs(dy) > 0.03 + 0.6 * this.v * dt) this.stepY = clamp(this.stepY - dy, -0.55, 0.55);
    this.stepY *= Math.exp(-13 * dt);
    if (grounded) { this.minVy = 0; this.air = 0; } else { this.air += dt; if (vy < this.minVy) this.minVy = vy; }
    this.wasG = grounded;
    // feet let go of the ground shortly after take-off: the legs push until they are straight
    this.on = grounded ? near(this.on, 1, 45, dt) : near(this.on, 0, vy > 1 ? C.quit || 13 : 20, dt);
    // falling: how long until the ground is there (legs reach for it)
    this.reachT = 0;
    if (!grounded && vy < -1.5) { const g = groundAt(x, y, z, 0.3, 4); this.below = g; if (Number.isFinite(g)) this.reachT = 1 - sstep(0.02, 0.22, (y - g) / -vy); }

    const G0 = this.gait;
    if (grounded) G0.update(dt, b, legs);
    const v = this.v; const run = clamp(v / C.run);
    // trunk: lean into speed and acceleration, sit back when braking, bank by v²/r
    const brake = this.aF * this.vF < 0 ? 1.35 : 1;
    springTo(this.lean, (C.lean * run * clamp(this.vF / Math.max(0.5, v), -0.4, 1) + (grounded ? 1 : 0.25) * clamp(Math.atan(this.aF / G) * C.acc * brake, -0.42, 0.42)) * k, C.w, 0.62, dt);
    springTo(this.bank, -clamp(Math.atan(this.aS / G) * C.bank, -0.42, 0.42) * k * (grounded ? 1 : 0.4), C.w, 0.7, dt);
    springTo(this.cush, 0, C.cush[0], C.cush[1], dt);
    springTo(this.nod, 0, C.w * 1.1, 0.5, dt);
    springTo(this.arm, clamp(this.aF * 0.011, -0.6, 0.6) * k, C.w * 0.75, 0.42, dt);
    springTo(this.wide, clamp(Math.abs(this.aS) * 0.006 + (grounded ? 0 : clamp(-vy * 0.03, 0, 0.5)), 0, 0.8) * k, C.w * 0.7, 0.5, dt);
    springTo(this.twist, clamp(this.yawRate * 0.05, -0.4, 0.4) * k, C.w * 0.9, 0.6, dt);
    // head and gaze go first into a turn
    springTo(this.head, clamp((Number.isFinite(want) ? wrap(want - yaw) : 0) * 0.75 + this.yawRate * 0.07, -1.05, 1.05), 20, 0.95, dt);
    springTo(this.sx, 0, C.w, 0.55, dt); springTo(this.sz, 0, C.w, 0.55, dt);

    // hips: rise and fall with the steps, over the standing leg, never higher than the planted legs are long
    const p = (G0.ph + G0.off[0] - G0.duty / 2) * TAU; const go = G0.moving ? sstep(0.4, 2, v) : 0;
    const amp = C.bob * (G0.duty > 0.5 ? -0.6 : 1) * go;
    this.bob = near(this.bob, -amp * Math.cos(2 * p), 40, dt);
    this.sway = near(this.sway, C.sway * go * Math.cos(p), 30, dt);
    // standing about: the weight goes to one leg, after a while to the other (rest = +1 on the left, -1 on the right)
    this.rest = near(this.rest, go > 0 || !grounded ? 0 : Math.tanh(4 * Math.sin((env.t + this.seed) * 0.62)), go > 0 ? 14 : 2.2, dt);
    this.sway += (C.idle || 0) * this.rest * (1 - Math.exp(-30 * dt));
    let hip = C.hip - C.crouch * run + this.bob + soft(this.cush.x, C.cush[3]) + this.stepY - 0.15 * Math.abs(this.bank.x) * C.hip;
    if (C.L && this.on > 0.05) {
      let lim = 9;
      for (let i = 0; i < Math.min(2, legs); i++) {
        const L = G0.legs[i]; if (L.sw >= 0) continue;
        const [lx, lz] = C.gait.legs[i]; ankle(OUT, L, C.sole, C.toe, C.heel);
        const h = Math.hypot(OUT.x - (x + (lx + this.sway) * c + lz * s), OUT.z - (z - (lx + this.sway) * s + lz * c)); const r = C.L * 0.985;
        lim = Math.min(lim, OUT.y - y + Math.sqrt(Math.max(0.12 * r * r, r * r - h * h)));
      }
      this.lim = lim > 8 ? near(this.lim, C.hip * 1.1, 8, dt) : lim < this.lim ? near(this.lim, lim, 140, dt) : near(this.lim, lim, 14, dt);
      if (this.lim < hip) hip = lerp(hip, this.lim, this.on);
    } else this.lim = C.hip * 1.1;
    this.hipY = Math.max(hip, C.hip * 0.42);
    return this;
  }
  // a knock with a direction (world, m/s): the trunk gives way first, the hips follow, the feet step after them
  knock(dx, dy, dz, k = 1) {
    const s = Math.sin(this.b.yaw); const c = Math.cos(this.b.yaw); const f = (dx * s + dz * c) * k; const l = (dx * c - dz * s) * k;
    this.lean.v += clamp(f * 0.9, -9, 9); this.bank.v -= clamp(l * 0.9, -9, 9); this.nod.v -= clamp(f * 1.3, -11, 11); this.arm.v += clamp(f * 1.4, -12, 12);
    this.sz.v += clamp(f * 0.22, -2.4, 2.4); this.sx.v += clamp(l * 0.22, -2.4, 2.4); this.wide.v += clamp(Math.hypot(f, l) * 0.7, 0, 7);
  }
}

// ---------- tails, antennas ----------
// n points behind a moving base. rest = where the pose puts them (world), len = distances along the chain.
// They live in a frame that travels with the base, so speed itself does not stretch them: only its changes
// (inertia), the air (drag against the wind), weight, and their own stiffness, which fades toward the tip.
export class Rope {
  constructor(len, { w0 = 34, w1 = 11, z = 0.32, g = 5, drag = 1.3 } = {}) {
    this.n = len.length; this.len = len; this.p = new Float32Array(this.n * 3); this.v = new Float32Array(this.n * 3); this.o = { w0, w1, z, g, drag };
    this.ok = false; this.bx = this.by = this.bz = 0; this.vx = this.vy = this.vz = 0; this.s = spring();
  }
  step(dt, rest, bx, by, bz, wx = 0, wz = 0, floor = -1e9) {
    const { p, v, n, o, s } = this;
    let nx = 0; let ny = 0; let nz = 0;
    if (dt > 0) { nx = (bx - this.bx) / dt; ny = (by - this.by) / dt; nz = (bz - this.bz) / dt; }
    if (!this.ok || Math.abs(nx) + Math.abs(ny) + Math.abs(nz) > 90) { p.set(rest); v.fill(0); this.vx = this.vy = this.vz = 0; this.ok = true; } else if (dt > 0) {
      const q = 1 - Math.exp(-30 * dt);
      const ax = clamp((nx - this.vx) * q / dt, -120, 120); const ay = clamp((ny - this.vy) * q / dt, -120, 120); const az = clamp((nz - this.vz) * q / dt, -120, 120);
      this.vx += (nx - this.vx) * q; this.vy += (ny - this.vy) * q; this.vz += (nz - this.vz) * q;
      const mx = bx - this.bx; const my = by - this.by; const mz = bz - this.bz;
      for (let i = 1; i < n; i++) {
        const j = i * 3; const u = i / (n - 1); const w = lerp(o.w0, o.w1, u ** 0.7); const iw = 1 / (w * w); const d = o.drag * u;
        const fx = -ax * u - d * (this.vx - wx); const fy = -ay * u - d * this.vy - o.g * u; const fz = -az * u - d * (this.vz - wz);
        p[j] += mx; p[j + 1] += my; p[j + 2] += mz;
        s.x = p[j]; s.v = v[j]; springTo(s, rest[j] + fx * iw, w, o.z, dt); const x = s.x; v[j] = s.v;
        s.x = p[j + 1]; s.v = v[j + 1]; springTo(s, rest[j + 1] + fy * iw, w, o.z, dt); const y = s.x; v[j + 1] = s.v;
        s.x = p[j + 2]; s.v = v[j + 2]; springTo(s, rest[j + 2] + fz * iw, w, o.z, dt); const z = s.x; v[j + 2] = s.v;
        p[j] = x; p[j + 1] = Math.max(y, floor); p[j + 2] = z;
      }
      p[0] = rest[0]; p[1] = rest[1]; p[2] = rest[2];
      for (let i = 1; i < n; i++) { // its length stays, from the base outward
        const j = i * 3; const a = p[j] - p[j - 3]; const b = p[j + 1] - p[j - 2]; const c = p[j + 2] - p[j - 1]; const l = Math.sqrt(a * a + b * b + c * c) || 1e-6; const k = this.len[i] / l;
        p[j] = p[j - 3] + a * k; p[j + 1] = Math.max(p[j - 2] + b * k, floor); p[j + 2] = p[j - 1] + c * k;
      }
    }
    this.bx = bx; this.by = by; this.bz = bz;
    return p;
  }
}

// ---------- a limp body ----------
// Thirteen points: hips, shoulders, head, elbows, hands, knees, feet (left = +x of a body that looks along +z).
export const RAG = { hipL: 0, hipR: 1, shL: 2, shR: 3, head: 4, elL: 5, elR: 6, haL: 7, haR: 8, knL: 9, knR: 10, ftL: 11, ftR: 12 };
const BONES = [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2], [4, 2], [4, 3], [2, 5], [5, 7], [3, 6], [6, 8], [0, 9], [9, 11], [1, 10], [10, 12]];
// limits: elbows and knees do not fold flat (shortest distance, in parts of the straight limb)
const LIMIT = [[2, 7, 5, 0.42], [3, 8, 6, 0.42], [0, 11, 9, 0.5], [1, 12, 10, 0.5]];
export class Ragdoll {
  constructor(radii) {
    this.r = radii; this.p = new Float32Array(39); this.o = new Float32Array(39); this.v = new Float32Array(39); this.fl = new Float32Array(13); this.w = new Float32Array(39); this.near = new Uint8Array(13);
    this.len = new Float32Array(BONES.length); this.lim = new Float32Array(LIMIT.length); this.nod = 0; this.apart = 0; this.on = false; this.t = 0; this.F = { x: 0, y: 0, z: 1 };
  }
  dist(i, j) { const p = this.p; return Math.hypot(p[i * 3] - p[j * 3], p[i * 3 + 1] - p[j * 3 + 1], p[i * 3 + 2] - p[j * 3 + 2]); }
  // pose: 13 points (world); velocity of the whole body; a kick (dx, dy, dz) that lands at height y
  start(pose, vx, vy, vz, kx = 0, ky = 0, kz = 0, y = NaN) {
    const { p, v } = this; p.set(pose); this.o.set(pose); this.on = true; this.t = 0;
    BONES.forEach(([i, j], n) => { this.len[n] = this.dist(i, j); });
    LIMIT.forEach(([i, j, m, k], n) => { this.lim[n] = (this.dist(i, m) + this.dist(m, j)) * k; });
    let lo = Infinity; let hi = -Infinity; for (let i = 0; i < 13; i++) { lo = Math.min(lo, p[i * 3 + 1]); hi = Math.max(hi, p[i * 3 + 1]); }
    this.nod = (this.dist(4, 0) + this.dist(4, 1)) * 0.5 * 0.72; this.apart = this.dist(0, 1) * 0.6;
    const at = Number.isFinite(y) ? y : lo + (hi - lo) * 0.7; const H = Math.max(0.2, hi - lo);
    for (let i = 0; i < 13; i++) { const j = i * 3; const k = 1 - 0.75 * Math.min(1, Math.abs(p[j + 1] - at) / H); v[j] = vx + kx * k; v[j + 1] = vy + ky * k; v[j + 2] = vz + kz * k; }
  }
  energy() { let e = 0; for (let i = 0; i < 39; i++) e += this.v[i] * this.v[i]; return e / 2; }
  pull(i, j, want, k) {
    const p = this.p; i *= 3; j *= 3; const x = p[j] - p[i]; const y = p[j + 1] - p[i + 1]; const z = p[j + 2] - p[i + 2]; const d = Math.sqrt(x * x + y * y + z * z) || 1e-6; const c = (d - want) / d * 0.5 * k;
    p[i] += x * c; p[i + 1] += y * c; p[i + 2] += z * c; p[j] -= x * c; p[j + 1] -= y * c; p[j + 2] -= z * c;
  }
  // which way the chest looks: left × up
  front() {
    const p = this.p; const F = this.F; const lx = p[0] - p[3] + p[6] - p[9]; const ly = p[1] - p[4] + p[7] - p[10]; const lz = p[2] - p[5] + p[8] - p[11];
    const ux = p[6] + p[9] - p[0] - p[3]; const uy = p[7] + p[10] - p[1] - p[4]; const uz = p[8] + p[11] - p[2] - p[5];
    const x = ly * uz - lz * uy; const y = lz * ux - lx * uz; const z = lx * uy - ly * ux; const d = Math.hypot(x, y, z);
    if (d > 1e-6) { F.x = x / d; F.y = y / d; F.z = z / d; } return F;
  }
  // knees point forward, elbows back: a joint on the wrong side of its limb is brought back
  hinge(a, m, e, side) {
    const p = this.p; const F = this.F; a *= 3; m *= 3; e *= 3;
    const d = ((p[m] - (p[a] + p[e]) / 2) * F.x + (p[m + 1] - (p[a + 1] + p[e + 1]) / 2) * F.y + (p[m + 2] - (p[a + 2] + p[e + 2]) / 2) * F.z) * side;
    if (d >= 0) return; const c = -d * side * 0.5;
    p[m] += F.x * c; p[m + 1] += F.y * c; p[m + 2] += F.z * c; for (const q of [a, e]) { p[q] -= F.x * c * 0.5; p[q + 1] -= F.y * c * 0.5; p[q + 2] -= F.z * c * 0.5; }
  }
  step(dt) {
    if (!this.on || !(dt > 0)) return;
    dt = Math.min(dt, 0.1); this.t += dt;
    const { p, o, v, r, fl } = this; const n = Math.max(1, Math.ceil(dt * 100)); const h = dt / n;
    for (let i = 0; i < 13; i++) { // the floor under every point, once per frame
      const j = i * 3; const fall = Math.max(0, -v[j + 1]) * dt; const g = groundAt(p[j], p[j + 1], p[j + 2], 0.35, 0.5 + fall + r[i]); fl[i] = Number.isFinite(g) ? g + r[i] : -1e9;
      const s = Math.hypot(v[j], v[j + 2]); this.near[i] = 0;
      if (s * dt > 0.004) { // a wall ahead: the point stays in front of its face
        const w = this.w; const dx = v[j] / s; const dz = v[j + 2] / s; const t = cast(p[j], p[j + 1], p[j + 2], dx, 0, dz, s * dt + r[i]);
        if (t >= 0 && Math.abs(N.y) < 0.5) { this.near[i] = 1; w[j] = N.x; w[j + 1] = N.z; w[j + 2] = (p[j] + dx * t) * N.x + (p[j + 2] + dz * t) * N.z + Math.min(r[i], 0.12); }
      }
    }
    const air = Math.exp(-0.5 * h);
    for (let q = 0; q < n; q++) {
      for (let i = 0; i < 39; i += 3) { v[i] *= air; v[i + 1] = Math.max(-34, v[i + 1] * air - G * h); v[i + 2] *= air; o[i] = p[i]; o[i + 1] = p[i + 1]; o[i + 2] = p[i + 2]; p[i] += v[i] * h; p[i + 1] += v[i + 1] * h; p[i + 2] += v[i + 2] * h; }
      for (let it = 0; it < 7; it++) {
        if (it % 3 === 0) { this.front(); this.hinge(0, 9, 11, 1); this.hinge(1, 10, 12, 1); this.hinge(2, 5, 7, -1); this.hinge(3, 6, 8, -1); }
        for (let i = 0; i < LIMIT.length; i++) { const [a, b] = LIMIT[i]; if (this.dist(a, b) < this.lim[i]) this.pull(a, b, this.lim[i], 1); }
        for (const e of [0, 1]) if (this.dist(4, e) < this.nod) this.pull(4, e, this.nod, 1);
        if (this.dist(9, 10) < this.apart) this.pull(9, 10, this.apart, 1); if (this.dist(11, 12) < this.apart) this.pull(11, 12, this.apart, 1);
        for (let i = 0; i < BONES.length; i++) this.pull(BONES[i][0], BONES[i][1], this.len[i], 1);
        for (let i = 0; i < 13; i++) {
          const j = i * 3; if (p[j + 1] < fl[i]) p[j + 1] = fl[i];
          if (this.near[i]) { const d = this.w[j + 2] - p[j] * this.w[j] - p[j + 2] * this.w[j + 1]; if (d > 0) { p[j] += d * this.w[j]; p[j + 2] += d * this.w[j + 1]; } }
        }
      }
      for (let i = 0; i < 13; i++) {
        const j = i * 3; const vy0 = v[j + 1]; v[j] = (p[j] - o[j]) / h; v[j + 1] = (p[j + 1] - o[j + 1]) / h; v[j + 2] = (p[j + 2] - o[j + 2]) / h;
        if (p[j + 1] <= fl[i] + 1e-4) { // on the floor: Coulomb friction, hardly any bounce
          const push = Math.max(0, -vy0) + G * h; const s = Math.hypot(v[j], v[j + 2]); const k = s > 1e-6 ? Math.max(0, 1 - 0.75 * push / s) : 0; v[j] *= k; v[j + 2] *= k; if (v[j + 1] > 0) v[j + 1] *= 0.3;
        }
      }
    }
  }
}

// ---------- a dead machine or beetle ----------
export class Tumble {
  // flat: 0 = a ball that rolls out, 1 = a shell that tips over onto its back or its belly
  constructor(r, flat = 0, bounce = 0.32) { this.r = r; this.flat = flat; this.e = bounce; this.on = false; this.x = this.y = this.z = 0; this.vx = this.vy = this.vz = 0; this.wx = this.wy = this.wz = 0; this.q = [0, 0, 0, 1]; this.hit = 0; }
  start(x, y, z, vx, vy, vz, spin = 1) { this.on = true; this.x = x; this.y = y; this.z = z; this.vx = vx; this.vy = vy; this.vz = vz; const k = spin / this.r; this.wx = vz * k; this.wz = -vx * k; this.wy = 0.4 * k; this.q[0] = this.q[1] = this.q[2] = 0; this.q[3] = 1; this.hit = 0; }
  step(dt) {
    this.hit = 0; if (!this.on || !(dt > 0)) return;
    dt = Math.min(dt, 0.1); const Q = this.q; const F = this.flat;
    const ux = 2 * (Q[0] * Q[1] - Q[3] * Q[2]); const uy = 1 - 2 * (Q[0] * Q[0] + Q[2] * Q[2]); const uz = 2 * (Q[1] * Q[2] + Q[3] * Q[0]);     // its own up
    const r = this.r * (1 - 0.42 * F * Math.abs(uy));
    const s = Math.hypot(this.vx, this.vz);
    if (s * dt > 1e-3) { const t = cast(this.x, this.y, this.z, this.vx / s, 0, this.vz / s, s * dt + r); if (t >= 0 && Math.abs(N.y) < 0.5) { const d = (this.vx * N.x + this.vz * N.z) * (1 + this.e); if (d < 0) { this.vx -= d * N.x; this.vz -= d * N.z; } } }
    this.vy = Math.max(-32, this.vy - G * dt);
    const g = groundAt(this.x, this.y, this.z, 0.1, Math.max(0, -this.vy * dt) + r + 0.3);
    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
    if (Number.isFinite(g) && this.y < g + r) {
      this.y = g + r; if (this.vy < -1.2) this.hit = -this.vy; this.vy = this.vy < -1.6 - G * dt ? -this.vy * this.e : 0;
      const k = Math.exp(-(this.hit ? 14 : 2.6) * dt); this.vx *= k; this.vz *= k;              // it grips, then rolls out
      if (F) { const sg = uy >= 0 ? 1 : -1; this.wx -= sg * uz * 70 * F * dt; this.wz += sg * ux * 70 * F * dt; const d = Math.exp(-7 * F * dt); this.wx *= d; this.wz *= d; this.vx *= d; this.vz *= d; }
      const q = (1 - Math.exp(-18 * dt)) * (1 - F); this.wx += (this.vz / r - this.wx) * q; this.wz += (-this.vx / r - this.wz) * q; this.wy *= Math.exp(-5 * dt);
      if (Math.hypot(this.vx, this.vz) < 0.12) { this.vx = this.vz = 0; if (!F) this.wx = this.wz = 0; }
    }
    const w = Math.hypot(this.wx, this.wy, this.wz);
    if (w > 1e-4) { // turn by w·dt about w
      const h = w * dt / 2; const n = Math.sin(h) / w; const ax = this.wx * n; const ay = this.wy * n; const az = this.wz * n; const aw = Math.cos(h); const [x, y, z, c] = this.q;
      this.q[0] = aw * x + ax * c + ay * z - az * y; this.q[1] = aw * y - ax * z + ay * c + az * x; this.q[2] = aw * z + ax * y - ay * x + az * c; this.q[3] = aw * c - ax * x - ay * y - az * z;
    }
  }
}
