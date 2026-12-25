// VERAQIS Play — NEON RIFT, a 3D third-person puzzle-platformer.
// Three heroes with different abilities — Vera glides and zaps, Pix double-jumps, dashes and fits
// through low tunnels, Brick pushes crates, ground-pounds and walks through lasers. Switch between
// them, combine them, and get every one of them into the portal.
// This module is the entry point. It owns input (keyboard, mouse, touch, gamepad), the hero
// controller, the third-person camera, the HUD and the glue to the shell in ../core.js. Rendering,
// models, the world and the levels are their own modules (contract: _dev/NEONRIFT.md); world.js
// gets render.js and models.js passed in, so every module can be tested with stubs.
import * as THREE from '../vendor/three.min.js';
import { Game, h, hud, loop, toast, reducedMotion, touchFirst, relabelShell } from '../core.js';
import { LANG, tr, plural, setLang, fmtNum } from './i18n.js';
import * as render from './render.js';
import * as models from './models.js';
import * as MO from './motion.js';
import { buildWorld } from './world.js';
import { LEVELS, ARENA } from './levels.js';
import { createPickups, POWER, WEAPONS } from './pickups.js';
import { buildDecor } from './decor.js';
import { createDebris, fxSettingsButtons } from './debris.js';
import { makeGun } from './guns.js';
import { makeRigHero, rigPortrait } from './rig.js';
import { createFalls } from './falls.js';
import { prepLevel, heroStats, createLiving, withEconomy } from './living.js';
import { createAudio, voiceControls } from './audio.js';
import { createBuild, prepBuild } from './build.js';
import { withBuild } from './hideout.js';
import { JOINT } from './joint.js';
import { attachOnline, withOnline } from './online.js';
import { createCh6, wants6, modelsWith6, CAST6, FACES6 } from './ch6.js';
import { createEnvironment } from './environment.js';
import { withCourse, openLock, lockWaits } from './course.js';

// ---------- physics and hero tuning (level design depends on the contract's numbers) ----------
const G = 26;                 // gravity, m/s²
const MAX_FALL = 30;          // m/s
const COYOTE = 0.12;          // s after running off a ledge in which a jump still counts
const BUFFER = 0.12;          // s a jump pressed just before landing is kept
const JUMP_CUT = 2.8;         // gravity × while rising once the jump button is let go (short hops)
const APEX = 0.06;            // m over the nominal height, so a ledge of exactly that height is reachable
const IFRAMES = 1.0;          // s of invulnerability after a hit or a respawn
const KNOCK_H = 6.5;          // knock-back, m/s
const KNOCK_V = 5.5;
const TEAM_PENALTY = 10;      // s added to the clock when the whole team regroups
const GLIDE_FALL = 1.6;       // m/s — Vera's fall speed while gliding
const GLIDE_TIME = 2.5;       // s of glide per air time
const GLIDE_BRAKE = 60;       // m/s² — how fast a glide catches a fall
const DASH_DIST = 4;          // m — Pix's dash
const DASH_TIME = 0.2;
const DASH_SPEED = DASH_DIST / DASH_TIME;
// Vera's close-quarters moves (with the motion-captured hero only): a kick, a guard, a roll and a slide
const KICK_TIME = 0.57;        // s, the length of the kick clip
const KICK_HIT = [0.17, 0.34]; // s into the kick while the foot can connect
const KICK_REACH = 2.2;        // m from her middle
const ROLL_TIME = 0.6;
const ROLL_SPEED = 7.2;        // m/s at the start, easing to 45 % (about 3.3 m)
const ROLL_SAFE = 0.45;        // s at the start of a roll when nothing can hit her
const SLIDE_TIME = 0.9;
const SLIDE_FRICTION = 7.5;    // m/s² (an eighth of that on ice)
const GUARD_SPEED = 0.38;      // of the run speed while guarding
const ZAP_RANGE = 14;
const ZAP_CD = 0.45;
const UP = new THREE.Vector3(0, 1, 0);
const BLAST_RANGE = 18;      // the blaster reaches further than Vera's zap
const BLAST_CD = 0.18;       // and fires on its own while the button is held
// every weapon: range, cooldown, damage per ray, rays and their fan, pierce, freeze time, explosion radius
const GUNS = {
  blaster: { range: BLAST_RANGE, cd: BLAST_CD, dmg: 1, rays: 1, fan: 0, pierce: 0, stun: 0, boom: 0, width: 0.11, ammo: 60 },
  scatter: { range: 11, cd: 0.55, dmg: 1, rays: 5, fan: 0.32, pierce: 0, stun: 0, boom: 0, width: 0.07, ammo: 14 },
  rail: { range: 30, cd: 0.9, dmg: 3, rays: 1, fan: 0, pierce: 3, stun: 0, boom: 0, width: 0.16, ammo: 8 },
  frost: { range: 16, cd: 0.35, dmg: 1, rays: 1, fan: 0, pierce: 0, stun: 6, boom: 0, width: 0.1, ammo: 36 },
  nova: { range: 20, cd: 1.0, dmg: 2, rays: 1, fan: 0, pierce: 0, stun: 0, boom: 3.2, width: 0.13, ammo: 6 },
  arc: { range: 15, cd: 0.5, dmg: 1, rays: 1, fan: 0, pierce: 0, stun: 0, boom: 0, width: 0.08, ammo: 24, chain: 3, chainR: 6.5 },
};
const GUN_ORDER = ['blaster', 'scatter', 'rail', 'frost', 'arc', 'nova'];
const POUND_RADIUS = 2;
const POUND_SPEED = 24;
const AIR_DRAG = 3;           // m/s² — momentum is kept in the air when the stick is let go
const MAX_STEP = 1 / 50;      // s — longer frames are split so fast falls never skip a floor
const jv = (m) => Math.sqrt(2 * G * (m + APEX));
const POUND_HOP = Math.sqrt(2 * G * 0.55);
const HEROES = {
  vera: { name: { en: 'Vera', ru: 'Вера' }, acc: { en: 'Vera', ru: 'Веру' }, kind: 'robot', radius: 0.40, height: 1.50, run: 6.0, jump: jv(1.6), airJumps: 0, hearts: 3, heavy: false,
    accel: 62, decel: 58, airAccel: 30, turn: 15, eye: 1.15, cam: 1, color: '#a78bfa', glide: true, moves: true },
  pix: { name: { en: 'Pix', ru: 'Пикс' }, acc: { en: 'Pix', ru: 'Пикс' }, kind: 'fox', radius: 0.32, height: 0.90, run: 7.5, jump: jv(1.4), double: jv(1.4), airJumps: 1, hearts: 2, heavy: false,
    accel: 82, decel: 74, airAccel: 40, turn: 19, eye: 0.72, cam: 0.88, color: '#5ee7ff', dash: true },
  brick: { name: { en: 'Brick', ru: 'Брик' }, acc: { en: 'Brick', ru: 'Брика' }, kind: 'golem', radius: 0.55, height: 1.80, run: 4.2, jump: jv(0.9), airJumps: 0, hearts: 4, heavy: true,
    accel: 30, decel: 36, airAccel: 15, turn: 9, eye: 1.45, cam: 1.12, color: '#ffb347', pound: true },
};
// who can speak in the story, with the colour of their name
const CAST = {
  vera: { name: { en: 'Vera', ru: 'Вера' }, color: '#c4b5fd' }, pix: { name: { en: 'Pix', ru: 'Пикс' }, color: '#5ee7ff' }, brick: { name: { en: 'Brick', ru: 'Брик' }, color: '#ffb347' },
  echo: { name: { en: 'Echo', ru: 'Эхо' }, color: '#5ef2c0' }, queen: { name: { en: 'The Null Queen', ru: 'Королева Пустоты' }, color: '#e879f9' }, maw: { name: { en: 'The Maw', ru: 'Пасть' }, color: '#ff8a3d' },
  architect: { name: { en: 'The Architect', ru: 'Архитектор' }, color: '#5eead4' },
  wyrm: { name: { en: 'The Frost Wyrm', ru: 'Ледяной Змей' }, color: '#7dd3fc' },
  magpie: { name: { en: 'The Magpie', ru: 'Сорока' }, color: '#fbbf24' },
  ...CAST6,                                      // chapters 6–7: the Conductor, the Astronomer (ch6art.js)
};
// ---------- language (i18n.js): every player-visible text is { en, ru } or built by L() ----------
const L = (en, ru) => tr({ en, ru });
const nm = (hh) => tr(hh.S.name);                        // a hero's name
const acc = (hh) => tr(hh.S.acc || hh.S.name);           // … as an object ("play as Brick" → «за Брика»)
const gx = (hh, he, she) => (hh.id === 'brick' ? he : she); // Russian past tense: Brick is he, Vera and Pix are she
const ROUNDS = { en: ['round', 'rounds'], ru: ['заряд', 'заряда', 'зарядов'] };
const FRAGS = { en: ['frag', 'frags'], ru: ['фраг', 'фрага', 'фрагов'] };
const ENEMIES = { en: ['enemy', 'enemies'], ru: ['враг', 'врага', 'врагов'] };
const QNAME = { auto: { en: 'Auto', ru: 'Авто' }, high: { en: 'High', ru: 'Высокое' }, medium: { en: 'Medium', ru: 'Среднее' }, low: { en: 'Low', ru: 'Низкое' } };
// the EN / RU switch (main menu and pause); switching keeps everything (progress, the running level)
function langSwitch() {
  const wrap = h('div', { class: 'nr-lang', role: 'group', 'aria-label': L('Language', 'Язык') });
  for (const [code, label, full] of [['en', 'EN', 'English'], ['ru', 'RU', 'Русский']]) {
    const b = h('button', { class: 'g-btn g-btn--ghost nr-lang-b', type: 'button', lang: code, title: full, 'aria-label': full, 'aria-pressed': String(LANG === code) }, label);
    b.addEventListener('click', (e) => { e.stopPropagation(); if (LANG !== code) setLang(code); });
    wrap.append(b);
  }
  return wrap;
}
const MKEY = 'veraqis.neonrift.missions';
function missionsDone() { try { const v = JSON.parse(window.localStorage.getItem(MKEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
const CKEY = 'veraqis.neonrift.coins';
// best coin count per level; returns the best so far (after this run)
function saveCoins(n, got) {
  try {
    const v = JSON.parse(window.localStorage.getItem(CKEY) || '{}') || {};
    const best = Math.max(Number(v[n]) || 0, got);
    v[n] = best;
    window.localStorage.setItem(CKEY, JSON.stringify(v));
    return best;
  } catch { return got; }
}
function saveMission(n) {
  const all = missionsDone();
  if (all.includes(n)) return false;
  all.push(n);
  try { window.localStorage.setItem(MKEY, JSON.stringify(all)); } catch { /* storage unavailable */ }
  return true;
}
const CAM = {
  dist: 7.5, distTouch: 8, min: 3, max: 15, pitch: 0.36, pitchMin: -0.22, pitchMax: 1.18,
  keyYaw: 2.3, padYaw: 2.8, padPitch: 1.7, mouse: 0.0052, touch: 0.0078,
  recenter: 2.4, lookAhead: 0.24,
};
const ZAPPABLE = new Set(['enemy', 'node', 'switch', 'turret', 'sentry', 'crawler', 'warden', 'target']);
const GAME_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyE', 'KeyZ', 'KeyX', 'KeyP', 'Tab',
  'KeyC', 'Enter', 'Slash', 'Period', 'NumpadEnter', 'Numpad0', 'KeyQ', 'Comma', 'KeyV', 'KeyG',
  'Digit1', 'Digit2', 'Digit3', 'Numpad1', 'Numpad2', 'Numpad3']);
const QKEY = 'veraqis.neonrift.quality';
const QUALITIES = ['auto', 'high', 'medium', 'low'];

// ---------- helpers ----------
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const TAU = Math.PI * 2;
const angleDiff = (to, from) => { let d = (to - from) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d; };
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const toV3 = (p, out = new THREE.Vector3()) => {
  if (!p) return out.set(0, 0, 0);
  if (p.isVector3 || (typeof p.x === 'number' && typeof p.z === 'number')) return out.set(p.x, p.y || 0, p.z);
  if (Array.isArray(p)) return out.set(+p[0] || 0, +p[1] || 0, +p[2] || 0);
  return out.set(0, 0, 0);
};
const query = () => { try { return new URLSearchParams(window.location.search); } catch { return new URLSearchParams(); } };
// Unity-style critically damped follow for one scalar; vel is { v }.
function smoothDamp(cur, target, vel, time, dt) {
  const omega = 2 / Math.max(1e-4, time);
  const x = omega * dt;
  const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = cur - target;
  const temp = (vel.v + omega * change) * dt;
  vel.v = (vel.v - omega * temp) * e;
  return target + (change + temp) * e;
}
function readQuality() {
  try { const q = window.localStorage.getItem(QKEY); return QUALITIES.includes(q) ? q : 'auto'; } catch { return 'auto'; }
}
function saveQuality(q) { try { window.localStorage.setItem(QKEY, q); } catch { /* storage unavailable */ } }
let glOK = null;
function hasWebGL2() {
  if (glOK !== null) return glOK;
  try {
    const c = document.createElement('canvas');
    const gl = window.WebGL2RenderingContext ? c.getContext('webgl2') : null;
    glOK = !!gl;
    if (gl) gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { glOK = false; }
  return glOK;
}

// ---------- hero portraits for the HUD (canvas, no image files) ----------
function rrect(c, x, y, w, hh, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + hh, r); c.arcTo(x + w, y + hh, x, y + hh, r);
  c.arcTo(x, y + hh, x, y, r); c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function drawFace(c, id, s) {
  c.clearRect(0, 0, s, s);
  c.save();
  c.translate(s / 2, s / 2);
  const k = s / 100;
  c.scale(k, k);
  const glow = (color, blur) => { c.shadowColor = color; c.shadowBlur = blur * k * 10; };
  if (id === 'vera') {
    c.fillStyle = '#5b21b6'; rrect(c, -34, 30, 68, 30, 14); c.fill();
    const hg = c.createRadialGradient(-12, -16, 4, 0, 0, 40);
    hg.addColorStop(0, '#efe7ff'); hg.addColorStop(1, '#a78bfa');
    c.fillStyle = hg; c.beginPath(); c.arc(0, 2, 34, 0, TAU); c.fill();
    c.strokeStyle = '#1b1233'; c.lineWidth = 3; c.stroke();
    c.fillStyle = '#0d0820'; rrect(c, -25, -10, 50, 22, 10); c.fill();
    c.strokeStyle = 'rgba(94,231,255,.9)'; c.lineWidth = 2.5; c.stroke();
    c.fillStyle = '#5ee7ff'; glow('#5ee7ff', 1.2);
    rrect(c, -15, -5, 8, 11, 3); c.fill(); rrect(c, 7, -5, 8, 11, 3); c.fill();
    c.shadowBlur = 0;
    c.strokeStyle = '#1b1233'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(0, -31); c.quadraticCurveTo(4, -40, 6, -45); c.stroke();
    c.fillStyle = '#ffd166'; glow('#ffd166', 1.4); c.beginPath(); c.arc(6, -46, 5, 0, TAU); c.fill(); c.shadowBlur = 0;
  } else if (id === 'pix') {
    const ear = (sx) => {
      c.fillStyle = '#ff9f43'; c.beginPath(); c.moveTo(sx * 10, -18); c.lineTo(sx * 34, -46); c.lineTo(sx * 33, -8); c.closePath(); c.fill();
      c.fillStyle = '#3b1d5e'; c.beginPath(); c.moveTo(sx * 16, -16); c.lineTo(sx * 31, -36); c.lineTo(sx * 30, -12); c.closePath(); c.fill();
    };
    ear(-1); ear(1);
    const fg = c.createLinearGradient(0, -30, 0, 36);
    fg.addColorStop(0, '#ffb066'); fg.addColorStop(1, '#f97316');
    c.fillStyle = fg;
    c.beginPath(); c.moveTo(-34, -10); c.quadraticCurveTo(-36, 18, 0, 38); c.quadraticCurveTo(36, 18, 34, -10); c.quadraticCurveTo(0, -34, -34, -10); c.fill();
    c.fillStyle = '#fff4e6';
    c.beginPath(); c.moveTo(-26, 8); c.quadraticCurveTo(-10, 12, 0, 36); c.quadraticCurveTo(10, 12, 26, 8); c.quadraticCurveTo(0, 22, -26, 8); c.fill();
    c.fillStyle = '#1b1233'; c.beginPath(); c.ellipse(0, 26, 6, 4.5, 0, 0, TAU); c.fill();
    c.fillStyle = '#123'; rrect(c, -32, -12, 64, 10, 5); c.fill();
    for (const sx of [-1, 1]) {
      c.fillStyle = '#0b3b4a'; c.beginPath(); c.arc(sx * 13, -6, 11, 0, TAU); c.fill();
      c.strokeStyle = '#5ee7ff'; c.lineWidth = 3; glow('#5ee7ff', 1.2); c.stroke(); c.shadowBlur = 0;
      c.fillStyle = 'rgba(190,250,255,.9)'; c.beginPath(); c.arc(sx * 13 - 3, -9, 3, 0, TAU); c.fill();
    }
  } else if (id === 'queen') {
    // the Null Queen: a pale crystal mask under a crown of violet spikes
    c.fillStyle = '#c084fc'; glow('#c084fc', 1.4);
    for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(i * 9 - 4, -24); c.lineTo(i * 9, -48 + Math.abs(i) * 5); c.lineTo(i * 9 + 4, -24); c.fill(); }
    c.shadowBlur = 0;
    const qg = c.createLinearGradient(0, -30, 0, 40);
    qg.addColorStop(0, '#2a1650'); qg.addColorStop(1, '#0d0620');
    c.fillStyle = qg; c.beginPath(); c.moveTo(0, -32); c.lineTo(32, 0); c.lineTo(0, 44); c.lineTo(-32, 0); c.closePath(); c.fill();
    c.fillStyle = '#ece6ff'; c.beginPath(); c.ellipse(0, 2, 20, 26, 0, 0, TAU); c.fill();
    c.fillStyle = '#1a0f33';
    for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * 4, -2); c.quadraticCurveTo(sx * 12, -9, sx * 17, -1); c.quadraticCurveTo(sx * 11, 3, sx * 4, -2); c.fill(); }
    c.fillStyle = '#f5d0fe'; glow('#e879f9', 1.6);
    for (const sx of [-1, 1]) { c.beginPath(); c.arc(sx * 10.5, -2.5, 2.4, 0, TAU); c.fill(); }
    c.shadowBlur = 0;
    c.strokeStyle = 'rgba(192,132,252,.8)'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(-6, 16); c.quadraticCurveTo(0, 19, 6, 16); c.stroke();
    c.beginPath(); c.moveTo(0, -24); c.lineTo(0, -10); c.stroke();
  } else if (id === 'magpie') {
    // the Magpie: a black-and-gold bird mask, a hooked beak and a stolen shard on its crest
    c.fillStyle = '#5ee7ff'; glow('#5ee7ff', 1.6);
    c.beginPath(); c.moveTo(0, -52); c.lineTo(7, -40); c.lineTo(0, -30); c.lineTo(-7, -40); c.closePath(); c.fill(); c.shadowBlur = 0;
    const mg = c.createLinearGradient(0, -30, 0, 40);
    mg.addColorStop(0, '#1f2330'); mg.addColorStop(1, '#07080c');
    c.fillStyle = mg; c.beginPath(); c.ellipse(0, 2, 32, 34, 0, 0, TAU); c.fill();
    c.fillStyle = '#e8edf5'; c.beginPath(); c.ellipse(0, 22, 18, 14, 0, 0, TAU); c.fill();
    c.fillStyle = '#fbbf24'; glow('#fbbf24', 1.2);
    c.beginPath(); c.moveTo(-6, 4); c.lineTo(6, 4); c.lineTo(0, 24); c.closePath(); c.fill(); c.shadowBlur = 0;
    c.fillStyle = '#fde68a'; glow('#fbbf24', 1.8);
    for (const sx of [-1, 1]) { c.beginPath(); c.ellipse(sx * 13, -6, 6, 4, sx * 0.3, 0, TAU); c.fill(); }
    c.shadowBlur = 0;
  } else if (id === 'architect') {
    // the Architect: a white helmet with a glowing visor slit and an antenna
    c.strokeStyle = '#5eead4'; c.lineWidth = 3; glow('#3cffd0', 1.4);
    c.beginPath(); c.moveTo(0, -30); c.lineTo(0, -46); c.stroke();
    c.fillStyle = '#3cffd0'; c.beginPath(); c.arc(0, -47, 4, 0, TAU); c.fill(); c.shadowBlur = 0;
    const ag = c.createLinearGradient(0, -32, 0, 40);
    ag.addColorStop(0, '#f4f9fc'); ag.addColorStop(1, '#9fb3c4');
    c.fillStyle = ag; rrect(c, -34, -32, 68, 66, 22); c.fill();
    c.fillStyle = '#1b2533'; rrect(c, -36, 22, 72, 22, 9); c.fill();
    c.fillStyle = '#0b1220'; rrect(c, -28, -10, 56, 16, 8); c.fill();
    c.fillStyle = '#3cffd0'; glow('#3cffd0', 1.8); rrect(c, -24, -5, 48, 6, 3); c.fill(); c.shadowBlur = 0;
    c.fillStyle = '#5eead4'; c.beginPath(); c.arc(0, 32, 5, 0, TAU); c.fill();
  } else if (id === 'wyrm') {
    // the Frost Wyrm: an ice dragon head with crystal horns and pale eyes
    c.fillStyle = '#7dd3fc'; glow('#7dd3fc', 1.2);
    for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(sd * 18, -22); c.lineTo(sd * 34, -50); c.lineTo(sd * 26, -18); c.closePath(); c.fill(); }
    c.shadowBlur = 0;
    const wg = c.createLinearGradient(0, -26, 0, 40);
    wg.addColorStop(0, '#e0f2fe'); wg.addColorStop(1, '#7aa6c8');
    c.fillStyle = wg; rrect(c, -30, -26, 60, 46, 18); c.fill();
    c.fillStyle = '#1e3350'; rrect(c, -24, 18, 48, 20, 8); c.fill();
    c.fillStyle = '#e0f2fe'; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(i * 9 - 3, 18); c.lineTo(i * 9, 27); c.lineTo(i * 9 + 3, 18); c.fill(); }
    c.fillStyle = '#e0f2fe'; glow('#7dd3fc', 1.6);
    for (const sd of [-1, 1]) { c.beginPath(); c.ellipse(sd * 13, -4, 7, 4, sd * 0.3, 0, TAU); c.fill(); }
    c.shadowBlur = 0;
  } else if (id === 'maw') {
    // the Maw: an armoured eel head, jaws open, four amber eyes
    c.fillStyle = '#2a1c24'; c.beginPath(); c.ellipse(0, -4, 40, 30, 0, 0, TAU); c.fill();
    c.fillStyle = '#ff7a1a'; glow('#ff7a1a', 1.6); c.beginPath(); c.ellipse(0, 18, 26, 14, 0, 0, TAU); c.fill(); c.shadowBlur = 0;
    c.fillStyle = '#e8dccb';
    for (let i = -4; i <= 4; i++) {
      c.beginPath(); c.moveTo(i * 6 - 3, 6); c.lineTo(i * 6, 15); c.lineTo(i * 6 + 3, 6); c.fill();
      c.beginPath(); c.moveTo(i * 6 - 3, 31); c.lineTo(i * 6, 22); c.lineTo(i * 6 + 3, 31); c.fill();
    }
    c.fillStyle = '#ffd23f'; glow('#ffd23f', 1.6);
    for (const [x, y, r] of [[-14, -12, 5], [14, -12, 5], [-27, -4, 3.5], [27, -4, 3.5]]) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
    c.shadowBlur = 0;
    c.fillStyle = '#4a3238';
    for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(i * 12 - 6, -28); c.lineTo(i * 12, -44 + Math.abs(i) * 4); c.lineTo(i * 12 + 6, -28); c.fill(); }
  } else if (FACES6[id]) {
    FACES6[id](c, glow);
  } else if (id === 'echo') {
    // Echo: what is left of the Warden — a small, flickering core of light
    const eg = c.createRadialGradient(0, 0, 2, 0, 0, 40);
    eg.addColorStop(0, '#ffffff'); eg.addColorStop(0.25, '#5ef2c0'); eg.addColorStop(0.6, 'rgba(46,230,200,.25)'); eg.addColorStop(1, 'rgba(46,230,200,0)');
    c.fillStyle = eg; c.beginPath(); c.arc(0, 0, 40, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(94,242,192,.9)'; c.lineWidth = 2.5; glow('#5ef2c0', 1.2);
    c.beginPath(); c.arc(0, 0, 24, -0.4, 1.6); c.stroke();
    c.beginPath(); c.arc(0, 0, 30, 2.2, 4.4); c.stroke();
    c.shadowBlur = 0;
    c.fillStyle = '#0b1f1a'; c.beginPath(); c.ellipse(0, 0, 9, 5, 0, 0, TAU); c.fill();
    c.fillStyle = '#eafff8'; c.beginPath(); c.arc(0, 0, 3, 0, TAU); c.fill();
  } else {
    const sg = c.createLinearGradient(0, -38, 0, 40);
    sg.addColorStop(0, '#a89c8c'); sg.addColorStop(1, '#5d554b');
    c.fillStyle = sg; rrect(c, -36, -34, 72, 70, 14); c.fill();
    c.strokeStyle = '#2a241f'; c.lineWidth = 3; c.stroke();
    c.fillStyle = '#7d8a9c'; rrect(c, -38, -22, 76, 11, 4); c.fill();
    c.fillStyle = '#c3ccd8'; for (const x of [-28, 0, 28]) { c.beginPath(); c.arc(x, -16.5, 2.2, 0, TAU); c.fill(); }
    c.fillStyle = '#1e1a17'; rrect(c, -26, -6, 52, 16, 6); c.fill();
    c.fillStyle = '#ffb347'; glow('#ff9f1c', 1.6);
    rrect(c, -20, -2, 14, 8, 3); c.fill(); rrect(c, 6, -2, 14, 8, 3); c.fill();
    c.shadowBlur = 0;
    c.strokeStyle = 'rgba(30,26,23,.7)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-30, 18); c.lineTo(-18, 24); c.lineTo(-22, 32); c.moveTo(24, -30); c.lineTo(18, -24); c.stroke();
    c.fillStyle = '#4a433b'; rrect(c, -20, 18, 40, 10, 4); c.fill();
    c.fillStyle = 'rgba(255,179,71,.85)'; glow('#ff9f1c', 1); c.beginPath(); c.arc(0, 23, 3, 0, TAU); c.fill(); c.shadowBlur = 0;
  }
  c.restore();
}
function faceCanvas(id, size) {
  const cv = h('canvas', { class: 'nr-face', 'aria-hidden': 'true' });
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(size * dpr); cv.height = Math.round(size * dpr);
  const c = cv.getContext('2d');
  if (c) { c.scale(dpr, dpr); drawFace(c, id, size); }
  // the motion-captured hero's own face, once its picture has loaded (the drawn one stays until then)
  const url = c && rigPortrait(id);
  if (url) {
    const img = new Image();
    img.onload = () => {
      c.clearRect(0, 0, size, size);
      c.save(); c.beginPath(); c.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2); c.clip();
      c.drawImage(img, 0, 0, size, size); c.restore();
    };
    img.src = url;
  }
  return cv;
}

// ---------- the WebGL fallback ----------
// Additive glow sprites (shard halos, beacon flares, antenna glows) fill the whole screen with white when
// the camera passes right next to one. Fade them by view distance in their own shader: no per-frame cost,
// and it works for shared materials because the fade is per pixel, not per object.
function nearFade(root) {
  root.traverse((o) => {
    const m = o.isSprite ? o.material : null;
    if (!m || m.blending !== THREE.AdditiveBlending || m.userData.nearFade || m.onBeforeCompile.toString().includes('vNearFade')) return;
    m.userData.nearFade = true;
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, renderer) => {
      prev.call(m, sh, renderer);
      sh.vertexShader = sh.vertexShader
        .replace('void main() {', 'varying float vNearFade;\nvoid main() {')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\n\tvNearFade = smoothstep( 0.9, 3.4, - mvPosition.z );');
      sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', 'varying float vNearFade;\nvoid main() {')
        .replace('#include <fog_fragment>', '#include <fog_fragment>\n\tgl_FragColor.a *= vNearFade;');
    };
    const key = m.customProgramCacheKey.bind(m);
    m.customProgramCacheKey = () => key() + '|nearfade';
    m.needsUpdate = true;
  });
}

function noGL(api, why) {
  api.area.append(h('div', { class: 'nr-nogl', role: 'alert' },
    h('p', { class: 'g-kicker' }, 'Neon Rift · 3D'),
    h('h2', null, L('3D graphics are not available here', '3D-графика здесь недоступна')),
    h('p', null, why, L(' Updating the browser or switching on hardware acceleration usually helps. ', ' Обычно помогает обновить браузер или включить аппаратное ускорение. '),
      L('Meanwhile, ', 'А пока '), h('a', { href: '/play/guardian/' }, 'Vera: Archive Guardian'), L(' — the 2D game — runs everywhere.', ' — 2D-игра — работает везде.')),
    h('div', { class: 'g-actions' },
      h('a', { class: 'g-btn g-btn--primary', href: '/play/guardian/' }, L('Play the 2D game ▶', 'Играть в 2D-игру ▶')),
      h('button', { class: 'g-btn g-btn--ghost', type: 'button', onclick: () => api.quit() }, L('All levels', 'Все уровни')))));
  api.say(L('3D graphics are not available in this browser.', '3D-графика в этом браузере недоступна.'));
  return () => {};
}

// ---------- one level ----------
function play(api) {
  const { sfx } = api;
  const lv = api.level;
  // texts that stay on screen while the level runs follow a language switch (pause → EN / RU)
  const liveText = [];
  const lbl = (t) => { const n = document.createTextNode(tr(t)); liveText.push([n, t]); return n; };
  // the arena: one hero, the one picked last time (1 / 2 / 3 before the first wave changes it)
  const ARENA_KEY = 'veraqis.neonrift.arena';
  const arenaPick = () => { try { const v = window.localStorage.getItem(ARENA_KEY); return ['vera', 'pix', 'brick'].includes(v) ? v : 'brick'; } catch { return 'brick'; } };
  // prepLevel (living.js): puzzle props added, free-floating blocks handed to the physics (a copy of the level data)
  const def = prepBuild(prepLevel(lv.def && lv.def.arena ? { ...lv.def, heroes: [arenaPick()] } : lv.def || {}, api.index), api.index);   // build.js: build spots
  const lvLabel = () => (lv.label ? tr(lv.label) : def.arena ? L('Arena', 'Арена') : L(`Level ${api.index + 1}`, `Уровень ${api.index + 1}`));
  const motion = !reducedMotion();
  const q = query();
  const debug = q.has('debug');
  const speed = debug ? clamp(Number(q.get('speed')) || 1, 0.25, 4) : 1;
  const par = Number(def.par) || 120;
  api.area.classList.add('nr-area');
  api.stage.classList.add('stage--nr');
  if (!hasWebGL2() || (debug && q.has('nogl'))) return noGL(api, L('This browser or device has WebGL 2 switched off or does not support it.', 'В этом браузере или на этом устройстве WebGL 2 выключен или не поддерживается.'));

  // ---------- renderer and world ----------
  const view = h('div', { class: 'nr-view' });
  const canvas = h('canvas', { class: 'nr-canvas', role: 'img', 'aria-label': L(`3D view of ${tr(lv.name)}`, `3D-вид: ${tr(lv.name)}`) });
  view.append(canvas);
  api.area.append(view);
  let R = null;
  let W = null;
  try {
    R = render.createRenderer(canvas, { quality: readQuality(), reducedMotion: !motion });
    R.setTheme(def.theme || 'neon');
    W = buildWorld(def, { R, models: wants6(def) ? modelsWith6(models) : models, render });
  } catch (err) {
    console.error('Neon Rift could not start:', err);
    let gl0 = null;
    try { gl0 = R && R.renderer && R.renderer.getContext(); } catch { gl0 = null; }
    try { W?.dispose(); } catch { /* ignore */ }
    try { R?.dispose(); } catch { /* ignore */ }
    try { if (gl0 && !gl0.isContextLost()) gl0.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* ignore */ }
    view.remove();
    return noGL(api, R ? L('The level could not be built in this browser.', 'В этом браузере не удалось построить уровень.') : L('This browser could not start WebGL 2.', 'Этот браузер не смог запустить WebGL 2.'));
  }
  const fx = R.fx || {};
  const scene = R.scene;
  const camera = R.camera;
  // sound (audio.js): voice-over, sampled effects, ambience per biome; the shell's synth plays until files are in
  const au = createAudio({ sfx, lv, def, W, falls: () => falls });

  // ---------- heroes ----------
  const ids = (W.heroes && W.heroes.length ? W.heroes : def.heroes || ['vera']).filter((id) => HEROES[id]);
  // the motion layer (motion.js) feels the level through rays: the ground under every foot, walls for a limp body
  const mo3 = new THREE.Vector3(); const md3 = new THREE.Vector3();
  MO.env.calm = reducedMotion(); MO.env.t = 0;
  MO.env.cast = (x, y, z, dx, dy, dz, len) => {
    const hit = W.raycast(mo3.set(x, y, z), md3.set(dx, dy, dz), len);
    if (!hit) return -1;
    MO.N.x = hit.normal.x; MO.N.y = hit.normal.y; MO.N.z = hit.normal.z;
    return hit.dist;
  };
  const heroes = ids.map((id) => {
    const S = heroStats(id, HEROES[id]);   // with the equipment the player wears (economy.js)
    const model = makeRigHero(id, models.makeHero);   // the Blender hero (the procedural one until it loads)
    const root = model.root;              // ours: position (feet) and rotation.y; the model animates its children
    root.name = 'hero-' + id;
    scene.add(root);
    return {
      id, S, model, root, alive: true, active: false, hearts: S.hearts, deadT: 0, onRevive: null,
      body: { id, pos: new THREE.Vector3(), vel: new THREE.Vector3(), radius: S.radius, height: S.height, heavy: S.heavy,
        pushing: false, grounded: false, ceiling: false, wall: null, ground: null },
      yaw: 0, yawVis: 0, inv: 0, hurtT: 0, sinceGround: 0, jumpBuf: 0, jumped: false, cut: false, doubleT: 0,
      airJumps: S.airJumps, dashReady: true, dashT: 0, dashCd: 0, dashDir: new THREE.Vector3(), dashGround: false, trail: null,
      dashFrom: new THREE.Vector3(), lastDash: 0,
      kickT: 0, kickCd: 0, kickHit: false, rollT: 0, slideT: 0, slideV: 0, slideHit: 0, moveDir: new THREE.Vector3(), guard: false,
      glideFuel: GLIDE_TIME, gliding: false, pound: null, poundT: 0, zapT: 0, zapCd: 0, sniffCd: 0,
      speedSm: 0, prev: new THREE.Vector3(), hintShown: false, pw: { shield: 0, speed: 0, magnet: 0, blaster: 0, scatter: 0, rail: 0, frost: 0, nova: 0, arc: 0 }, ammo: 0, bag: {}, guns: new Map(), recoil: 0, swapT: 0,
      s: { speed: 0, vy: 0, grounded: true, action: 'idle', active: false, blink: false, guard: false, wind: null, want: 0, gdx: 0, gdy: 0, gdz: 0, hitN: 0, hitX: 0, hitZ: 0, hitT: 9, hitBig: false, face: 0, faceTop: 0 },
      ride: null, rideX: 0, rideY: 0, rideZ: 0, stepT: 0,
    };
  });
  nearFade(scene);
  // coins and power-ups (levels.js places them; pickups.js draws them and reports pick-ups)
  let pk = null;
  let live = null;              // living.js: physics props, critters, depth, puzzles, economy (created below)
  let build = null;             // build.js: construction — the Hideout, joint missions, build spots, materials (created below)
  try { pk = createPickups({ scene, def }); } catch (err) { console.warn('Neon Rift: pick-ups off', err); }
  const pwLeft = (hh, kind) => (hh.pw && hh.pw[kind]) || 0;
  // the weapon a hero holds (the last one picked up that still has time), or null
  const weaponOf = (hh) => (hh.weapon && hh.ammo > 0 && pwLeft(hh, hh.weapon) > 0 ? hh.weapon : null);
  // the arsenal: every gun a hero picks up stays in the bag with its own rounds; one is in hand.
  // A new gun goes straight into the hand; more of the same gun just adds rounds (up to three magazines).
  const stow = (hh) => { if (hh.weapon) hh.bag[hh.weapon] = hh.ammo; };
  const owned = (hh) => { stow(hh); return GUN_ORDER.filter((k) => (hh.bag[k] || 0) > 0); };
  function draw(hh, kind, quiet) {
    for (const w of WEAPONS) hh.pw[w] = 0;
    hh.weapon = kind; hh.ammo = hh.bag[kind] || 0;
    if (hh.ammo > 0) hh.pw[kind] = POWER[kind].time;
    hh.swapT = 0.28; hh.zapCd = Math.max(hh.zapCd, 0.2);
    if (!quiet) { sfx.tone(520, 0.05, 'square', 0.025); sfx.tone(780, 0.06, 'square', 0.02, 0, 0.06); }
  }
  function giveWeapon(hh, kind, rounds) {
    const g = GUNS[kind];
    if (!g) return;
    stow(hh);
    hh.bag[kind] = Math.min(g.ammo * 3, (hh.bag[kind] || 0) + (rounds || g.ammo));
    draw(hh, kind, true);
  }
  // next (or previous) gun that still has rounds
  function switchGun(hh, dir = 1) {
    if (!hh || !hh.alive) return false;
    const list = owned(hh);
    if (!list.length) { toast(api.toasts, L(`${nm(hh)} has no guns yet — they float on the level, glowing.`, `${nm(hh)}: оружия пока нет — оно парит и светится на уровне.`), 'info', 1800); return false; }
    if (list.length === 1 && hh.weapon === list[0] && hh.ammo > 0) { toast(api.toasts, L(`Only the ${tr(POWER[list[0]].name).toLowerCase()} in the bag.`, `В сумке только одно оружие: ${tr(POWER[list[0]].name)}.`), 'info', 1400); return false; }
    const i = list.indexOf(hh.weapon);
    const next = list[(i < 0 ? 0 : i + (dir < 0 ? list.length - 1 : 1)) % list.length];
    draw(hh, next);
    toast(api.toasts, `${nm(hh)}: ${tr(POWER[next].name)} — ${hh.ammo} ${plural(hh.ammo, ROUNDS)}.`, 'info', 1200);
    shownPowers = '';
    return true;
  }
  function spendRound(hh, wk) {
    hh.ammo = Math.max(0, hh.ammo - 1);
    hh.bag[wk] = hh.ammo;
    hh.recoil = Math.min(1, hh.recoil + (wk === 'rail' || wk === 'nova' ? 1 : wk === 'scatter' ? 0.8 : 0.45));
    if (hh.ammo > 0) return;
    hh.pw[wk] = 0;
    const left = owned(hh);
    if (left.length) {
      draw(hh, left[0]);
      toast(api.toasts, L(`${nm(hh)}: ${tr(POWER[wk].name)} empty — switched to the ${tr(POWER[left[0]].name).toLowerCase()}.`, `${nm(hh)}: ${tr(POWER[wk].name)} — пусто. Теперь в руках: ${tr(POWER[left[0]].name)}.`), 'info', 1800);
      return;
    }
    toast(api.toasts, L(`${nm(hh)}: out of ammo — find more, or another gun.`, `${nm(hh)}: заряды кончились — найди ещё или другое оружие.`), 'bad', 2000);
    sfx.tone(220, 0.12, 'square', 0.03); sfx.tone(160, 0.12, 'square', 0.03, 0, 0.1);
  }
  // the gun in a hero's hand: one model per gun kind, placed at the hand every frame and kicked back on a shot
  const gunQ = new THREE.Quaternion(); const gunE = new THREE.Euler(0, 0, 0, 'YXZ'); const gunP = new THREE.Vector3();
  function paintGun(hh, dt) {
    const wk = hh.alive ? weaponOf(hh) : null;
    for (const [k, g] of hh.guns) g.visible = k === wk;
    if (!wk) return;
    let g = hh.guns.get(wk);
    if (!g) { g = makeGun(wk); g.scale.setScalar(hh.id === 'brick' ? 1.4 : hh.id === 'pix' ? 0.8 : 1.0); scene.add(g); hh.guns.set(wk, g); }
    g.visible = true;
    hh.recoil = Math.max(0, hh.recoil - dt * 6);
    hh.swapT = Math.max(0, hh.swapT - dt);
    const hand = hh.model.anchors && hh.model.anchors.hand;
    const yaw = hh.yawVis;
    if (hand) hand.getWorldPosition(gunP);
    else gunP.set(hh.body.pos.x + Math.cos(yaw) * 0.3, hh.body.pos.y + hh.S.height * 0.55, hh.body.pos.z - Math.sin(yaw) * 0.3);
    // swap: the new gun swings up from the hip; recoil: back along the barrel and the muzzle kicks up
    const swing = hh.swapT / 0.28;
    gunE.set(-0.18 * hh.recoil + swing * 0.9, yaw, 0);
    gunQ.setFromEuler(gunE);
    g.quaternion.copy(gunQ);
    g.position.copy(gunP);
    g.position.x -= Math.sin(yaw) * (0.07 * hh.recoil);
    g.position.z -= Math.cos(yaw) * (0.07 * hh.recoil);
    g.position.y -= swing * 0.15;
  }
  const coinState = { got: 0, life: 0 };
  // wind: a steady direction with gusts; strength by theme unless the level says otherwise (def.wind m/s,
  // def.windDir rad). It bends tails and cloth, drifts rain and snow, and pushes airborne heroes a little.
  const WIND_BY_THEME = { neon: 1.2, crystal: 0.8, sky: 3.0, lava: 1.4, abyss: 0.6, lab: 0.3, ice: 3.4, falls: 4.2 };
  const wind = { x: 0, z: 0, y: 0, speed: 0, t: (+api.index || 0) * 13.7,
    base: Number.isFinite(def.wind) ? def.wind : (WIND_BY_THEME[def.theme || 'neon'] ?? 1),
    dir: Number.isFinite(def.windDir) ? def.windDir : ((+api.index || 0) * 2.39) % (Math.PI * 2) };
  // ---------- chapter 5: waterfalls and storms, riddles, ambushes, a boss that runs away ----------
  let falls = null;
  const boltFlash = () => { if (!motion) return; flash.classList.remove('on', 'bolt'); void flash.offsetWidth; flash.classList.add('on', 'bolt'); shakeCam(0.12); };
  try { if (def.falls || def.storm) falls = createFalls({ scene, fx, sfx: au.thunderSfx(sfx), def, onBolt: boltFlash }); } catch (err) { if (debug) console.warn('Neon Rift: falls off', err); }
  const ch5 = (() => {
    // riddle: step on the glyph switches in the order the riddle describes; a wrong step resets them and
    // brings a stronger hint (the third hint names the order outright)
    const rb = def.rebus ? { ...def.rebus, seq: [], prev: {}, fails: 0, done: false, resetT: 0 } : null;
    const ambush = (Array.isArray(def.ambush) ? def.ambush : []).map((a) => ({ ...a, done: false }));
    const rn = def.runner ? { ...def.runner, i: 0, pos: toV3(def.runner.path[0], new THREE.Vector3()), from: new THREE.Vector3(), t: 1, model: null, gone: false, said: 0, yaw: 0 } : null;
    if (rn) {
      try { rn.model = models.makeEnemy(rn.kind || 'architect'); scene.add(rn.model.root); rn.model.root.position.copy(rn.pos); rn.model.root.scale.setScalar(rn.scale || 0.8); } catch (err) { rn.model = null; if (debug) console.warn(err); }
    }
    const nearest = (p, r, dyMax = 4) => heroes.some((hh) => hh.alive && Math.hypot(hh.body.pos.x - p.x, hh.body.pos.z - p.z) < r && Math.abs(hh.body.pos.y - p.y) < dyMax);
    const tmp = new THREE.Vector3();
    return {
      rb, ambush, rn,
      update(dt) {
        if (mode !== 'play' || over) return;
        if (rb && !rb.done) {
          if (rb.resetT > 0) { rb.resetT -= dt; if (rb.resetT <= 0) { for (const id of rb.ids) { try { W.setSwitch(id, false); } catch { /* ignore */ } rb.prev[id] = false; } rb.seq = []; } }
          else for (const id of rb.ids) {
            const on = !!W.signal(id);
            if (on && !rb.prev[id]) {
              rb.seq.push(id);
              const k = rb.seq.length - 1;
              if (rb.order[k] !== id) {
                rb.fails++;
                rb.resetT = 0.7;
                if (!au.play('riddle_wrong')) { sfx.tone(180, 0.25, 'square', 0.04); sfx.tone(140, 0.3, 'square', 0.04, 0, 0.18); }
                const hint = tr(rb.hints[Math.min(rb.hints.length - 1, rb.fails - 1)]);
                toast(api.toasts, L(`Wrong order — the glyphs reset. Hint: ${hint}`, `Не тот порядок — глифы сброшены. Подсказка: ${hint}`), 'bad', 5200);
                api.say(L(`Wrong order. Hint: ${hint}`, `Не тот порядок. Подсказка: ${hint}`));
                if (rb.fails === 2 && rb.helper) speak([rb.helper]);
              } else {
                if (!au.play('riddle_step', { rate: 1 + k * 0.122, jitter: 0 })) sfx.tone(520 + k * 140, 0.12, 'triangle', 0.04);
                fx.text?.(toV3(rb.at && rb.at[id] ? rb.at[id] : [0, 0, 0], new THREE.Vector3()).setY(((rb.at && rb.at[id]) || [0, 0, 0])[1] + 1.6), String(k + 1), '#5eead4');
                if (rb.seq.length === rb.order.length) {
                  rb.done = true;
                  try { W.latch(rb.open); } catch { /* ignore */ }
                  sfx.power(); shakeCam(0.2); au.play('door', { vol: 0.9 });
                  showBanner(L('Riddle solved', 'Загадка разгадана'), tr(rb.solved) || L('The way is open.', 'Путь открыт.'));
                  api.say(L('Riddle solved. The way is open.', 'Загадка разгадана. Путь открыт.'));
                  if (rb.outro) speak(rb.outro);
                }
              }
            }
            rb.prev[id] = on;
          }
        }
        for (const a of ambush) {
          if (a.done) continue;
          if (!nearest(tmp.set(a.p[0], a.p[1], a.p[2]), a.r || 4)) continue;
          a.done = true;
          (a.spawn || []).forEach((src, n) => later(() => { if (!over) { try { W.spawnEnemy(src); } catch (err) { if (debug) console.warn(err); } } }, 120 + n * 220));
          showBanner(L('Ambush!', 'Засада!'), tr(a.say) || L('They were waiting for you.', 'Вас тут ждали.'));
          shakeCam(0.35);
          if (!au.play('alert', { vol: 1 })) { sfx.tone(160, 0.3, 'sawtooth', 0.05); sfx.tone(120, 0.4, 'sawtooth', 0.05, 0, 0.2); }
          api.say(L('Ambush!', 'Засада!'));
          if (a.lines) speak(a.lines);
        }
        if (rn && !rn.gone && rn.model) {
          const last = rn.i >= rn.path.length - 1;
          if (rn.t < 1) {
            // flying to the next perch: a hop with a high arc
            rn.t = Math.min(1, rn.t + dt * (rn.speed || 9) / Math.max(1, rn.from.distanceTo(tmp.fromArray(rn.path[rn.i]))));
            const to = tmp.fromArray(rn.path[rn.i]);
            rn.pos.lerpVectors(rn.from, to, rn.t);
            rn.pos.y += Math.sin(rn.t * Math.PI) * 4;
            rn.yaw = Math.atan2(to.x - rn.from.x, to.z - rn.from.z);
            if (rn.t >= 1 && rn.drop && rn.drop[rn.i]) {
              for (const src of rn.drop[rn.i]) { try { W.spawnEnemy(src); } catch { /* ignore */ } }
              fx.shockwave?.(rn.pos.clone(), '#fbbf24', 2);
            }
          } else if (!last && nearest(rn.pos, rn.flee || 9, 8)) {
            rn.from.copy(rn.pos); rn.i++; rn.t = 0;
            const line = (rn.taunts || [])[rn.said++ % Math.max(1, (rn.taunts || []).length)];
            if (line) speak([[rn.speaker || 'magpie', line]]);
            if (!au.play('roar_magpie', { at: rn.pos, vol: 0.8, ref: 8 })) { sfx.tone(980, 0.08, 'triangle', 0.03); sfx.tone(1320, 0.1, 'triangle', 0.03, 0, 0.08); }
          } else if (last && nearest(rn.pos, rn.flee || 9, 8)) {
            // the chase is over: it dives into its nest, where the real fight waits
            rn.gone = true;
            fx.shockwave?.(rn.pos.clone(), '#fbbf24', 3);
            fx.burst?.(rn.pos.clone(), '#fbbf24', 40, 6);
            rn.model.root.visible = false;
            if (rn.end) speak(rn.end);
            if (rn.open) { try { W.latch(rn.open); } catch { /* ignore */ } au.play('door', { vol: 0.9 }); }
          }
          if (!rn.gone) {
            rn.model.root.position.copy(rn.pos);
            // it faces the heroes while it waits, away from them while it flees
            const hh = heroes[active];
            const face = rn.t < 1 ? rn.yaw : Math.atan2(hh.body.pos.x - rn.pos.x, hh.body.pos.z - rn.pos.z);
            rn.model.root.rotation.y = face;
            try { rn.model.update(clock, dt, { state: rn.t < 1 ? 'chase' : 'alert', hp01: 1, phase: 1 }); } catch { /* ignore */ }
          }
        }
      },
      dispose() { if (rn && rn.model) { try { rn.model.dispose?.(); } catch { /* ignore */ } rn.model.root.removeFromParent(); } },
    };
  })();
  function updWind(dt) {
    wind.t += dt;
    const t = wind.t;
    const gust = 0.62 + 0.3 * Math.sin(t * 0.37) * Math.sin(t * 1.13 + 1.0) + 0.25 * Math.max(0, Math.sin(t * 0.21 + 2.0)) ** 6;
    const d = wind.dir + 0.35 * Math.sin(t * 0.11) + 0.12 * Math.sin(t * 0.53);
    wind.speed = wind.base * gust;
    wind.x = Math.sin(d) * wind.speed; wind.z = Math.cos(d) * wind.speed;
    try { R.setWind?.(wind.x, wind.z, dt); } catch { /* ignore */ }
  }
  // set dressing along the floor edges (visual only); its density follows the quality tier
  let decor = null;
  try { decor = buildDecor({ scene, def, theme: def.theme || 'neon', seed: (+api.index || 0) + 1, quality: R.quality }); } catch (err) { if (debug) console.warn('Neon Rift: decor off', err); }
  // environment art (environment.js): Blender-baked surface materials, modelled props, mist and floor AO
  let env = null;
  try { env = createEnvironment({ R, W, def, scene, camera, index: api.index || 0, touch: touchFirst(), debug }); } catch (err) { console.warn('Neon Rift: environment off', err); }
  let decorQ = R.quality;
  // what is left of enemies: ichor, shell chunks, plates, oil, smoke
  let debris = null;
  try {
    debris = createDebris({ scene, fx, raycast: (o, d, m) => W.raycast(o, d, m), world: W, camera, sfx, def, falls, tier: R.quality, touch: touchFirst(),
      dust: R._dust, wind, heroes: () => heroes });
  } catch (err) { if (debug) console.warn('Neon Rift: debris off', err); }
  // ---------- the arena: one hero against wave after wave ----------
  const arena = def.arena ? (() => {
    const A = def.arena;
    const s = { wave: 0, state: 'prep', t: 6, queue: [], spawnT: 0, live: [], frags: 0, picked: false };
    const WEAP = ['scatter', 'rail', 'arc', 'frost', 'nova', 'blaster'];
    const pickEl = h('div', { class: 'nr-arena-pick', role: 'group', 'aria-label': L('Choose your fighter', 'Выбери бойца') },
      h('p', null, lbl({ en: 'Choose your fighter', ru: 'Выбери бойца' })),
      ...['vera', 'pix', 'brick'].map((id, i) => {
        const b = h('button', { class: 'g-btn nr-arena-hero nr-arena-hero--' + id + (def.heroes[0] === id ? ' on' : ''), type: 'button' }, h('span', { class: 'g-key' }, String(i + 1)), ' ', lbl(HEROES[id].name));
        b.addEventListener('click', () => arenaApi.pick(id));
        return b;
      }));
    const rnd = (a) => a[Math.floor(Math.random() * a.length)];
    function waveList(n) {
      const L = [];
      const crawl = Math.min(14, 3 + n * 2); const swift = n >= 2 ? Math.min(8, Math.floor(n * 0.9)) : 0;
      const brute = n >= 3 ? Math.min(5, Math.floor((n - 1) / 2)) : 0; const drones = n >= 4 ? Math.min(4, Math.floor((n - 2) / 3)) : 0;
      for (let i = 0; i < crawl; i++) L.push({ type: 'crawler' });
      for (let i = 0; i < swift; i++) L.push({ type: 'crawler', variant: 'swift' });
      for (let i = 0; i < brute; i++) L.push({ type: 'crawler', variant: 'brute' });
      for (let i = 0; i < drones; i++) L.push({ type: 'sentry' });
      if (n >= 5 && n % 3 === 2) L.push({ type: 'turret' });
      for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; }
      return L;
    }
    function spawnNext() {
      const q = s.queue.shift();
      if (!q || typeof W.spawnEnemy !== 'function') return;
      let src;
      if (q.type === 'sentry') {
        const r = 9; const a0 = Math.random() * Math.PI * 2;
        const path = [0, 1, 2, 3].map((k) => [Math.cos(a0 + k * Math.PI / 2) * r, 4.2, Math.sin(a0 + k * Math.PI / 2) * r]);
        src = { type: 'sentry', p: path[0], path, speed: 2.2, range: 16, fov: 120, mode: 'loop' };
      } else if (q.type === 'turret') {
        const p = rnd(A.turrets);
        src = { type: 'turret', p, range: 18, rate: 1.2 };
      } else {
        const p = rnd(A.spawns);
        src = { type: 'crawler', variant: q.variant, p: [p[0] + (Math.random() - 0.5) * 2, p[1], p[2] + (Math.random() - 0.5) * 2], range: 40 };
      }
      let e = null;
      try { e = W.spawnEnemy(src); } catch (err) { if (debug) console.warn(err); }
      if (e) s.live.push(e);
    }
    function startWave() {
      s.wave++; s.state = 'fight';
      s.queue = waveList(s.wave); s.spawnT = 0;
      bar.set('wave', String(s.wave), 'bump');
      showBanner(L(`Wave ${s.wave}`, `Волна ${s.wave}`), s.wave === 1 ? L('Here they come.', 'Начинается.') : `${s.queue.length} ${plural(s.queue.length, ENEMIES)}`);
      sfx.tone(196, 0.3, 'sawtooth', 0.05); sfx.tone(294, 0.4, 'sawtooth', 0.05, 0, 0.18);
      shakeCam(0.35);
      api.say(L(`Wave ${s.wave}.`, `Волна ${s.wave}.`));
    }
    function reward() {
      const hh = heroes[0];
      if (hh.alive && hh.hearts < hh.S.hearts) { hh.hearts++; paintHearts(0, false); }
      const drops = A.drops.slice().sort(() => Math.random() - 0.5);
      try {
        pk?.spawn(WEAP[(s.wave - 1) % WEAP.length], toV3(drops[0], new THREE.Vector3()));
        pk?.spawn('ammo', toV3(drops[1], new THREE.Vector3()));
        if (s.wave % 3 === 0) pk?.spawn('shield', toV3(drops[2], new THREE.Vector3()));
      } catch { /* ignore */ }
      toast(api.toasts, L(`Wave ${s.wave} cleared! +1 ♥, a new weapon and ammo on the plate.`, `Волна ${s.wave} отбита! +1 ♥, новое оружие и патроны на плите.`), 'good', 2600);
      sfx.power();
    }
    const arenaApi = {
      el: pickEl,
      state: s,
      canPick: () => s.state === 'prep' && s.wave === 0,
      pick(id) {
        if (!arenaApi.canPick()) return;
        try { window.localStorage.setItem(ARENA_KEY, id); } catch { /* ignore */ }
        if (id === def.heroes[0]) { s.t = Math.min(s.t, 0.6); return; }
        api.restart?.();
      },
      frag() { s.frags++; bar.set('frags', String(s.frags), 'bump'); },
      score() { return s.frags * 50 + Math.max(0, s.wave - 1) * 500 + coinState.got * 10; },
      update(dt) {
        if (over || mode !== 'play') return;
        if (s.state === 'prep' || s.state === 'rest') {
          s.t -= dt;
          pickEl.hidden = !(s.state === 'prep' && s.wave === 0);
          if (s.t <= 0) { pickEl.hidden = true; startWave(); }
          return;
        }
        if (s.queue.length) { s.spawnT -= dt; if (s.spawnT <= 0) { s.spawnT = Math.max(0.25, 0.75 - s.wave * 0.03); spawnNext(); } return; }
        s.live = s.live.filter((e) => e.alive);
        if (!s.live.length) { s.state = 'rest'; s.t = 5; reward(); }
      },
      over(who) {
        if (over) return;
        over = true;
        const score = arenaApi.score();
        const hh = heroes[0];
        try { W.clearShots?.(); } catch { /* ignore */ }
        showBanner(L('Run over', 'Забег окончен'), L(`${nm(hh)} held out until wave ${s.wave}`, `${nm(hh)} ${gx(hh, 'продержался', 'продержалась')} до волны ${s.wave}`));
        api.finish({
          endlessDone: true, score, delay: 2200,
          title: L(`Wave ${s.wave}`, `Волна ${s.wave}`),
          say: L(`${nm(hh)} held out until wave ${s.wave} with ${s.frags} ${plural(s.frags, FRAGS)}. Your best score stays in this browser.`,
            `${nm(hh)} ${gx(hh, 'продержался', 'продержалась')} до волны ${s.wave}: ${s.frags} ${plural(s.frags, FRAGS)}. Лучший результат сохранится в этом браузере.`),
          stats: [[L('Wave', 'Волна'), String(s.wave)], [L('Frags', 'Фраги'), String(s.frags)], [L('Fighter', 'Боец'), nm(hh)], [L('Time', 'Время'), fmtTime(st.time)], [L('Coins', 'Монеты'), String(coinState.got)]],
        });
      },
    };
    return arenaApi;
  })() : null;
  // the last shot's direction: blood and debris fly the way the shot went
  // (wk: the gun, or 'zap'; at: where the last explosion went off)
  const shot = { dir: new THREE.Vector3(0, 0, 1), t: -9, wk: '', at: null };
  const PUSH_K = { scatter: 5, rail: 9, nova: 8, frost: 1.5, slide: 6, kick: 7 };
  const hitBits = (h, end) => {
    if (h && h.kind === 'enemy') MO.push(end.x, end.y, end.z, shot.dir.x, shot.dir.y, shot.dir.z, PUSH_K[shot.wk] || 3.5);
    if (debris && h && h.kind === 'enemy' && h.ref && (h.effect === 'stun' || h.effect === 'damage')) debris.hit(end, h.ref.type, h.ref.variant, shot.dir, shot.wk);
  };
  // the target reticle: a ring over whatever the next shot would hit (Vera, or anyone with a blaster)
  const reticle = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const c = cv.getContext('2d');
    c.strokeStyle = '#ffffff'; c.lineWidth = 7;
    c.beginPath(); c.arc(64, 64, 44, 0, Math.PI * 2); c.stroke();
    c.lineWidth = 9;
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; c.beginPath(); c.moveTo(64 + Math.cos(a) * 30, 64 + Math.sin(a) * 30); c.lineTo(64 + Math.cos(a) * 58, 64 + Math.sin(a) * 58); c.stroke(); }
    const tex = new THREE.CanvasTexture(cv);
    const mat = new THREE.SpriteMaterial({ map: tex, color: '#5ee7ff', transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
    const sp = new THREE.Sprite(mat);
    sp.renderOrder = 10; sp.visible = false; sp.userData.nearFade = true;
    scene.add(sp);
    return { sp, mat, tex };
  })();
  const retDir = new THREE.Vector3(); const retFrom = new THREE.Vector3();
  // small-feature culling: a world object whose bounding sphere would cover only a few pixels is moved to
  // layer 1, which the camera (and the shadow camera) do not draw. It leaves .visible alone, which the world
  // uses for its own state (open doors, dead enemies). Re-checked a few times a second.
  const culler = (() => {
    // per mesh, so a laser's tiny housings drop out far away while its long beam stays
    const list = [];
    const SKIP = /^prop:(shard|portal|checkpoint|gate)/;
    const group = W.group || null;
    const sp = new THREE.Sphere();
    if (group) {
      group.updateMatrixWorld(true);
      for (const ch of group.children) {
        if (SKIP.test(ch.name || '') || /^static|^surface/.test(ch.name || '')) continue;
        ch.traverse((o) => {
          if (!(o.isMesh || o.isSprite || o.isPoints || o.isLine) || o.isInstancedMesh) return;
          const g = o.geometry;
          if (!g) return;
          if (!g.boundingSphere) g.computeBoundingSphere();
          if (!g.boundingSphere) return;
          sp.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
          if (sp.radius > 3) return;                     // long or big parts stay
          list.push({ o, c: g.boundingSphere.center.clone(), r: g.boundingSphere.radius, culled: false });
        });
      }
    }
    let t = 0;
    const c = new THREE.Vector3(); const sc = new THREE.Vector3();
    const api = {
      n: list.length,
      culled: 0,
      update(dt) {
        t -= dt;
        if (t > 0 || !list.length) return;
        t = 0.2;
        const camObj = R.camera;
        const k = (R.renderer.domElement.clientHeight || 600) / (2 * Math.tan((camObj.fov * Math.PI) / 360));
        const minPx = R.quality === 'low' ? 11 : R.quality === 'medium' ? 8 : 6;
        let n = 0;
        for (const e of list) {
          c.copy(e.c).applyMatrix4(e.o.matrixWorld);
          sc.setFromMatrixScale(e.o.matrixWorld);
          const r = e.r * Math.max(sc.x, sc.y, sc.z);
          const d = c.distanceTo(camObj.position);
          const cull = d > 10 && (r / d) * k < minPx;
          if (cull) n++;
          if (cull === e.culled) continue;
          e.culled = cull;
          e.o.layers.set(cull ? 1 : 0);
        }
        api.culled = n;
      },
    };
    return api;
  })();
  function paintReticle(t) {
    const hh = heroes[active];
    const wk = weaponOf(hh);
    const blast = !!wk;
    const can = hh.alive && mode === 'play' && (blast || hh.S.glide) && typeof W.aim === 'function';
    let a = null;
    if (can) {
      const b = hh.body;
      retFrom.set(b.pos.x, b.pos.y + hh.S.height * 0.68, b.pos.z);
      for (const yaw of [cam.yaw, hh.yawVis]) {
        retDir.set(Math.sin(yaw), 0.12, Math.cos(yaw)).normalize();
        try { a = W.aim(retFrom, retDir, blast ? GUNS[wk].range : ZAP_RANGE, 34); } catch { a = null; }
        if (a && a.point) break;
      }
    }
    const show = !!(a && a.point && a.kind === 'enemy');
    reticle.sp.visible = show;
    if (!show) return;
    reticle.sp.position.copy(a.point);
    const s = 0.9 + Math.min(1.4, a.dist * 0.05) + Math.sin(t * 8) * 0.05;
    reticle.sp.scale.set(s, s, 1);
    reticle.mat.color.set(blast ? POWER[wk].color : '#5ee7ff');
    reticle.mat.rotation = t * 1.5;
  }
  let active = 0;
  heroes[0].active = true;
  const heroIndex = (id) => heroes.findIndex((hh) => hh.id === id);
  const st = { time: 0, respawns: 0, teamWipes: 0, enemies: 0, zaps: 0, hits: 0, shards: 0 };
  let mode = 'intro';           // 'intro' → 'play' → 'won'
  let paused = false;
  let over = false;
  let clock = 0;
  let N = null;                 // online.js: this level's link to an online room (null when playing alone or on one screen)
  let needRender = true;
  const timers = new Set();
  const later = (fn, ms) => { const id = window.setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };

  // shards from the level file (for Pix's nose); the world counts the real ones
  const shardList = (def.items || []).filter((it) => it.type === 'shard').map((it) => ({ pos: toV3(it.p).add(new THREE.Vector3(0, 0.6, 0)), taken: false }));

  // ---------- spawn points ----------
  const cp = { pos: toV3(W.spawn && W.spawn.pos), yaw: (W.spawn && W.spawn.yaw) || 0 };
  const tA = new THREE.Vector3();
  const tB = new THREE.Vector3();
  const tC = new THREE.Vector3();
  const tD = new THREE.Vector3();
  const DOWN = new THREE.Vector3(0, -1, 0);
  const SPOTS = [[0, 0], [1.35, 0], [-1.35, 0], [0, -1.35], [0, 1.35], [1.35, -1.35], [-1.35, -1.35]];
  // A free, supported spot near base for hero number idx (side by side), written into out.
  function spotNear(base, yaw, idx, out, self) {
    const rx = -Math.cos(yaw); const rz = Math.sin(yaw);   // right of a hero facing yaw
    const fx2 = Math.sin(yaw); const fz2 = Math.cos(yaw);
    for (let k = 0; k < SPOTS.length; k++) {
      const [ox, oz] = SPOTS[(idx + k) % SPOTS.length];
      tA.set(base.x + rx * ox + fx2 * oz, base.y + 1.2, base.z + rz * ox + fz2 * oz);
      let hit = null;
      try { hit = W.raycast(tA, DOWN, 3); } catch { hit = null; }
      if (!hit || Math.abs(hit.point.y - base.y) > 1.3) continue;
      let clear = true;
      for (const o of heroes) if (o !== self && Math.hypot(o.body.pos.x - tA.x, o.body.pos.z - tA.z) < 0.95 && Math.abs(o.body.pos.y - hit.point.y) < 1.5) clear = false;
      if (!clear) continue;
      return out.set(tA.x, hit.point.y + 0.02, tA.z);
    }
    return out.set(base.x, base.y + 0.05 + idx * 0.02, base.z);
  }
  heroes.forEach((hh, i) => {
    const ws = W.spawn && W.spawn.heroes && W.spawn.heroes[hh.id];
    const hs = def.heroStarts && def.heroStarts[hh.id];
    if (ws) toV3(ws, hh.body.pos);
    else if (hs) toV3(hs, hh.body.pos);
    else spotNear(cp.pos, cp.yaw, i, hh.body.pos, hh);
    hh.yaw = hh.yawVis = cp.yaw;
    hh.prev.copy(hh.body.pos);
    hh.root.position.copy(hh.body.pos);
    hh.root.rotation.y = hh.yawVis;
  });

  // ---------- DOM: HUD over the 3D view ----------
  const timeEl = h('span', null, '0:00');
  const parEl = h('span', { class: 'nr-par' }, lbl({ en: `par ${fmtTime(par)}`, ru: `норма ${fmtTime(par)}` }));
  const bar = hud(view, def.arena ? [
    ['wave', lbl({ en: 'Wave', ru: 'Волна' }), '—'],
    ['frags', lbl({ en: 'Frags', ru: 'Фраги' }), '0'],
  ] : def.build ? [['lv', lbl(def.build.label || { en: 'Build', ru: 'Стройка' }), lbl(lv.name)]] : [
    ['lv', lbl({ en: 'Level', ru: 'Уровень' }), String(api.index + 1)],
    ['shards', lbl({ en: 'Shards', ru: 'Осколки' }), `0/${W.shardsTotal || 0}`],
    ...(pk && pk.total ? [['coins', lbl({ en: 'Coins', ru: 'Монеты' }), `0/${pk.total}`]] : []),
    ['time', lbl({ en: 'Time', ru: 'Время' }), h('span', { class: 'nr-time' }, timeEl, parEl)],
  ], () => api.quit());
  const pauseIc = h('span', { class: 'nr-pause-ic', 'aria-hidden': 'true' }, '❚❚');
  const pauseTxt = h('span', { class: 'nr-pause-t' }, L('Pause', 'Пауза'));
  const pauseBtn = h('button', { class: 'g-btn g-btn--ghost nr-pausebtn', type: 'button', 'aria-label': L('Pause', 'Пауза'), title: L('Pause (P)', 'Пауза (P)') }, pauseIc, pauseTxt, h('span', { class: 'g-key' }, 'P'));
  pauseBtn.addEventListener('click', () => { togglePause(); if (!paused) api.stage.focus({ preventScroll: true }); });
  const qBtn = h('button', { class: 'g-btn g-btn--ghost nr-qbtn', type: 'button', title: L('Graphics quality', 'Качество графики') });
  qBtn.addEventListener('click', () => { cycleQuality(); api.stage.focus({ preventScroll: true }); });
  const coopBtn = h('button', { class: 'g-btn g-btn--ghost nr-coopbtn', type: 'button', title: L('Two players on one screen (C)', 'Два игрока на одном экране (C)'), 'aria-pressed': 'false' }, '2P ', h('span', { class: 'g-key' }, 'C'));
  coopBtn.addEventListener('click', () => { setCoop(!coop); api.stage.focus({ preventScroll: true }); });
  if (heroes.length < 2) coopBtn.hidden = true;
  bar.el.querySelector('.hud-quit')?.prepend(pauseBtn, qBtn, coopBtn);

  // hero cards: portrait, name, hearts, key; a tap or click switches
  const cards = heroes.map((hh, i) => {
    const hearts = h('span', { class: 'nr-hearts', 'aria-hidden': 'true' });
    for (let k = 0; k < hh.S.hearts; k++) hearts.append(h('i', { class: 'nr-heart' }, '♥'));
    const el = h('button', { class: `nr-card nr-card--${hh.id}`, type: 'button', title: `${nm(hh)} (${i + 1})` },
      faceCanvas(hh.id, 44),
      h('span', { class: 'nr-card-t' }, h('span', { class: 'nr-card-n' }, lbl(hh.S.name)), hearts),
      h('span', { class: 'g-key nr-card-k' }, String(i + 1)));
    el.addEventListener('click', () => { select(i); api.stage.focus({ preventScroll: true }); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    return { el, hearts };
  });
  const teamEl = h('div', { class: 'nr-team' + (heroes.length === 1 ? ' nr-team--solo' : ''), role: 'group', 'aria-label': L('Heroes', 'Герои') }, cards.map((c) => c.el));
  const hintEl = h('div', { class: 'nr-hint', 'aria-hidden': 'true' });
  const meter = h('i', { class: 'nr-meter-fill' });
  const meterEl = h('span', { class: 'nr-meter' }, meter);
  const portalN = h('b', null, '0');
  const portalEl = h('div', { class: 'nr-portal', 'aria-hidden': 'true' }, h('span', { class: 'nr-portal-ic' }, '◎'), ' ', lbl({ en: 'portal', ru: 'портал' }), ' ', portalN, `/${heroes.length}`);
  const banner = h('div', { class: 'nr-banner', 'aria-hidden': 'true' },
    h('p', { class: 'g-kicker' }, lvLabel()),
    h('h3', null, tr(lv.title || lv.name)),
    lv.blurb ? h('p', { class: 'nr-banner-sub' }, tr(lv.blurb)) : null,
    h('p', { class: 'nr-skip' }, touchFirst() ? L('tap to skip', 'коснись, чтобы пропустить') : L('press any key to skip', 'нажми любую клавишу, чтобы пропустить')));
  const flash = h('div', { class: 'nr-flash', 'aria-hidden': 'true' });
  // screen effects: a red edge while the active hero is on the last heart, speed lines in a dash or slide,
  // a colour split on a heavy hit, a ring when the portal opens the way home
  const fxl = h('div', { class: 'nr-fxl', 'aria-hidden': 'true' }, h('i', { class: 'nr-fx-low' }), h('i', { class: 'nr-fx-speed' }), h('i', { class: 'nr-fx-chroma' }), h('i', { class: 'nr-fx-ring' }));
  let hitStop = 0, fxT = 0, bossHp = -1;
  function screenFx(kind, stop) {
    if (!motion) return;
    if (stop && !N) hitStop = Math.max(hitStop, stop);           // a few frames of slow motion sell a heavy hit (never online)
    const el = fxl.querySelector(`.nr-fx-${kind}`);
    if (!el) return;
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    if (kind === 'chroma') { view.classList.remove('nr-split'); void view.offsetWidth; view.classList.add('nr-split'); }
  }
  const cine = h('div', { class: 'nr-cine', 'aria-hidden': 'true' });

  // pause overlay with every control
  const resumeBtn = h('button', { class: 'g-btn g-btn--primary', type: 'button' });
  resumeBtn.addEventListener('click', () => togglePause(false));
  const qBtn2 = h('button', { class: 'g-btn nr-qbtn2', type: 'button' });
  qBtn2.addEventListener('click', () => cycleQuality());
  const ctrl = (k, v) => h('div', { class: 'nr-ctl' }, h('dt', null, k), h('dd', null, v));
  const keyRow = (...ks) => ks.map((k) => (typeof k === 'string' && k.length <= 6 && !k.includes(' ') ? h('span', { class: 'g-key' }, k) : k));
  const fxUi = fxSettingsButtons(debris, { onClick: () => sfx.click() });   // blood on/off, effects quality
  const voiceUi = voiceControls();   // voices on/off and their volume (audio.js)
  const pauseEl = h('div', { class: 'nr-pause', role: 'dialog', 'aria-modal': 'false' });
  function paintPause() {
    voiceUi.paint();
    resumeBtn.textContent = '';
    resumeBtn.append(L('▶ Resume ', '▶ Продолжить '), h('span', { class: 'g-key' }, 'P'));
    pauseEl.setAttribute('aria-label', L('Paused', 'Пауза'));
    pauseEl.textContent = '';
    pauseEl.append(h('div', { class: 'nr-pause-card' },
      h('p', { class: 'g-kicker' }, L('Paused', 'Пауза')),
      h('h3', null, tr(lv.name)),
      h('div', { class: 'nr-pause-cols' },
        h('dl', { class: 'nr-ctls nr-ctls--keys' },
          h('p', { class: 'nr-ctls-h' }, L('Keyboard + mouse', 'Клавиатура и мышь')),
          ctrl(keyRow('WASD', ' / ', '←↑↓→'), L('move', 'ходьба')),
          ctrl(keyRow(L('Space', 'Пробел')), L('jump · hold: higher, Vera glides', 'прыжок · держи: выше, Вера планирует')),
          ctrl(keyRow('E'), L('ability: zap · pound · sniff', 'умение: разряд · удар · нюх')),
          ctrl(keyRow('Shift'), L('Pix dashes', 'рывок Пикс')),
          ctrl(keyRow('V', ' ', 'G', ' ', 'Shift'), L('Vera (new hero): kick · hold to guard · roll, slide at a run', 'Вера (новая): удар ногой · держи — блок · на бегу — кувырок, подкат')),
          ctrl(keyRow('Q'), L('next gun (Shift+Q: previous)', 'след. оружие (Shift+Q: пред.)')),
          ctrl(keyRow('Tab', ' ', '1', '2', '3'), L('switch hero', 'смена героя')),
          ctrl(keyRow('Z', ' ', 'X'), L('turn camera · drag · wheel zooms', 'поворот камеры · тяни · колесо — зум')),
          ctrl(keyRow('P', ' ', 'F', ' ', 'M', ' ', 'Esc'), L('pause · full screen · sound · levels', 'пауза · весь экран · звук · уровни'))),
        h('dl', { class: 'nr-ctls nr-ctls--touch' },
          h('p', { class: 'nr-ctls-h' }, L('Touch', 'Сенсор')),
          ctrl(L('left thumb', 'левый палец'), L('move', 'ходьба')), ctrl(L('JUMP', 'ПРЫЖОК'), L('hold for higher jumps / glide', 'держи — выше / планирование')),
          ctrl(L('ACTION', 'УМЕНИЕ'), L('zap · dash · pound · fire', 'разряд · рывок · удар · огонь')), ctrl(L('GUN', 'ОРУЖИЕ'), L('next gun', 'след. оружие')),
          ctrl(L('SWITCH / portrait', 'СМЕНА / портрет'), L('change hero', 'сменить героя')), ctrl(L('drag · pinch', 'тяни · щипок'), L('camera · zoom', 'камера · зум'))),
        h('dl', { class: 'nr-ctls nr-ctls--pad' },
          h('p', { class: 'nr-ctls-h' }, L('Gamepad', 'Геймпад')),
          ctrl(L('sticks', 'стики'), L('move · camera', 'ходьба · камера')), ctrl('A · X · B', L('jump · ability · dash', 'прыжок · умение · рывок')), ctrl('Y', L('next gun', 'след. оружие')),
          ctrl('LB · RB', L('switch hero', 'смена героя')), ctrl('R3', L('camera behind', 'камера сзади')), ctrl('Start', L('pause', 'пауза')))),
      h('div', { class: 'g-actions nr-pause-actions' }, resumeBtn, qBtn2, ...fxUi.els, voiceUi.el, langSwitch(),
        h('button', { class: 'g-btn g-btn--ghost', type: 'button', onclick: () => api.quit() }, L('All levels', 'Все уровни')))));
  }
  paintPause();
  pauseEl.hidden = true;

  // touch controls: a floating thumb stick on the left, JUMP / ACTION / SWITCH on the right
  const knob = h('div', { class: 'nr-knob' });
  const base = h('div', { class: 'nr-base' }, knob);
  const stickZone = h('div', { class: 'nr-stick', 'aria-hidden': 'true' }, base, h('span', { class: 'nr-stick-hint' }, lbl({ en: 'move', ru: 'ходьба' })));
  const jumpBtn = h('button', { class: 'nr-tb nr-tb--jump', type: 'button', 'aria-label': L('Jump', 'Прыжок') }, h('span', { class: 'nr-tb-ic' }, '▲'), h('span', { class: 'nr-tb-t' }, lbl({ en: 'JUMP', ru: 'ПРЫЖОК' })));
  const actIc = h('span', { class: 'nr-tb-ic' }, '⚡');
  const actTxt = h('span', { class: 'nr-tb-t' }, L('ZAP', 'РАЗРЯД'));
  const actBtn = h('button', { class: 'nr-tb nr-tb--act', type: 'button', 'aria-label': L('Ability', 'Умение') }, actIc, actTxt);
  const swBtn = h('button', { class: 'nr-tb nr-tb--switch', type: 'button', 'aria-label': L('Switch hero', 'Сменить героя') }, h('span', { class: 'nr-tb-ic' }, '⇄'), h('span', { class: 'nr-tb-t' }, lbl({ en: 'SWITCH', ru: 'СМЕНА' })));
  const gunBtn = h('button', { class: 'nr-tb nr-tb--gun', type: 'button', 'aria-label': L('Next gun', 'Следующее оружие') }, h('span', { class: 'nr-tb-ic' }, '⟳'), h('span', { class: 'nr-tb-t' }, lbl({ en: 'GUN', ru: 'ОРУЖИЕ' })));
  // Vera's moves on touch (shown only while a hero with the moves is active): roll / slide, and guard while held
  const rollBtn = h('button', { class: 'nr-tb nr-tb--roll', type: 'button', 'aria-label': L('Roll, or slide at a run', 'Кувырок, на бегу — скольжение') }, h('span', { class: 'nr-tb-ic' }, '↻'), h('span', { class: 'nr-tb-t' }, lbl({ en: 'ROLL', ru: 'КУВЫРОК' })));
  const guardBtn = h('button', { class: 'nr-tb nr-tb--guard', type: 'button', 'aria-label': L('Guard (hold)', 'Блок (удерживать)') }, h('span', { class: 'nr-tb-ic' }, '🛡'), h('span', { class: 'nr-tb-t' }, lbl({ en: 'GUARD', ru: 'БЛОК' })));
  const touchEl = h('div', { class: 'nr-touch' + (heroes.length === 1 ? ' nr-touch--solo' : '') }, stickZone, h('div', { class: 'nr-btns' }, swBtn, gunBtn, guardBtn, rollBtn, actBtn, jumpBtn));
  const tips = h('p', { class: 'nr-tips' });
  function paintTips() {
    tips.textContent = '';
    tips.append(h('span', { class: 'g-key' }, 'WASD'), L(' move · ', ' ходьба · '), h('span', { class: 'g-key' }, L('Space', 'Пробел')), L(' jump · ', ' прыжок · '),
      h('span', { class: 'g-key' }, 'E'), L(' ability · ', ' умение · '), h('span', { class: 'g-key' }, 'Shift'), L(' dash · ', ' рывок · '),
      h('span', { class: 'g-key' }, 'Tab'), L(' switch · drag or ', ' смена · тяни или '), h('span', { class: 'g-key' }, 'Z'), h('span', { class: 'g-key' }, 'X'), L(' camera · ', ' камера · '),
      h('span', { class: 'g-key' }, 'P'), L(' pause · ', ' пауза · '), h('span', { class: 'g-key' }, 'F'), L(' full screen', ' весь экран'));
  }
  paintTips();
  // story: one line of dialogue at a time, with a portrait (click or tap it to move on)
  const talkFace = h('span', { class: 'nr-talk-face' });
  const talkName = h('b', { class: 'nr-talk-n' });
  const talkText = h('span', { class: 'nr-talk-t' });
  const talkEl = h('div', { class: 'nr-talk', 'aria-hidden': 'true' }, talkFace, h('span', { class: 'nr-talk-b' }, talkName, talkText));
  talkEl.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (talk.t > 0) talk.t = 1e-4; });   // skip: the line (and its voice) ends now
  // boss health: name, phase pips, a bar
  const bossName = h('b', { class: 'nr-boss-n' });
  const bossPips = h('span', { class: 'nr-boss-pips' });
  const bossFill = h('i', { class: 'nr-boss-fill' });
  const bossEl = h('div', { class: 'nr-boss', 'aria-hidden': 'true' }, h('span', { class: 'nr-boss-top' }, bossName, bossPips), h('span', { class: 'nr-boss-bar' }, bossFill));
  const powersEl = h('div', { class: 'nr-powers', 'aria-hidden': 'true' });
  // wind gauge: an arrow turned to where the wind blows (relative to the camera) and its speed
  const windArrow = h('b', { class: 'nr-wind-a' }, '➤');
  const windTxt = h('span', null, '');
  const windEl = h('div', { class: 'nr-wind', 'aria-hidden': 'true', title: L('Wind', 'Ветер') }, windArrow, windTxt);
  const waveEl = h('div', { class: 'nr-wave', 'aria-hidden': 'true' });
  view.append(cine, flash, fxl, teamEl, hintEl, portalEl, powersEl, windEl, banner, touchEl, pauseEl, talkEl, bossEl, waveEl);
  if (arena) { arena.el.hidden = true; view.append(arena.el); }
  api.area.append(tips);

  // ---------- input ----------
  const keys = new Set();
  const press = { jump: false, action: false, dash: false, kick: false };
  // ---------- two players on one screen ----------
  // P1: WASD · Space · E · Left Shift · Tab (+ the first gamepad when there are two).
  // P2: arrows · Enter · Right Shift · / · . — or a gamepad (the only one, or the second).
  const press2 = { jump: false, action: false, dash: false };
  const pad2 = { x: 0, y: 0, jump: false, act: false, on: false };
  const gpPrev2 = [];
  const inp2 = { wx: 0, wz: 0, mag: 0, jumpHeld: false, jumpPressed: false, actionPressed: false, actionHeld: false, dashPressed: false, camYaw: 0, camPitch: 0 };
  const COOP_KEY = 'veraqis.neonrift.coop';
  let coop = false;
  let active2 = -1;
  const stick = { id: null, x: 0, y: 0, cx: 0, cy: 0 };
  const look = { dx: 0, dy: 0, zoom: 1 };
  const touches = new Map();
  let pinch = 0;
  let mouse = null;
  let jumpTouch = false;
  const pad = { x: 0, y: 0, cx: 0, cy: 0, zoom: 0, jump: false, act: false, on: false };
  const gpPrev = [];
  const virt = { on: false, x: 0, y: 0, world: false, jump: false, until: 0 };
  let touchUI = touchFirst();
  const inp = { wx: 0, wz: 0, mag: 0, jumpHeld: false, jumpPressed: false, actionPressed: false, dashPressed: false, kickPressed: false, guardHeld: false, camYaw: 0, camPitch: 0 };

  const playing = () => mode === 'play' && !paused && !over && gate !== 1;
  function clearInput() {
    keys.clear(); jumpTouch = false; restStick(); touches.clear(); pinch = 0; mouse = null;
    press.jump = press.action = press.dash = press.kick = false;
    press2.jump = press2.action = press2.dash = false;
    jumpBtn.classList.remove('on'); actBtn.classList.remove('on'); actTouch = false; guardTouch = false;
  }
  function onDown(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || gate === 1) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (mode === 'intro' && !paused && !e.repeat && !['Escape', 'f', 'F', 'm', 'M', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) {
      e.preventDefault(); skipIntro(); return;
    }
    if (!GAME_CODES.has(e.code)) return;
    if (paused) {
      // the pause menu is a normal dialog: Space and Tab work its buttons, P resumes
      if (e.code === 'KeyP' && !e.repeat) { e.preventDefault(); togglePause(false); }
      else if (e.code !== 'Space' && e.code !== 'Tab') e.preventDefault();
      return;
    }
    e.preventDefault();
    // Space would also press whichever button has focus; keep focus on the stage while playing.
    const ae = document.activeElement;
    if (ae && ae !== api.stage && api.stage.contains(ae)) api.stage.focus({ preventScroll: true });
    if (e.code === 'KeyP') { if (!e.repeat) togglePause(); return; }
    keys.add(e.code);
    if (e.repeat) return;
    if (e.code === 'KeyC') { setCoop(!coop); return; }
    if (coop) {
      if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Numpad0') { press2.jump = true; return; }
      if (e.code === 'ShiftRight') { press2.action = true; return; }
      if (e.code === 'Slash') { press2.dash = true; return; }
      if (e.code === 'Period') { cycle2(1); return; }
      if (e.code === 'Comma') { if (active2 >= 0) { switchGun(heroes[active2], 1); shownPowers = ''; } return; }
    }
    if (e.code === 'KeyQ') { switchGun(heroes[active], e.shiftKey ? -1 : 1); paintHint(); return; }
    if (e.code === 'Space') press.jump = true;
    else if (e.code === 'KeyE') press.action = true;
    else if (e.code === 'KeyV') press.kick = true;
    else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') press.dash = true;
    else if (e.code === 'Tab') cycle(e.shiftKey ? -1 : 1);
    else if (/^(Digit|Numpad)[123]$/.test(e.code)) { if (arena && arena.canPick()) arena.pick(['vera', 'pix', 'brick'][Number(e.code.slice(-1)) - 1]); else select(Number(e.code.slice(-1)) - 1); }
  }
  function onUp(e) { keys.delete(e.code); }
  document.addEventListener('keydown', onDown);
  document.addEventListener('keyup', onUp);
  const onBlur = () => { clearInput(); if (N) return; if (mode !== 'won' && !over) togglePause(true); };   // online the world goes on
  window.addEventListener('blur', onBlur);
  const onVis = () => { if (document.hidden) { clearInput(); if (!over && !N) togglePause(true); } };
  document.addEventListener('visibilitychange', onVis);

  // thumb stick: it appears under the thumb and follows it when the thumb runs past the rim
  const STICK_R = 46;
  function restStick() {
    stick.id = null; stick.x = 0; stick.y = 0;
    base.classList.remove('on');
    base.style.left = ''; base.style.top = '';
    knob.style.transform = '';
  }
  function stickMove(e) {
    let dx = e.clientX - stick.cx;
    let dy = e.clientY - stick.cy;
    let dist = Math.hypot(dx, dy);
    if (dist > STICK_R * 1.5) {
      const pull = (dist - STICK_R * 1.5) / dist;
      stick.cx += dx * pull; stick.cy += dy * pull;
      const zr = stickZone.getBoundingClientRect();
      base.style.left = `${Math.round(stick.cx - zr.left)}px`;
      base.style.top = `${Math.round(stick.cy - zr.top)}px`;
      dx = e.clientX - stick.cx; dy = e.clientY - stick.cy; dist = Math.hypot(dx, dy);
    }
    const kk = dist > STICK_R ? STICK_R / dist : 1;
    knob.style.transform = `translate(${(dx * kk).toFixed(1)}px, ${(dy * kk).toFixed(1)}px)`;
    const m = Math.min(1, dist / STICK_R);
    const live = m < 0.14 ? 0 : (m - 0.14) / 0.86;
    stick.x = dist > 0 ? (dx / dist) * live : 0;
    stick.y = dist > 0 ? (-dy / dist) * live : 0;
  }
  stickZone.addEventListener('pointerdown', (e) => {
    if (stick.id != null) return;
    e.preventDefault();
    if (mode === 'intro') { skipIntro(); return; }
    stick.id = e.pointerId;
    try { stickZone.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    const zr = stickZone.getBoundingClientRect();
    const x = clamp(e.clientX - zr.left, 56, Math.max(56, zr.width - 56));
    const y = clamp(e.clientY - zr.top, 56, Math.max(56, zr.height - 56));
    stick.cx = zr.left + x; stick.cy = zr.top + y;
    base.style.left = `${Math.round(x)}px`;
    base.style.top = `${Math.round(y)}px`;
    base.classList.add('on');
    stickMove(e);
  });
  stickZone.addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) stickMove(e); });
  const stickEnd = (e) => { if (e.pointerId === stick.id) restStick(); };
  stickZone.addEventListener('pointerup', stickEnd);
  stickZone.addEventListener('pointercancel', stickEnd);
  stickZone.addEventListener('lostpointercapture', stickEnd);
  // buttons
  const holdBtn = (btn, down, up) => {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (mode === 'intro') { skipIntro(); return; }
      btn.classList.add('on');
      try { btn.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      down();
    });
    const end = () => { btn.classList.remove('on'); if (up) up(); };
    btn.addEventListener('pointerup', end);
    btn.addEventListener('pointercancel', end);
    btn.addEventListener('lostpointercapture', end);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    btn.addEventListener('click', (e) => e.preventDefault());
  };
  holdBtn(jumpBtn, () => { press.jump = true; jumpTouch = true; }, () => { jumpTouch = false; });
  let actTouch = false;
  let guardTouch = false;
  // with a blaster the button fires (and keeps firing while held) — for Pix too, whose button normally dashes
  holdBtn(actBtn, () => {
    const hh = heroes[active];
    if (hh.S.dash && !weaponOf(hh)) press.dash = true; else { press.action = true; actTouch = true; }
  }, () => { actTouch = false; });
  holdBtn(swBtn, () => cycle(1));
  holdBtn(gunBtn, () => { switchGun(heroes[active], 1); paintHint(); });
  holdBtn(rollBtn, () => { press.dash = true; });
  holdBtn(guardBtn, () => { guardTouch = true; }, () => { guardTouch = false; });
  stickZone.addEventListener('contextmenu', (e) => e.preventDefault());
  // the first touch on the stage switches the touch controls on (a touchscreen laptop, say)
  const onAnyPointer = (e) => { if (e.pointerType === 'touch' && !touchUI) { touchUI = true; fit(); } };
  api.stage.addEventListener('pointerdown', onAnyPointer, true);

  // camera: drag on the view (mouse: any button, touch: one finger), pinch or wheel to zoom
  canvas.addEventListener('pointerdown', (e) => {
    if (mode === 'intro') { skipIntro(); e.preventDefault(); return; }
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
    } else {
      mouse = { id: e.pointerId, x: e.clientX, y: e.clientY };
      canvas.classList.add('drag');
    }
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') {
      const t = touches.get(e.pointerId);
      if (!t) return;
      if (touches.size === 1) { look.dx += (e.clientX - t.x) * CAM.touch / CAM.mouse; look.dy += (e.clientY - t.y) * CAM.touch / CAM.mouse; }
      t.x = e.clientX; t.y = e.clientY;
      if (touches.size >= 2) {
        const [a, b] = [...touches.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0 && d > 0) look.zoom *= pinch / d;
        pinch = d;
      }
    } else if (mouse && mouse.id === e.pointerId) {
      look.dx += e.clientX - mouse.x; look.dy += e.clientY - mouse.y;
      mouse.x = e.clientX; mouse.y = e.clientY;
    }
  });
  const lookEnd = (e) => {
    if (e.pointerType === 'touch') { touches.delete(e.pointerId); if (touches.size < 2) pinch = 0; }
    else if (mouse && mouse.id === e.pointerId) { mouse = null; canvas.classList.remove('drag'); }
  };
  canvas.addEventListener('pointerup', lookEnd);
  canvas.addEventListener('pointercancel', lookEnd);
  canvas.addEventListener('lostpointercapture', lookEnd);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  const onWheel = (e) => { e.preventDefault(); if (mode === 'intro') return; look.zoom *= Math.exp(clamp(e.deltaY, -200, 200) * 0.0012); };
  view.addEventListener('wheel', onWheel, { passive: false });
  const onTouchMove = (e) => { e.preventDefault(); };
  view.addEventListener('touchmove', onTouchMove, { passive: false });

  // gamepad: left stick moves, right stick turns the camera, A jump, X ability, B dash, Y next gun, LB/RB switch, R3 recenter, Start pause
  const dz = (v, d = 0.16) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));
  function pollPad() {
    let pads = [];
    try {
      const list = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const g of list) if (g && g.connected) pads.push(g);
    } catch { pads = []; }
    // two players: the second gamepad is P2's; with only one gamepad it is P2's and P1 keeps the keyboard
    let gp = pads[0] || null;
    if (coop) {
      const g2 = pads.length > 1 ? pads[1] : pads[0] || null;
      if (pads.length < 2) gp = null;
      pollPad2(g2);
    } else { pad2.on = false; }
    if (!gp) { pad.on = false; pad.x = pad.y = pad.cx = pad.cy = pad.zoom = 0; pad.jump = false; pad.act = false; return; }
    const b = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
    let ax = gp.axes[0] || 0;
    let ay = gp.axes[1] || 0;
    const m = Math.hypot(ax, ay);
    if (m < 0.18) { ax = 0; ay = 0; } else { const k = Math.min(1, (m - 0.18) / 0.82) / m; ax *= k; ay *= k; }
    const dpad = !(build && build.isOn(1));    // in build mode the d-pad turns and lifts the part (build.js)
    if (dpad && b(14)) ax = -1;
    if (dpad && b(15)) ax = 1;
    if (dpad && b(12)) ay = -1;
    if (dpad && b(13)) ay = 1;
    pad.on = true; pad.x = ax; pad.y = -ay;
    pad.cx = dz(gp.axes[2] || 0); pad.cy = dz(gp.axes[3] || 0);
    pad.zoom = ((gp.buttons[6] && gp.buttons[6].value) || 0) - ((gp.buttons[7] && gp.buttons[7].value) || 0);
    pad.jump = b(0);
    pad.act = b(2);
    for (let i = 0; i < 16; i++) {
      const now = b(i);
      if (now && !gpPrev[i]) {
        if (mode === 'intro' && !paused) skipIntro();
        else if (i === 9) togglePause();
        else if (paused) { if (i === 0) togglePause(false); }
        else if (build && build.padButton(i, 1)) { /* build mode (build.js) */ }
        else if (i === 0) press.jump = true;
        else if (i === 1) press.dash = true;
        else if (i === 2) press.action = true;
        else if (i === 3) { switchGun(heroes[active], 1); paintHint(); }
        else if (i === 11) recenter();
        else if (i === 4) cycle(-1);
        else if (i === 5) cycle(1);
      }
      gpPrev[i] = now;
    }
  }

  function pollPad2(gp) {
    if (!gp) { pad2.on = false; pad2.x = pad2.y = 0; pad2.jump = pad2.act = false; return; }
    const b = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
    let ax = gp.axes[0] || 0; let ay = gp.axes[1] || 0;
    const m = Math.hypot(ax, ay);
    if (m < 0.18) { ax = 0; ay = 0; } else { const k = Math.min(1, (m - 0.18) / 0.82) / m; ax *= k; ay *= k; }
    const dpad2 = !(build && build.isOn(2));
    if (dpad2 && b(14)) ax = -1; if (dpad2 && b(15)) ax = 1; if (dpad2 && b(12)) ay = -1; if (dpad2 && b(13)) ay = 1;
    pad2.on = true; pad2.x = ax; pad2.y = -ay; pad2.jump = b(0); pad2.act = b(2);
    for (let i = 0; i < 16; i++) {
      const now = b(i);
      if (now && !gpPrev2[i]) {
        if (mode === 'intro' && !paused) skipIntro();
        else if (i === 9) togglePause();
        else if (paused) { if (i === 0) togglePause(false); }
        else if (build && build.padButton(i, 2)) { /* build mode (build.js) */ }
        else if (i === 0) press2.jump = true;
        else if (i === 1) press2.dash = true;
        else if (i === 2) press2.action = true;
        else if (i === 3 && active2 >= 0) switchGun(heroes[active2], 1);
        else if (i === 4) cycle2(-1);
        else if (i === 5) cycle2(1);
      }
      gpPrev2[i] = now;
    }
  }
  function readInput2() {
    let x = 0; let y = 0;
    if (pad2.on && (pad2.x || pad2.y)) { x = pad2.x; y = pad2.y; }
    else {
      x = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
      y = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
    }
    const mag = Math.min(1, Math.hypot(x, y));
    const sy = Math.sin(cam.yaw); const cy = Math.cos(cam.yaw);
    inp2.wx = sy * y - cy * x; inp2.wz = cy * y + sy * x;
    const wl = Math.hypot(inp2.wx, inp2.wz);
    if (wl > 1e-6) { inp2.wx /= wl; inp2.wz /= wl; }
    inp2.mag = mag;
    inp2.jumpHeld = keys.has('Enter') || keys.has('NumpadEnter') || keys.has('Numpad0') || pad2.jump;
    inp2.jumpPressed = press2.jump;
    inp2.actionPressed = press2.action;
    inp2.actionHeld = keys.has('ShiftRight') || pad2.act;
    inp2.dashPressed = press2.dash;
    return inp2;
  }
  function readInput() {
    let x = 0;
    let y = 0;
    let world = false;
    if (virt.on && (!virt.until || performance.now() < virt.until)) { x = virt.x; y = virt.y; world = virt.world; }
    else {
      virt.on = false;
      if (stick.id != null && (stick.x || stick.y)) { x = stick.x; y = stick.y; }
      else if (pad.on && (pad.x || pad.y)) { x = pad.x; y = pad.y; }
      else {
        const ar = !coop;     // in two-player mode the arrows belong to P2
        x = (keys.has('KeyD') || (ar && keys.has('ArrowRight')) ? 1 : 0) - (keys.has('KeyA') || (ar && keys.has('ArrowLeft')) ? 1 : 0);
        y = (keys.has('KeyW') || (ar && keys.has('ArrowUp')) ? 1 : 0) - (keys.has('KeyS') || (ar && keys.has('ArrowDown')) ? 1 : 0);
      }
    }
    const mag = Math.min(1, Math.hypot(x, y));
    if (world) { inp.wx = x; inp.wz = y; }
    else {
      const sy = Math.sin(cam.yaw); const cy = Math.cos(cam.yaw);
      inp.wx = sy * y - cy * x;      // forward (sin, cos) · y + right (−cos, sin) · x
      inp.wz = cy * y + sy * x;
    }
    const wl = Math.hypot(inp.wx, inp.wz);
    if (wl > 1e-6) { inp.wx /= wl; inp.wz /= wl; }
    inp.mag = mag;
    inp.jumpHeld = keys.has('Space') || jumpTouch || pad.jump || virt.jump;
    inp.jumpPressed = press.jump;
    inp.actionPressed = press.action;
    inp.actionHeld = keys.has('KeyE') || actTouch || pad.act;
    inp.dashPressed = press.dash;
    inp.kickPressed = press.kick;
    inp.guardHeld = keys.has('KeyG') || guardTouch;
    inp.camYaw = ((keys.has('KeyZ') ? 1 : 0) - (keys.has('KeyX') ? 1 : 0)) * CAM.keyYaw - pad.cx * CAM.padYaw;
    inp.camPitch = pad.cy * CAM.padPitch;
    return inp;
  }

  // ---------- camera ----------
  const cam = {
    yaw: cp.yaw, pitch: CAM.pitch, dist: touchUI ? CAM.distTouch : CAM.dist, cur: 6, pitchAdj: 0,
    focus: new THREE.Vector3(), disp: new THREE.Vector3(), ahead: new THREE.Vector3(),
    fvx: { v: 0 }, fvy: { v: 0 }, fvz: { v: 0 }, manualT: 0, trauma: 0, groundY: 0,
    swoop: null, blend: null, lookAt: new THREE.Vector3(), dip: 0, dipV: 0, doomT: 0,
  };
  function dipCam(k) { if (motion) cam.dipV -= 1.6 * k; }
  const swoopFrom = new THREE.Vector3();
  const blendPos = new THREE.Vector3();
  const blendLook = new THREE.Vector3();
  const camDir = new THREE.Vector3();
  const camRight = new THREE.Vector3();
  const rayDir = new THREE.Vector3();
  function focusTarget(hh, out) { return out.set(hh.body.pos.x, hh.body.pos.y + hh.S.eye, hh.body.pos.z); }
  function snapCamera() {
    const hh = heroes[active];
    focusTarget(hh, cam.focus);
    cam.groundY = hh.body.pos.y;
    cam.fvx.v = cam.fvy.v = cam.fvz.v = 0;
    cam.ahead.set(0, 0, 0);
    cam.swoop = null;
    cam.doomT = 0;
    cam.cur = cam.dist * hh.S.cam;
  }
  function startSwoop() {
    const hh = heroes[active];
    if (!motion) { snapCamera(); return; }
    swoopFrom.copy(cam.disp);
    focusTarget(hh, cam.focus);
    cam.fvx.v = cam.fvy.v = cam.fvz.v = 0;
    cam.ahead.set(0, 0, 0);
    cam.groundY = hh.body.pos.y;
    cam.doomT = 0;
    const d = swoopFrom.distanceTo(cam.focus);
    cam.swoop = { t: 0, dur: clamp(0.38 + d * 0.025, 0.42, 0.95), lift: clamp(d * 0.12, 0.2, 2.6), pull: clamp(d / 8, 0, 1) };
  }
  function recenter() {
    const hh = heroes[active];
    const d = angleDiff(hh.yawVis, cam.yaw);
    cam.yaw += d;
    cam.pitch = CAM.pitch;
    cam.manualT = 0;
  }
  function shakeCam(a) { if (motion) cam.trauma = Math.min(1, cam.trauma + a); }
  // How far the camera can sit from the focus along dir before level geometry is in the way.
  // (camera rays pass through a building's walls while buildings.js has it cut away around the hero)
  const CAM_RAY = { cam: true };
  function clearance(from, dir, want) {
    let best = want;
    let hit = null;
    try { hit = W.raycast(from, dir, want + 0.3, CAM_RAY); } catch { hit = null; }
    if (hit && hit.dist < best + 0.3) best = Math.min(best, hit.dist - 0.3);
    // two more rays toward the sides of the camera so its near plane does not poke through edges
    camRight.set(-Math.cos(cam.yaw), 0, Math.sin(cam.yaw));
    for (let k = 0; k < 2; k++) {
      const side = k ? 0.32 : -0.32;
      tD.copy(dir).multiplyScalar(want).addScaledVector(camRight, side).add(from);
      rayDir.copy(tD).sub(from);
      const len = rayDir.length();
      rayDir.divideScalar(len);
      try { hit = W.raycast(from, rayDir, len + 0.2, CAM_RAY); } catch { hit = null; }
      if (hit) best = Math.min(best, (hit.dist - 0.3) * (want / len));
    }
    return Math.max(0.8, best);
  }
  function camDirFor(yaw, pitch, out) {
    const cp2 = Math.cos(pitch);
    return out.set(-Math.sin(yaw) * cp2, Math.sin(pitch), -Math.cos(yaw) * cp2);
  }
  function updateCamera(dt, input) {
    const hh = heroes[active];
    const b = hh.body;
    // manual steering
    let dyaw = -look.dx * CAM.mouse;
    let dpitch = look.dy * CAM.mouse * 0.85;
    look.dx = 0; look.dy = 0;
    if (input) { dyaw += input.camYaw * dt; dpitch += input.camPitch * dt; }
    if (dyaw || dpitch) { cam.manualT = 0; cam.yaw += dyaw; cam.pitch = clamp(cam.pitch + dpitch, CAM.pitchMin, CAM.pitchMax); }
    else cam.manualT += dt;
    if (mode === 'won' && motion) cam.yaw += dt * 0.45;
    const zoomRate = pad.zoom ? Math.exp(pad.zoom * dt * 1.4) : 1;
    if (look.zoom !== 1 || zoomRate !== 1) { cam.dist = clamp(cam.dist * look.zoom * zoomRate, CAM.min, CAM.max); look.zoom = 1; }
    // swing back behind a hero who runs for a while and the player is not steering
    const sp = Math.hypot(b.vel.x, b.vel.z);
    if (mode === 'play' && !over && cam.manualT > CAM.recenter && sp > 2.2 && hh.dashT <= 0) {
      const heading = Math.atan2(b.vel.x, b.vel.z);
      const d = angleDiff(heading, cam.yaw);
      if (Math.abs(d) < 2.3) cam.yaw += d * (1 - Math.exp(-dt * 1.15 * Math.min(1, sp / hh.S.run)));
      cam.pitch += (CAM.pitch - cam.pitch) * (1 - Math.exp(-dt * 0.6));
    }
    // follow: tight sideways, lazy upward while jumping, tight again when the hero falls past its ledge —
    // but not into the abyss: with nothing below a falling hero the camera stays and watches it go
    if (b.grounded) { cam.groundY = b.pos.y; cam.doomT = 0; }
    else if (b.vel.y < -7 && hh.alive) {
      let below = null;
      try { below = W.raycast(tC.set(b.pos.x, b.pos.y + 0.2, b.pos.z), DOWN, 40); } catch { below = null; }
      cam.doomT = below ? 0 : cam.doomT + dt;
    }
    let coopSep = 0;
    if (hh.alive && cam.doomT < 0.05) {
      focusTarget(hh, tA);
      const h2 = coop && active2 >= 0 ? heroes[active2] : null;
      if (h2 && h2.alive) {
        focusTarget(h2, tD);
        coopSep = Math.hypot(tD.x - tA.x, tD.z - tA.z);
        tA.lerp(tD, 0.5);
      }
      tB.set(b.vel.x, 0, b.vel.z).multiplyScalar(CAM.lookAhead);
      if (tB.lengthSq() > 2.6) tB.setLength(1.6);
      cam.ahead.lerp(tB, 1 - Math.exp(-dt * 2.6));
      tA.add(cam.ahead);
      const vt = b.grounded ? 0.12 : b.pos.y < cam.groundY - 0.4 ? 0.06 : 0.32;
      cam.focus.x = smoothDamp(cam.focus.x, tA.x, cam.fvx, 0.08, dt);
      cam.focus.z = smoothDamp(cam.focus.z, tA.z, cam.fvz, 0.08, dt);
      cam.focus.y = smoothDamp(cam.focus.y, tA.y, cam.fvy, vt, dt);
    }
    cam.disp.copy(cam.focus);
    let distMul = hh.S.cam * aspectK * (1 + clamp((coopSep - 4) / 14, 0, 1.3));
    if (cam.swoop) {
      const s = cam.swoop;
      s.t += dt;
      const k = clamp(s.t / s.dur, 0, 1);
      const e = ease(k);
      cam.disp.lerpVectors(swoopFrom, cam.focus, e);
      cam.disp.y += s.lift * Math.sin(Math.PI * e);
      distMul *= 1 + 0.22 * s.pull * Math.sin(Math.PI * e);
      if (k >= 1) cam.swoop = null;
    }
    // place the camera; pull it in front of any wall between it and the hero, dip under low ceilings
    const want = cam.dist * distMul;
    const pitch = clamp(cam.pitch + cam.pitchAdj, CAM.pitchMin, CAM.pitchMax);
    camDirFor(cam.yaw, pitch, camDir);
    let allowed = clearance(cam.disp, camDir, want);
    let adjWant = 0;
    if (allowed < want * 0.55 && pitch > 0.1) {
      camDirFor(cam.yaw, 0.06, tC);
      const low = clearance(cam.disp, tC, want);
      if (low > allowed * 1.4) adjWant = 0.06 - cam.pitch;
    }
    cam.pitchAdj += (adjWant - cam.pitchAdj) * (1 - Math.exp(-dt * 5));
    if (allowed < cam.cur) cam.cur = allowed;
    else cam.cur += (allowed - cam.cur) * (1 - Math.exp(-dt * 3.2));
    camera.position.copy(cam.disp).addScaledVector(camDir, cam.cur);
    cam.lookAt.copy(cam.disp);
    if (cam.dip || cam.dipV) {
      // the landing dip is a stiff spring: integrated in ≤ 1/60 s steps, or a slow frame (dt ≥ 0.08) blows it up
      const nDip = Math.max(1, Math.ceil(dt * 60)); const hDip = dt / nDip;
      for (let k = 0; k < nDip; k++) { cam.dipV += (-150 * cam.dip - 15 * cam.dipV) * hDip; cam.dip += cam.dipV * hDip; }
      if (Math.abs(cam.dip) < 1e-3 && Math.abs(cam.dipV) < 1e-2) { cam.dip = 0; cam.dipV = 0; }
      camera.position.y += cam.dip; cam.lookAt.y += cam.dip * 0.6;
    }
    if (cam.trauma > 0) {
      const s = cam.trauma * cam.trauma;
      camera.position.x += (Math.sin(clock * 41.3) + Math.sin(clock * 23.1) * 0.5) * s * 0.22;
      camera.position.y += (Math.sin(clock * 37.7 + 1.3) + Math.sin(clock * 19.9) * 0.5) * s * 0.18;
      cam.lookAt.y += Math.sin(clock * 29.3 + 2.1) * s * 0.08;
      cam.trauma = Math.max(0, cam.trauma - dt * 1.7);
    }
    if (cam.blend) {
      const bl = cam.blend;
      bl.t += dt;
      const e = ease(clamp(bl.t / bl.dur, 0, 1));
      camera.position.lerpVectors(blendPos, camera.position, e);
      cam.lookAt.lerpVectors(blendLook, cam.lookAt, e);
      if (bl.t >= bl.dur) cam.blend = null;
    }
    camera.lookAt(cam.lookAt);
  }

  // ---------- intro: a short fly-over from the portal back to the team; any key skips ----------
  let intro = null;
  function buildIntro() {
    const blocks = def.blocks || [];
    const min = new THREE.Vector3(Infinity, Infinity, Infinity);
    const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    for (const bl of blocks) {
      if (!bl.p || !bl.s) continue;
      min.x = Math.min(min.x, bl.p[0] - bl.s[0] / 2); max.x = Math.max(max.x, bl.p[0] + bl.s[0] / 2);
      min.y = Math.min(min.y, bl.p[1] - bl.s[1] / 2); max.y = Math.max(max.y, bl.p[1] + bl.s[1] / 2);
      min.z = Math.min(min.z, bl.p[2] - bl.s[2] / 2); max.z = Math.max(max.z, bl.p[2] + bl.s[2] / 2);
    }
    if (!Number.isFinite(min.x)) { min.copy(cp.pos).addScalar(-10); max.copy(cp.pos).addScalar(10); }
    const centre = min.clone().add(max).multiplyScalar(0.5);
    const size = Math.max(10, max.x - min.x, max.z - min.z);
    const portalIt = (def.items || []).find((it) => it.type === 'portal');
    const goal = portalIt ? toV3(portalIt.p) : centre.clone();
    const start = focusTarget(heroes[active], new THREE.Vector3());
    // where the gameplay camera will be when the intro ends
    snapCamera();
    updateCamera(0, null);
    const endPos = camera.position.clone();
    const away = goal.clone().sub(start).setY(0);
    if (away.lengthSq() < 1) away.set(Math.sin(cp.yaw), 0, Math.cos(cp.yaw));
    away.normalize();
    const side = new THREE.Vector3(-away.z, 0, away.x);
    const topY = Math.max(max.y, goal.y, start.y);
    const p0 = goal.clone().addScaledVector(away, 7).addScaledVector(side, 6).setY(goal.y + 5);
    const p1 = goal.clone().addScaledVector(away, -4).addScaledVector(side, -7).setY(topY + 7);
    const p2 = centre.clone().addScaledVector(side, size * 0.25).setY(topY + 6 + size * 0.18);
    const pts = [p0, p1, p2, endPos];
    const mid = centre.clone().setY(Math.max(start.y, goal.y)).lerp(start, 0.5);
    const lookPts = [goal.clone().setY(goal.y + 1.4), goal.clone().setY(goal.y + 1), mid, start.clone()];
    if (goal.distanceTo(start) < 8) { pts.splice(2, 1); lookPts.splice(2, 1); }
    intro = {
      path: new THREE.CatmullRomCurve3(pts, false, 'centripetal'),
      look: new THREE.CatmullRomCurve3(lookPts, false, 'centripetal'),
      t: 0, dur: clamp(3.6 + size * 0.035, 4, 6.5), pos: new THREE.Vector3(), at: new THREE.Vector3(), cur: Infinity,
    };
    view.classList.add('nr-intro');
  }
  function updateIntro(dt) {
    intro.t += dt;
    const k = clamp(intro.t / intro.dur, 0, 1);
    const e = k * k * (3 - 2 * k);
    intro.path.getPoint(e, intro.pos);
    intro.look.getPoint(Math.min(1, e * 1.05), intro.at);
    // the flight never puts a wall between the camera and what it looks at
    rayDir.copy(intro.pos).sub(intro.at);
    const len = rayDir.length();
    let allowed = len;
    if (len > 1e-3) {
      rayDir.divideScalar(len);
      let hit = null;
      try { hit = W.raycast(intro.at, rayDir, len); } catch { hit = null; }
      if (hit) allowed = Math.max(1.5, hit.dist - 0.5);
    }
    if (allowed < intro.cur) intro.cur = allowed;
    else intro.cur += (allowed - intro.cur) * (1 - Math.exp(-dt * 2.2));
    camera.position.copy(intro.at).addScaledVector(rayDir, Math.min(len, intro.cur));
    camera.lookAt(intro.at);
    if (k >= 1) endIntro(false);
  }
  function skipIntro() { if (mode === 'intro') endIntro(true); }
  function endIntro(skipped) {
    if (mode !== 'intro') return;
    mode = 'play';
    view.classList.remove('nr-intro');
    snapCamera();
    if (intro && skipped && motion) {
      blendPos.copy(camera.position); blendLook.copy(intro.at);
      cam.blend = { t: 0, dur: 0.55 };
    }
    intro = null;
    banner.classList.add('out');
    later(() => banner.remove(), 600);
    for (const t of pendingTips.splice(0)) tip(t);
    if (heroes.length > 1) {
      later(() => {
        if (over) return;
        toast(api.toasts, touchUI ? L(`${heroes.length} heroes: tap a portrait or SWITCH to change. Everyone has to reach the portal.`, `Героев: ${heroes.length}. Коснись портрета или кнопки СМЕНА, чтобы переключиться. До портала должны дойти все.`)
          : L(`${heroes.length} heroes: Tab or 1–${heroes.length} to switch. Everyone has to reach the portal.`, `Героев: ${heroes.length}. Tab или 1–${heroes.length} — смена героя. До портала должны дойти все.`), 'info', 4200);
      }, 700);
    }
    api.say(L(`${tr(lv.name)}. ${heroes.map(nm).join(', ')}. Get ${heroes.length > 1 ? 'every hero' : 'Vera'} into the portal.`,
      `${tr(lv.name)}. ${heroes.map(nm).join(', ')}. Доведи до портала ${heroes.length > 1 ? 'всех героев' : 'Веру'}.`));
  }

  // ---------- hero actions ----------
  const buzz = (pattern) => { try { if (touchUI && navigator.vibrate) navigator.vibrate(pattern); } catch { /* ignore */ } };
  const near = (hh) => hh.active || hh.body.pos.distanceTo(camera.position) < 14;
  function jump(hh, v, dbl) {
    const b = hh.body;
    // a jump from a moving platform keeps its speed
    const g = b.ground;
    if (!dbl && g && g.vel && g.vel.isVector3) { b.vel.x += g.vel.x; b.vel.z += g.vel.z; }
    b.vel.y = live ? live.jumpBoost(b, v, dbl) : v;   // a sunk platform gives its sag back
    b.grounded = false;
    hh.jumped = true; hh.cut = true; hh.jumpBuf = 0; hh.sinceGround = COYOTE + 1;
    hh.gliding = false;
    if (dbl) {
      hh.doubleT = 0.45;
      if (near(hh)) { if (!au.play('jump_double', { at: b.pos, vol: 0.75 })) sfx.tone(620, 0.1, 'triangle', 0.05, 1040); fx.burst?.(b.pos.clone().setY(b.pos.y + 0.2), '#5ee7ff', 12, 2.5); }
    } else if (near(hh)) {
      if (!au.play(hh.S.heavy ? 'jump_heavy' : 'jump', { at: b.pos, vol: hh.id === 'pix' ? 0.55 : 0.75, rate: hh.id === 'pix' ? 1.15 : 1 })) sfx.tone(hh.S.heavy ? 240 : 400, 0.09, 'square', 0.03, hh.S.heavy ? 380 : 660);
      if (hh.S.heavy) fx.dust?.(b.pos.clone());
    }
  }
  // ---------- Vera's moves (only with a hero model that has the clips: the motion-captured ASTRA) ----------
  const movesOf = (hh) => !!(hh.S.moves && hh.model && hh.model.rig && hh.model.rig.acts && hh.model.rig.acts.kick);
  const movingMove = (hh) => hh.kickT > 0 || hh.rollT > 0 || hh.slideT > 0;
  function foeNear(hh, reach) {
    if (typeof W.aim !== 'function') return null;
    const b = hh.body;
    tA.set(b.pos.x, b.pos.y + hh.S.height * 0.5, b.pos.z);
    aimDir.set(Math.sin(hh.yawVis), 0, Math.cos(hh.yawVis));
    let a = null;
    try { a = W.aim(tA, aimDir, reach, 70); } catch { a = null; }
    return a && a.kind === 'enemy' ? a : null;
  }
  function startKick(hh) {
    hh.kickT = KICK_TIME; hh.kickHit = false; hh.kickCd = KICK_TIME + 0.12; hh.guard = false;
    const f = foeNear(hh, KICK_REACH + 0.6);
    if (f) hh.yaw = hh.yawVis = Math.atan2(f.point.x - hh.body.pos.x, f.point.z - hh.body.pos.z);
    if (!au.play('kick', { at: hh.body.pos, vol: 0.8 })) sfx.noise(0.12, 0.04, 3000);
  }
  function kickStrike(hh) {
    const b = hh.body;
    const from = new THREE.Vector3(b.pos.x, b.pos.y + hh.S.height * 0.45, b.pos.z);
    const f = foeNear(hh, KICK_REACH + 0.4);
    const dir = f ? f.point.clone().sub(from).normalize() : new THREE.Vector3(Math.sin(hh.yawVis), 0, Math.cos(hh.yawVis));
    let hit = null;
    try { hit = W.zap(from, dir, KICK_REACH, { dmg: 2, stun: 2 }); } catch { hit = null; }
    if (!hit || !ZAPPABLE.has(hit.kind)) return;
    hh.kickHit = true;
    // blood, sparks or shards fly the way the kick went (a kill picks the direction up from `shot`)
    shot.dir.copy(dir).setY(Math.max(dir.y, 0) + 0.25).normalize(); shot.t = clock; shot.wk = 'kick'; shot.at = null;
    hitBits(hit, hit.point.clone());
    fx.burst?.(hit.point.clone(), '#ffd9a8', 12, 3.2);
    fx.impact?.(hit.point.clone(), hit.normal, '#ffe3b8', 1.7);
    if (!au.play('kick_hit', { at: hit.point, vol: 1 })) { sfx.tone(140, 0.09, 'square', 0.05, 60); sfx.noise(0.1, 0.06, 1800); }
    if (hh.active) { shakeCam(0.22); buzz(35); screenFx('chroma', 0.07); }
    st.kicks = (st.kicks || 0) + 1;
  }
  function startRoll(hh, input) {
    const b = hh.body;
    if (input && input.mag > 0.2) hh.moveDir.set(input.wx, 0, input.wz);
    else hh.moveDir.set(Math.sin(hh.yawVis), 0, Math.cos(hh.yawVis));
    hh.moveDir.normalize();
    hh.yaw = hh.yawVis = Math.atan2(hh.moveDir.x, hh.moveDir.z);
    hh.guard = false;
    const sp = Math.hypot(b.vel.x, b.vel.z);
    if (sp > hh.S.run * 0.8) {        // at a run: a slide that carries the momentum
      hh.slideT = SLIDE_TIME; hh.slideV = Math.max(sp * 1.15, hh.S.run * 1.2); hh.slideHit = 0.05;
      if (!au.has('slide')) sfx.noise(0.35, 0.05, 1600); fx.dust?.(b.pos.clone());
    } else {
      hh.rollT = ROLL_TIME;
      if (!au.play('roll', { at: b.pos, vol: 0.85 })) sfx.noise(0.18, 0.05, 2400);
    }
  }
  function startDash(hh, input) {
    const b = hh.body;
    if (input && input.mag > 0.2) hh.dashDir.set(input.wx, 0, input.wz);
    else hh.dashDir.set(Math.sin(hh.yawVis), 0, Math.cos(hh.yawVis));
    hh.dashDir.normalize();
    hh.dashGround = b.grounded && b.vel.y <= 0.01;
    hh.dashT = DASH_TIME; hh.dashReady = false; hh.dashCd = 0.35;
    hh.dashFrom.copy(b.pos);
    hh.yaw = hh.yawVis = Math.atan2(hh.dashDir.x, hh.dashDir.z);
    hh.gliding = false; hh.cut = false;
    b.vel.y = 0;
    if (!au.play('dash', { at: b.pos, vol: 0.8 })) { sfx.noise(0.16, 0.07, 4200); sfx.tone(980, 0.13, 'sawtooth', 0.03, 320); }
    try { hh.trail = fx.trail ? fx.trail(hh.root, '#5ee7ff') : null; } catch { hh.trail = null; }
    if (hh.dashGround) fx.dust?.(b.pos.clone());
  }
  function endDash(hh, bonk) {
    const b = hh.body;
    hh.dashT = 0;
    hh.lastDash = Math.hypot(b.pos.x - hh.dashFrom.x, b.pos.z - hh.dashFrom.z);
    const sp = Math.hypot(b.vel.x, b.vel.z);
    const keep = hh.S.run * 1.1;
    if (sp > keep) { b.vel.x *= keep / sp; b.vel.z *= keep / sp; }
    if (bonk) { b.vel.x *= -0.25; b.vel.z *= -0.25; shakeCam(0.15); if (!au.play('hit', { at: b.pos, vol: 0.6, rate: 0.75 })) sfx.tone(180, 0.08, 'square', 0.04); }
    const tr = hh.trail;
    hh.trail = null;
    if (tr) later(() => { try { tr.stop(); } catch { /* ignore */ } }, 140);
  }
  function startPound(hh, onGround) {
    if (hh.pound) return;
    const b = hh.body;
    hh.gliding = false;
    if (onGround) {
      hh.pound = 'hop';
      b.vel.y = POUND_HOP; b.grounded = false;
      hh.jumped = true; hh.cut = false; hh.sinceGround = COYOTE + 1;
      if (!au.play('jump_heavy', { at: b.pos, vol: 0.7 })) sfx.tone(200, 0.12, 'square', 0.035, 320);
    } else {
      hh.pound = 'windup'; hh.poundT = 0.12;
      if (!au.play('pound_wind', { at: b.pos, vol: 0.8 })) sfx.tone(320, 0.12, 'sine', 0.04, 520);
    }
  }
  function poundImpact(hh) {
    const b = hh.body;
    hh.pound = 'land'; hh.poundT = 0.28;
    let n = 0;
    MO.push(b.pos.x, b.pos.y, b.pos.z, 0, 1, 0, 9, POUND_RADIUS + 1);
    try { n = W.pound(b.pos.clone(), POUND_RADIUS) || 0; } catch { n = 0; }
    if (hh.active) dipCam(1);
    fx.shockwave?.(b.pos.clone().setY(b.pos.y + 0.05), '#ffb347', 3);
    if (debris) { try { debris.pound(b.pos, POUND_RADIUS, n); } catch { /* ignore */ } } else fx.dust?.(b.pos.clone());
    sfx.boom();
    if (hh.active) shakeCam(n ? 0.75 : 0.5);
    buzz(n ? [40, 30, 60] : 40);
    if (n) { fx.burst?.(b.pos.clone().setY(b.pos.y + 0.4), '#ffd166', 30, 6); api.say(L('Crack!', 'Трах!')); }
  }
  const aimDir = new THREE.Vector3();
  const aimBest = new THREE.Vector3();
  const PITCHES = [-0.26, -0.09, 0.08, 0.26, 0.48, 0.72];
  // Vera aims at the zappable thing closest to where the camera (and she) look.
  function findAim(origin, baseYaw, out) {
    let best = Infinity;
    for (let yi = -8; yi <= 8; yi++) {
      const yaw = baseYaw + yi * 0.0873;
      for (const p of PITCHES) {
        const c = Math.cos(p);
        aimDir.set(Math.sin(yaw) * c, Math.sin(p), Math.cos(yaw) * c);
        let hit = null;
        try { hit = W.raycast(origin, aimDir, ZAP_RANGE, { solidOnly: false }); } catch { hit = null; }
        if (!hit || !ZAPPABLE.has(hit.kind)) continue;
        const score = Math.abs(yi) * 1.2 + Math.abs(p - 0.08) * 6 + hit.dist * 0.25;
        if (score < best) { best = score; out.copy(hit.point); }
      }
    }
    return best < Infinity;
  }
  const zapFrom = new THREE.Vector3();
  function zap(hh, blast = false) {
    if (hh.zapCd > 0) return;
    const b = hh.body;
    const wk = blast ? weaponOf(hh) || 'blaster' : null;
    const gun = wk ? GUNS[wk] : null;
    const col = wk ? POWER[wk].color : '#5ee7ff';
    hh.zapCd = gun ? gun.cd : ZAP_CD; hh.zapT = 0.3; st.zaps++;
    const range = gun ? gun.range : ZAP_RANGE;
    tA.set(b.pos.x, b.pos.y + hh.S.height * 0.68, b.pos.z);
    let found = false;
    if (typeof W.aim === 'function') {
      const tryAim = (yaw) => {
        aimDir.set(Math.sin(yaw), 0.12, Math.cos(yaw)).normalize();
        let a = null;
        try { a = W.aim(tA, aimDir, range, 34); } catch { a = null; }
        if (a && a.point) { aimBest.copy(a.point); return true; }
        return false;
      };
      found = hh === heroes[active] ? tryAim(cam.yaw) || tryAim(hh.yawVis) : tryAim(hh.yawVis) || tryAim(cam.yaw);
    } else found = findAim(tA, cam.yaw, aimBest) || findAim(tA, hh.yawVis, aimBest);
    let yaw;
    if (found) yaw = Math.atan2(aimBest.x - b.pos.x, aimBest.z - b.pos.z);
    else yaw = inp.mag > 0.3 || mode !== 'play' ? hh.yawVis : cam.yaw;
    hh.yaw = hh.yawVis = yaw;
    hh.root.rotation.y = yaw;
    hh.root.position.copy(b.pos);
    hh.root.updateMatrixWorld(true);
    const hand = hh.model.anchors && hh.model.anchors.hand;
    const held = wk && hh.guns.get(wk);
    if (held && held.visible && held.userData.muzzle) held.userData.muzzle.getWorldPosition(zapFrom);
    else if (hand) hand.getWorldPosition(zapFrom); else zapFrom.copy(tA).add(tB.set(Math.sin(yaw) * 0.4, 0, Math.cos(yaw) * 0.4));
    const dir = new THREE.Vector3();
    if (found) dir.copy(aimBest).sub(zapFrom).normalize();
    else dir.set(Math.sin(yaw), 0, Math.cos(yaw));
    shot.dir.copy(dir); shot.t = clock; shot.wk = wk || 'zap'; shot.at = null;
    // muzzle flash (a zap without a gun gets a smaller one) and, for a gun, a spent casing (energy guns vent a puff)
    if (fx.muzzle) fx.muzzle(zapFrom.clone(), dir, col, gun ? (wk === 'rail' ? 1.4 : gun.boom ? 1.25 : 1) : 0.6, b.pos.y);
    if (gun) {
      spendRound(hh, wk);
      if (!fx.muzzle) fx.burst?.(zapFrom.clone(), col, 6, 1.6);
      if (debris && (wk === 'blaster' || wk === 'scatter' || wk === 'rail')) { try { debris.casing(zapFrom.clone(), yaw, wk === 'rail' ? '#b9c2d0' : '#d4a24a'); } catch { /* ignore */ } }
      else fx.smoke?.(zapFrom.clone(), 1);
    }
    if (gun && (gun.rays > 1 || gun.pierce || gun.boom || gun.stun || gun.chain)) { fireGun(hh, wk, gun, col, dir, range); return; }
    let hit = null;
    try { hit = W.zap(zapFrom.clone(), dir.clone(), range, { dmg: 1 }); } catch { hit = null; }
    const end = hit && hit.point ? hit.point.clone() : zapFrom.clone().addScaledVector(dir, range);
    fx.beam?.(zapFrom.clone(), end, col, gun ? gun.width : 0.07);
    if (hit) { if (fx.impact) fx.impact(end.clone(), hit.normal, col, ZAPPABLE.has(hit.kind) ? 1.25 : 0.75); else fx.sparkle?.(end.clone(), col); }
    if (gun) { if (!au.play(`gun_${wk}`, { at: zapFrom, vol: 0.8 })) sfx.tone(300, 0.09, 'sawtooth', 0.035, 140); } else sfx.zap();
    if (hit && ZAPPABLE.has(hit.kind)) {
      if (!au.play('hit', { at: end, vol: 0.7, delay: 0.03 })) sfx.tone(1320, 0.08, 'triangle', 0.04, 0, 0.05);
      // hit feedback: a marker where it landed and a short shake when something breaks
      if (hit.effect === 'stun' || hit.effect === 'damage') { fx.text?.(end.clone().setY(end.y + 0.6), '✕', col); hitBits(hit, end); }
      if (hit.effect === 'destroy') shakeCam(0.25);
    }
  }
  // scatter (a fan of rays), rail (pierces a line), frost (freezes), nova (explodes where it lands)
  function fireGun(hh, wk, gun, col, dir0, range) {
    const from = zapFrom.clone();
    let frags = 0;
    const hitFx = (h, end) => {
      if (h && ZAPPABLE.has(h.kind)) {
        if (h.effect === 'destroy') frags++;
        else if (h.effect === 'stun' || h.effect === 'damage') { fx.text?.(end.clone().setY(end.y + 0.6), wk === 'frost' ? '❄' : '✕', col); hitBits(h, end); }
      }
    };
    for (let r = 0; r < gun.rays; r++) {
      const dir = dir0.clone();
      if (gun.rays > 1) dir.applyAxisAngle(UP, (r / (gun.rays - 1) - 0.5) * 2 * gun.fan).normalize();
      let o = from.clone(); let left = range; let end = null; let lastH = null;
      for (let k = 0; k <= gun.pierce; k++) {
        let h = null;
        try { h = W.zap(o.clone(), dir.clone(), left, { dmg: gun.dmg, stun: gun.stun }); } catch { h = null; }
        end = h && h.point ? h.point.clone() : o.clone().addScaledVector(dir, left);
        if (h && h.point && fx.impact && (k < gun.pierce || !gun.boom)) fx.impact(end.clone(), h.normal, col, ZAPPABLE.has(h.kind) ? (gun.rays > 1 ? 0.8 : 1.2) : (gun.rays > 1 ? 0.5 : 0.75));
        lastH = h;
        hitFx(h, end);
        if (!h || !gun.pierce || h.kind !== 'enemy') break;
        left -= h.dist + 0.8;
        if (left <= 0.5) break;
        o = end.clone().addScaledVector(dir, 0.8);
      }
      fx.beam?.(from.clone(), end, col, gun.width);
      if (gun.chain) chainArc(end, gun, col, hitFx);
      if (gun.boom) {
        let n = 0;
        shot.at = end.clone();
        MO.push(end.x, end.y, end.z, 0, 1, 0, 11, gun.boom);
        try { n = W.blast(end, gun.boom, gun.dmg); } catch { n = 0; }
        if (debris) { try { debris.blast(end, gun.boom); } catch { /* ignore */ } }
        fx.shockwave?.(end.clone(), col, gun.boom * 0.6);
        fx.burst?.(end.clone(), col, 30, 6);
        shakeCam(0.3);
        if (!au.play('boom', { at: end, vol: 0.85, ref: 6 }) && n) sfx.noise(0.25, 0.1, 900);
      } else if (!fx.impact || !lastH) fx.sparkle?.(end.clone(), col);
    }
    if (frags) shakeCam(0.25);
    if (wk === 'rail') shakeCam(0.15);
    if (au.play(`gun_${wk}`, { at: from, vol: 0.85 })) { /* sampled */ }
    else if (wk === 'rail') sfx.tone(140, 0.25, 'sawtooth', 0.05, 900);
    else if (wk === 'scatter') sfx.noise(0.18, 0.09, 1800);
    else if (wk === 'frost') sfx.tone(1700, 0.12, 'sine', 0.035, 900);
    else if (wk === 'nova') sfx.tone(90, 0.3, 'square', 0.05, 40);
    else if (wk === 'arc') { sfx.noise(0.12, 0.06, 4200); sfx.tone(2400, 0.08, 'sawtooth', 0.02, 600); }
  }
  // arc caster: from where the bolt landed, lightning jumps to the nearest enemies it has not hit yet
  function chainArc(start, gun, col, hitFx) {
    if (typeof W.near !== 'function') return;
    const hit = [start.clone()];
    let from = start.clone();
    for (let j = 0; j < gun.chain; j++) {
      let list = [];
      try { list = W.near(from, gun.chainR) || []; } catch { list = []; }
      const next = list.find((o) => hit.every((p) => p.distanceTo(o.point) > 0.9));
      if (!next) break;
      const d = next.point.clone().sub(from);
      const len = d.length();
      d.normalize();
      const o = from.clone().addScaledVector(d, Math.min(len * 0.5, 0.7));
      let h = null;
      try { h = W.zap(o, d.clone(), len + 0.8, { dmg: gun.dmg }); } catch { h = null; }
      const end = h && h.point ? h.point.clone() : next.point.clone();
      // a jagged bolt: three short beams through jittered midpoints
      const m1 = from.clone().lerp(end, 0.33).add(new THREE.Vector3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.6));
      const m2 = from.clone().lerp(end, 0.66).add(new THREE.Vector3((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.6));
      fx.beam?.(from.clone(), m1, col, 0.05); fx.beam?.(m1, m2.clone(), col, 0.05); fx.beam?.(m2, end.clone(), col, 0.05);
      fx.sparkle?.(end.clone(), col);
      hitFx(h, end);
      hit.push(next.point.clone());
      from = next.point.clone();
    }
  }
  function sniff(hh) {
    if (hh.sniffCd > 0) return;
    hh.sniffCd = 1.2;
    const b = hh.body;
    let best = null;
    let bd = Infinity;
    for (const s of shardList) {
      if (s.taken) continue;
      const d = s.pos.distanceTo(b.pos);
      if (d < bd) { bd = d; best = s; }
    }
    sfx.tone(880, 0.06, 'sine', 0.03); sfx.tone(1180, 0.08, 'sine', 0.03, 0, 0.08);
    const head = b.pos.clone().setY(b.pos.y + hh.S.height + 0.3);
    if (!best) { fx.text?.(head, '✓', '#3ddc97'); toast(api.toasts, L('Pix sniffs… no shards left here.', 'Пикс принюхивается… осколков здесь больше нет.'), 'info', 2200); return; }
    fx.sparkle?.(best.pos.clone(), '#ffd166');
    fx.text?.(best.pos.clone().setY(best.pos.y + 0.8), '✦', '#ffd166');
    fx.text?.(head, '?!', '#ffd166');
    const rel = angleDiff(Math.atan2(best.pos.x - b.pos.x, best.pos.z - b.pos.z), cam.yaw);
    const where = Math.abs(rel) < 0.7 ? L('ahead', 'впереди') : Math.abs(rel) > 2.4 ? L('behind you', 'позади') : rel > 0 ? L('to the left', 'слева') : L('to the right', 'справа');
    const dy = best.pos.y - b.pos.y;
    const up = dy > 1.6 ? L(', up high', ', наверху') : dy < -1.6 ? L(', down below', ', внизу') : '';
    toast(api.toasts, L(`Pix smells a shard ${Math.round(bd)} m ${where}${up}.`, `Пикс чует осколок: ${Math.round(bd)} м ${where}${up}.`), 'info', 2600);
  }
  function action(hh, input, onGround) {
    // Vera with a foe in reach and no gun: a kick instead of a zap
    if (movesOf(hh) && onGround && !weaponOf(hh) && !movingMove(hh) && hh.kickCd <= 0 && foeNear(hh, KICK_REACH)) {
      startKick(hh);
      if (input) input.actionPressed = false;
      return;
    }
    // the blaster: everyone shoots (Brick still pounds in the air)
    if (weaponOf(hh) && !(hh.S.pound && !onGround)) zap(hh, true);
    else if (hh.S.glide) zap(hh);
    else if (hh.S.pound) startPound(hh, onGround);
    else sniff(hh);
    if (input) input.actionPressed = false;
  }

  // ---------- the controller: one fixed recipe for the active hero and the idle ones ----------
  function stepHero(hh, dt, input) {
    const S = hh.S;
    const b = hh.body;
    if (!hh.alive) {
      hh.deadT -= dt;
      if (hh.deadT <= 0) { hh.alive = true; const f = hh.onRevive; hh.onRevive = null; if (f) f(); }
      return;
    }
    hh.inv = Math.max(0, hh.inv - dt);
    hh.hurtT = Math.max(0, hh.hurtT - dt);
    hh.zapT = Math.max(0, hh.zapT - dt);
    hh.zapCd = Math.max(0, hh.zapCd - dt);
    hh.sniffCd = Math.max(0, hh.sniffCd - dt);
    hh.jumpBuf = Math.max(0, hh.jumpBuf - dt);
    hh.dashCd = Math.max(0, hh.dashCd - dt);
    hh.doubleT = Math.max(0, hh.doubleT - dt);
    hh.kickCd = Math.max(0, hh.kickCd - dt);
    for (const k in hh.pw) if (hh.pw[k] > 0) hh.pw[k] = Math.max(0, hh.pw[k] - dt);
    const onGround = b.grounded && b.vel.y <= 0.01;
    if (onGround) {
      hh.sinceGround = 0; hh.airJumps = S.airJumps; hh.glideFuel = GLIDE_TIME; hh.jumped = false; hh.cut = false;
      if (hh.dashT <= 0 && hh.dashCd <= 0) hh.dashReady = true;
    } else hh.sinceGround += dt;
    const free = hh.hurtT <= 0 && !hh.pound;
    // ---- abilities from button presses ----
    if (input) {
      if (input.jumpPressed) hh.jumpBuf = BUFFER;
      const coyote = !onGround && !hh.jumped && hh.sinceGround <= COYOTE;
      if (hh.jumpBuf > 0 && (onGround || coyote) && free) {
        if (hh.dashT > 0) endDash(hh);
        jump(hh, S.jump, false);
        input.jumpPressed = false;
      } else if (input.jumpPressed && !onGround && !coyote && hh.airJumps > 0 && free) {
        if (hh.dashT > 0) endDash(hh);
        hh.airJumps--;
        jump(hh, S.double, true);
        input.jumpPressed = false;
      }
      if (input.dashPressed && S.dash && hh.dashReady && hh.dashT <= 0 && free) { startDash(hh, input); input.dashPressed = false; }
      if (movesOf(hh) && onGround && free && !movingMove(hh)) {
        if (input.dashPressed) { startRoll(hh, input); input.dashPressed = false; }
        else if (input.kickPressed && hh.kickCd <= 0) { startKick(hh); input.kickPressed = false; }
      }
      if (input.actionPressed && hh.hurtT <= 0) action(hh, input, onGround);
      else if (input.actionHeld && hh.hurtT <= 0 && weaponOf(hh) && hh.zapCd <= 0 && !(hh.S.pound && !onGround)) zap(hh, true);   // autofire
    }
    // ---- glide: hold jump while falling ----
    hh.gliding = !!(S.glide && input && input.jumpHeld && !b.grounded && b.vel.y < 0 && hh.glideFuel > 0 && free && hh.dashT <= 0);
    if (hh.gliding) hh.glideFuel = Math.max(0, hh.glideFuel - dt);
    // ---- Vera's moves: guard while held, the kick's strike window, a roll or slide ends off a ledge ----
    hh.guard = !!(input && input.guardHeld && movesOf(hh) && onGround && free && !movingMove(hh) && !hh.gliding);
    if (hh.kickT > 0) {
      const e0 = KICK_TIME - hh.kickT;
      hh.kickT = Math.max(0, hh.kickT - dt);
      const e1 = KICK_TIME - hh.kickT;
      if (!hh.kickHit && e1 >= KICK_HIT[0] && e0 <= KICK_HIT[1]) kickStrike(hh);
    }
    if ((hh.rollT > 0 || hh.slideT > 0) && !b.grounded && hh.sinceGround > 0.12) { hh.rollT = 0; hh.slideT = 0; }
    // ---- horizontal ----
    const dashing = hh.dashT > 0;
    if (dashing) {
      const k = Math.min(1, hh.dashT / Math.max(1e-6, dt));   // the last step covers only what is left: 4 m exactly
      b.vel.x = hh.dashDir.x * DASH_SPEED * (S.dashK || 1) * k; b.vel.z = hh.dashDir.z * DASH_SPEED * (S.dashK || 1) * k;
      hh.dashT -= dt;
    } else if (hh.rollT > 0) {
      const v = ROLL_SPEED * (0.45 + 0.55 * hh.rollT / ROLL_TIME);
      b.vel.x = hh.moveDir.x * v; b.vel.z = hh.moveDir.z * v;
      hh.rollT = Math.max(0, hh.rollT - dt);
    } else if (hh.slideT > 0) {
      const icy = def.slippery && onGround && b.ground && b.ground.src && b.ground.src.m === 'ice';
      hh.slideV = Math.max(0, hh.slideV - SLIDE_FRICTION * (icy ? 0.125 : 1) * dt);
      b.vel.x = hh.moveDir.x * hh.slideV; b.vel.z = hh.moveDir.z * hh.slideV;
      hh.slideT = Math.max(0, hh.slideT - dt);
      if (hh.slideV < 2.2) hh.slideT = 0;
      // a slide tackle: whatever stands in the way gets swept (a low strike every tenth of a second)
      hh.slideHit -= dt;
      if (hh.slideHit <= 0 && typeof W.zap === 'function') {
        hh.slideHit = 0.1;
        let hit = null;
        try { hit = W.zap(new THREE.Vector3(b.pos.x, b.pos.y + 0.35, b.pos.z), hh.moveDir.clone(), 1.1, { dmg: 1, stun: 2.5 }); } catch { hit = null; }
        if (hit && hit.kind === 'enemy') { hh.slideHit = 0.45; shot.dir.copy(hh.moveDir).setY(0.35).normalize(); shot.t = clock; shot.wk = 'slide'; shot.at = null; hitBits(hit, hit.point.clone()); fx.burst?.(hit.point.clone(), '#ffd9a8', 10, 2.6); if (!au.play('kick_hit', { at: hit.point, vol: 0.9 })) sfx.tone(160, 0.08, 'square', 0.045, 70); if (hh.active) shakeCam(0.15); }
      }
    } else if (hh.pound && hh.pound !== 'hop') {
      b.vel.x *= Math.exp(-dt * 20); b.vel.z *= Math.exp(-dt * 20);
    } else {
      const ctrl = !input ? 0 : hh.hurtT > 0 ? 0.25 : hh.kickT > 0 ? 0.15 : 1;
      const mag = input ? input.mag * ctrl : 0;
      // ice: on levels marked slippery, 'ice' floors keep your momentum (slow to start, slow to stop)
      const icy = def.slippery && onGround && b.ground && b.ground.src && b.ground.src.m === 'ice';
      const run = S.run * (hh.pw.speed > 0 ? 1.45 : 1) * (icy ? 1.12 : 1) * (hh.guard ? GUARD_SPEED : 1);
      const tx = input ? input.wx * run * mag : 0;
      const tz = input ? input.wz * run * mag : 0;
      let a;
      if (mag > 0.04) {
        a = onGround ? S.accel : S.airAccel;
        if (onGround && b.vel.x * tx + b.vel.z * tz < 0) a *= 1.7;   // reversing: extra grip
      } else a = onGround ? S.decel * (hh.hurtT > 0 ? 0.3 : 1) : AIR_DRAG;
      if (hh.gliding) a *= 0.8;
      if (icy) a *= S.iceGrip || 0.2;
      const dvx = tx - b.vel.x;
      const dvz = tz - b.vel.z;
      const dl = Math.hypot(dvx, dvz);
      const step = a * dt;
      if (dl <= step) { b.vel.x = tx; b.vel.z = tz; }
      else { b.vel.x += (dvx / dl) * step; b.vel.z += (dvz / dl) * step; }
    }
    // ---- wind: airborne heroes drift with it — the fox most, a glider a lot, Brick barely ----
    if (!onGround && !dashing && hh.pound !== 'slam' && wind.speed > 0.05) {
      const k = (S.heavy ? 0.06 : S.dash ? 0.42 : 0.3) * (hh.gliding ? 2.6 : 1);
      b.vel.x += (wind.x - b.vel.x * 0.15) * k * dt;
      b.vel.z += (wind.z - b.vel.z * 0.15) * k * dt;
    }
    // ---- vertical: v0 → v1 over the step; the body moves with the average, so a jump peaks at exactly
    // v²/2g whatever the frame rate (plain Euler would come up short by v·dt/2) ----
    let v0 = b.vel.y;
    let v1;
    if (dashing) v0 = v1 = hh.dashGround ? -1 : 0;   // level flight (hugging the floor on a ground dash)
    else if (hh.pound === 'windup') {
      v0 = v1 = 0;
      hh.poundT -= dt;
      if (hh.poundT <= 0) { hh.pound = 'slam'; v1 = -POUND_SPEED; if (!au.play('dash', { at: b.pos, vol: 0.6, rate: 0.6 })) sfx.noise(0.25, 0.06, 900); }
    } else if (hh.pound === 'slam') v0 = v1 = -POUND_SPEED;
    else {
      let g = G;
      if (v0 > 0 && hh.cut && !(input && input.jumpHeld)) g *= JUMP_CUT;
      v1 = Math.max(-MAX_FALL, v0 - g * dt);
      if (hh.gliding && v1 < -GLIDE_FALL) v1 = Math.min(-GLIDE_FALL, v1 + GLIDE_BRAKE * dt);
    }
    if (hh.pound === 'land') { hh.poundT -= dt; if (hh.poundT <= 0) hh.pound = null; }
    // ---- move with collisions ----
    const wasGround = b.grounded;
    const vyBefore = v0;
    const vAvg = (v0 + v1) / 2;
    b.vel.y = vAvg;
    hh.prev.copy(b.pos);
    let contacts = null;
    try { contacts = W.moveBody(b, dt); } catch (err) { if (debug) console.warn(err); }
    if (b.vel.y === vAvg) b.vel.y = v1;               // the world changes it only on landings, ceilings and pads
    if (hh.pound === 'hop' && b.vel.y <= 1.2) { hh.pound = 'windup'; hh.poundT = 0.1; }
    if (dashing && hh.dashT <= 0) endDash(hh, false);
    if (b.grounded && b.vel.y < 0) b.vel.y = 0;
    if (b.ceiling && b.vel.y > 0) b.vel.y = 0;
    const n = b.wall;
    if (n && typeof n.x === 'number') {
      if (hh.dashT > 0 && hh.dashDir.x * n.x + hh.dashDir.z * n.z < -0.6) endDash(hh, true);
      if ((hh.rollT > 0 || hh.slideT > 0) && hh.moveDir.x * n.x + hh.moveDir.z * n.z < -0.6) { hh.rollT = 0; hh.slideT = 0; }
      const vn = b.vel.x * n.x + b.vel.z * n.z;
      if (vn < 0) { b.vel.x -= n.x * vn; b.vel.z -= n.z * vn; }
    }
    if (!b.pushing && S.heavy && Array.isArray(contacts)) {
      for (let k = 0; k < contacts.length; k++) if (contacts[k] && contacts[k].kind === 'crate') { b.pushing = true; break; }
    }
    // displacement speed for the run cycle (minus whatever a moving platform carried)
    let mx = b.pos.x - hh.prev.x;
    let mz = b.pos.z - hh.prev.z;
    const gv = b.ground && b.ground.vel;
    if (gv && gv.isVector3) { mx -= gv.x * dt; mz -= gv.z * dt; }
    const sp = dt > 0 ? Math.hypot(mx, mz) / dt : 0;
    hh.speedSm += (Math.min(sp, Math.hypot(b.vel.x, b.vel.z) + 0.5) - hh.speedSm) * (1 - Math.exp(-dt * 14));
    if (!wasGround && b.grounded) land(hh, vyBefore);
    // ---- facing ----
    if (hh.dashT <= 0 && input && input.mag > 0.1 && hh.hurtT <= 0 && !(hh.pound && hh.pound !== 'hop')) hh.yaw = Math.atan2(input.wx, input.wz);
    hh.yawVis += angleDiff(hh.yaw, hh.yawVis) * (1 - Math.exp(-S.turn * dt));
  }
  function land(hh, vy) {
    const b = hh.body;
    if (hh.pound === 'slam' || hh.pound === 'windup') { poundImpact(hh); return; }
    if (debris) { try { debris.land(b.pos, -vy, hh.id); } catch { /* ignore */ } }   // dust, snow, puddle water, a splash
    const impact = clamp(-vy / 22, 0, 1);
    if (impact < 0.12) return;
    if (hh.active && impact > 0.3) dipCam(impact * (hh.S.heavy ? 1 : 0.6));
    if (impact > 0.32 && !debris) fx.dust?.(b.pos.clone());
    if (near(hh) && !au.land(hh, impact)) { sfx.noise(0.07, 0.03 + impact * 0.06, hh.S.heavy ? 450 : 900); sfx.tone(hh.S.heavy ? 80 : 130, 0.07, 'sine', 0.03 + impact * 0.04); }
    if (hh.S.heavy && impact > 0.45 && hh.active) shakeCam(0.18 * impact);
  }

  // ---------- hurt, falls and respawns ----------
  function hurt(ev) {
    const i = heroIndex(ev.hero);
    if (i < 0 || over) return;
    const hh = heroes[i];
    if (hh.inv > 0 || !hh.alive) return;
    if (hh.rollT > ROLL_TIME - ROLL_SAFE) return;      // rolled under it
    if (hh.guard && ev.from) {
      // blocked: a hit from in front of a guarding Vera only pushes her back
      const from = toV3(ev.from, tA);
      const dx = from.x - hh.body.pos.x; const dz = from.z - hh.body.pos.z; const l = Math.hypot(dx, dz) || 1;
      if ((dx * Math.sin(hh.yawVis) + dz * Math.cos(hh.yawVis)) / l > 0.25) {
        hh.inv = 0.35;
        hh.body.vel.x -= (dx / l) * 2.6; hh.body.vel.z -= (dz / l) * 2.6;
        fx.burst?.(hh.body.pos.clone().setY(hh.body.pos.y + hh.S.height * 0.7), '#9fd8ff', 16, 3);
        if (!au.play('guard_block', { at: hh.body.pos, vol: 0.9 })) sfx.tone(760, 0.07, 'triangle', 0.05, 0, 0.02);
        if (hh.active) { shakeCam(0.2); buzz(25); }
        st.blocks = (st.blocks || 0) + 1;
        return;
      }
    }
    if (pwLeft(hh, 'shield') > 0) {
      hh.inv = 0.5;
      fx.burst?.(hh.body.pos.clone().setY(hh.body.pos.y + hh.S.height * 0.6), POWER.shield.color, 14, 3);
      if (!au.play('guard_block', { at: hh.body.pos, vol: 0.7, rate: 1.3 })) sfx.tone(980, 0.08, 'triangle', 0.04, 0, 0.02);
      return;
    }
    const dmg = Math.max(1, Math.round(ev.dmg || 1));
    hh.hearts = Math.max(0, hh.hearts - dmg);
    if (mission && mission.kind === 'nohit') failMission(L(`${nm(hh)} was hit`, `${nm(hh)} ${gx(hh, 'получил', 'получила')} урон`));
    hh.inv = IFRAMES; hh.hurtT = 0.38;
    st.hits++;
    const b = hh.body;
    if (hh.dashT > 0) endDash(hh, false);
    hh.pound = null; hh.gliding = false;
    // knock-back away from the source
    const from = ev.from ? toV3(ev.from, tA) : tA.copy(b.pos).addScaledVector(tB.set(Math.sin(hh.yawVis), 0, Math.cos(hh.yawVis)), 1);
    tB.set(b.pos.x - from.x, 0, b.pos.z - from.z);
    if (tB.lengthSq() < 1e-4) tB.set(-Math.sin(hh.yawVis), 0, -Math.cos(hh.yawVis));
    tB.normalize();
    b.vel.x = tB.x * KNOCK_H * (hh.S.heavy ? 0.6 : 1);
    b.vel.z = tB.z * KNOCK_H * (hh.S.heavy ? 0.6 : 1);
    b.vel.y = KNOCK_V * (hh.S.heavy ? 0.7 : 1);
    hh.s.hitN++; hh.s.hitT = 0; hh.s.hitBig = dmg > 1 || /^(sweep|ring|train|boss|slam|blast|storm)/.test(ev.kind || ''); hh.s.hitX = tB.x * (hh.S.heavy ? 3 : 6.5); hh.s.hitZ = tB.z * (hh.S.heavy ? 3 : 6.5);     // the body gives way (motion.js)
    b.grounded = false; hh.jumped = true; hh.cut = false; hh.sinceGround = COYOTE + 1;
    fx.burst?.(b.pos.clone().setY(b.pos.y + hh.S.height * 0.6), '#ff5f6d', 18, 4);
    sfx.bad();
    if (hh.active) { shakeCam(0.55); hitFlash(); buzz(70); screenFx('chroma', 0.06); }
    paintHearts(i, true);
    if (hh.hearts <= 0) { later(() => teamWipe(hh), 380); return; }
    if (!hh.active && !(coop && heroes[active2] === hh)) toast(api.toasts, L(`${nm(hh)} is under attack!`, `${nm(hh)} под атакой!`), 'bad', 2000);
    api.say(L(`${nm(hh)} was hit. ${hh.hearts} ${hh.hearts === 1 ? 'heart' : 'hearts'} left.`, `${nm(hh)} ${gx(hh, 'ранен', 'ранена')}. Осталось сердец: ${hh.hearts}.`));
  }
  // A hero that is out plays its 'dead' animation for a moment, then pops back in at the checkpoint.
  function kill(hh, delay, then) {
    if (hh.dashT > 0) endDash(hh, false);
    hh.alive = false; hh.deadT = delay; hh.onRevive = then;
    hh.body.vel.set(0, 0, 0);
    hh.pound = null; hh.gliding = false; hh.hurtT = 0;
  }
  function fell(ev) {
    const i = heroIndex(ev.hero);
    if (i < 0 || over) return;
    const hh = heroes[i];
    if (!hh.alive) return;
    hh.hearts = Math.max(0, hh.hearts - 1);
    st.respawns++;
    ms.falls++;
    if (mission && (mission.kind === 'nofall' || mission.kind === 'nohit')) failMission(L(`${nm(hh)} fell`, `${nm(hh)} ${gx(hh, 'упал', 'упала')}`));
    if (!au.play('fall', { vol: 0.8 })) sfx.tone(520, 0.45, 'sine', 0.05, 90);
    paintHearts(i, true);
    if (hh.hearts <= 0) { teamWipe(hh); return; }
    const killY = Number.isFinite(W.killY) ? W.killY : Number(def.killY) || -15;
    kill(hh, hh.body.pos.y < killY + 1.5 ? 0.3 : 0.85, () => { respawn(hh, i); if (hh.active) startSwoop(); });
    if (hh.active) hitFlash();
    toast(api.toasts, L(`${nm(hh)} fell — back at the checkpoint with one heart less.`, `${nm(hh)} ${gx(hh, 'упал', 'упала')} — снова на чекпоинте, на одно сердце меньше.`), 'bad', 2400);
    api.say(L(`${nm(hh)} fell and is back at the checkpoint.`, `${nm(hh)} ${gx(hh, 'упал', 'упала')} и ${gx(hh, 'вернулся', 'вернулась')} на чекпоинт.`));
  }
  function respawn(hh, i) {
    const b = hh.body;
    const wc = W.checkpoint;
    const slot = wc && wc.heroes && wc.heroes[hh.id];
    let yaw = cp.yaw;
    if (slot && !heroes.some((o) => o !== hh && o.alive && Math.hypot(o.body.pos.x - slot.x, o.body.pos.z - slot.z) < 0.9 && Math.abs(o.body.pos.y - slot.y) < 1.5)) {
      toV3(slot, b.pos);
      if (Number.isFinite(wc.yaw)) yaw = wc.yaw;
    } else spotNear(wc && wc.pos ? toV3(wc.pos, tC) : cp.pos, yaw, i, b.pos, hh);
    b.vel.set(0, 0, 0);
    b.grounded = false; b.ground = null; b.wall = null;
    hh.pound = null; hh.gliding = false; hh.hurtT = 0; hh.inv = IFRAMES; hh.jumpBuf = 0; hh.dashT = 0;
    hh.yaw = hh.yawVis = yaw;
    hh.prev.copy(b.pos);
    hh.root.position.copy(b.pos);
    hh.root.rotation.y = yaw;
    fx.burst?.(b.pos.clone().setY(b.pos.y + 0.8), hh.S.color, 22, 3);
    fx.shockwave?.(b.pos.clone().setY(b.pos.y + 0.05), hh.S.color, 1.8);
  }
  let lastWipe = -9;
  function teamWipe(who) {
    if (arena) { arena.over(who); return; }
    if (over || clock - lastWipe < 1) return;
    lastWipe = clock;
    st.teamWipes++; st.respawns++;
    st.time += TEAM_PENALTY;
    try { W.clearShots?.(); } catch { /* ignore */ }
    heroes.forEach((hh, i) => {
      kill(hh, 0.9, () => {
        hh.hearts = hh.S.hearts;
        respawn(hh, i);
        paintHearts(i, false);
        if (hh.active && mode === 'play') startSwoop();
      });
    });
    sfx.tone(392, 0.2, 'triangle', 0.05); sfx.tone(262, 0.35, 'triangle', 0.05, 0, 0.16);
    timeEl.parentElement?.classList.remove('bump');
    void timeEl.offsetWidth;
    timeEl.parentElement?.classList.add('bump');
    toast(api.toasts, L(`${who ? nm(who) + ' is out of hearts — the team' : 'The team'} regroups at the checkpoint. +${TEAM_PENALTY} s`,
      `${who ? nm(who) + ': сердца кончились — команда' : 'Команда'} собирается на чекпоинте. +${TEAM_PENALTY} с`), 'bad', 3200);
    api.say(L(`The team regroups at the checkpoint. ${TEAM_PENALTY} seconds added.`, `Команда собирается на чекпоинте. Плюс ${TEAM_PENALTY} секунд.`));
  }
  function hitFlash() {
    if (!motion) return;
    flash.classList.remove('on');
    void flash.offsetWidth;
    flash.classList.add('on');
  }

  // ---------- story ----------
  const story = lv.story || {};
  const talk = { q: [], t: 0, who: '', faces: new Map(), seen: new Set() };
  function speak(lines, key) {
    if (!Array.isArray(lines) || !lines.length) return;
    if (key) { if (talk.seen.has(key)) return; talk.seen.add(key); }
    for (const ln of lines) if (Array.isArray(ln) && ln[1]) talk.q.push(ln);
  }
  const onStory = (key) => { if (story.on && story.on[key]) speak(story.on[key], 'on:' + key); };
  function faceOf(id) {
    let cv = talk.faces.get(id);
    if (!cv) { cv = faceCanvas(CAST[id] ? id : 'vera', 46); talk.faces.set(id, cv); }
    return cv;
  }
  function updateTalk(dt) {
    if (talk.t > 0) {
      talk.t -= dt;
      if (talk.t <= 0) { talkEl.classList.remove('on'); au.stopVoice(); }
      return;
    }
    if (!talk.q.length || paused) return;
    if (talk.t > -0.25) { talk.t -= dt; return; }       // a short beat between lines
    const [who, said] = talk.q.shift();
    const text = String(tr(said));
    const c = CAST[who] || CAST.vera;
    talkFace.textContent = '';
    talkFace.append(faceOf(who));
    talkName.textContent = tr(c.name);
    talkName.style.color = c.color;
    talkText.textContent = text;
    talkEl.className = `nr-talk on nr-talk--${who}`;
    const vd = au.voice(who, said);            // the recorded line, in the game's language (0: none, or voices are off)
    talk.t = Math.max(clamp(1.6 + text.length * 0.05, 2.6, 7), vd ? vd + 0.45 : 0);
    api.say(`${tr(c.name)}: ${text}`);
  }
  const storyAt = (Array.isArray(story.at) ? story.at : []).filter((a) => a && Array.isArray(a.p)).map((a) => ({ p: toV3(a.p), r: Number(a.r) || 3, lines: a.lines, done: false }));
  function checkStoryAt() {
    if (!storyAt.length) return;
    const b = heroes[active].body;
    for (const a of storyAt) {
      if (a.done) continue;
      const dx = b.pos.x - a.p.x; const dz = b.pos.z - a.p.z;
      if (dx * dx + dz * dz <= a.r * a.r && Math.abs(b.pos.y - a.p.y) < Math.max(3, a.r)) { a.done = true; speak(a.lines); }
    }
  }
  // the Underside: below `def.under` the world fades into the dark below the level
  const under = Number.isFinite(def.under) ? def.under : null;
  let depthK = 0;
  const fellUnder = new Set();
  function updateDepth(dt) {
    if (under === null) return;
    const y = heroes[active].body.pos.y;
    const tgt = clamp((under - y) / 10, 0, 1);
    depthK += (tgt - depthK) * Math.min(1, dt * 2.2);
    try { R.setDepth?.(depthK); } catch { /* ignore */ }
    for (const hh of heroes) {
      if (def.pocket && fellUnder.has(hh.id) && hh.body.pos.y > under + 2) fellUnder.delete(hh.id);   // back up: a new fall counts again
      if (!hh.alive || fellUnder.has(hh.id) || hh.body.pos.y > under - 3) continue;
      fellUnder.add(hh.id);
      if (def.pocket) {
        ms.falls++;
        if (mission && mission.kind === 'nofall') failMission(L(`${nm(hh)} fell`, `${nm(hh)} ${gx(hh, 'упал', 'упала')}`));
        toast(api.toasts, L(`${nm(hh)} fell into the Underside! Grab the coins, then ride a rift geyser ⇧ back up.`, `${nm(hh)} ${gx(hh, 'провалился', 'провалилась')} в Изнанку! Собери монеты и возвращайся наверх на гейзере разлома ⇧.`), 'info', 3600);
        continue;
      }
      if (fellUnder.size === 1) {
        toast(api.toasts, L(`${nm(hh)} fell into the Underside! Find a rift geyser ⇧ to get back up.`, `${nm(hh)} ${gx(hh, 'провалился', 'провалилась')} в Изнанку! Найди гейзер разлома ⇧, чтобы вернуться наверх.`), 'info', 4200);
        onStory('under');
      } else toast(api.toasts, L(`${nm(hh)} is in the Underside.`, `${nm(hh)} в Изнанке.`), 'info', 2400);
    }
  }

  // ---------- missions ----------
  const mission = lv.mission || null;
  const ms = { failed: false, falls: 0, said: false };
  const defEnemies = (def.enemies || []).filter((e) => e && !e.gen && e.type !== 'warden' && e.type !== 'boss');
  function failMission(why) {
    if (!mission || ms.failed || over) return;
    ms.failed = true;
    sfx.tone(330, 0.18, 'sawtooth', 0.03); sfx.tone(247, 0.25, 'sawtooth', 0.03, 0, 0.14);
    toast(api.toasts, L(`Mission failed — ${why}. You can still clear the level.`, `Миссия провалена: ${why}. Уровень всё ещё можно пройти.`), 'bad', 3400);
  }
  function missionMet() {
    if (!mission || ms.failed) return false;
    switch (mission.kind) {
      case 'nohit': return st.hits === 0;
      case 'nofall': return ms.falls === 0;
      case 'time': return st.time <= (Number(mission.t) || par);
      case 'deep': return under !== null && shardList.filter((x) => x.pos.y < under).every((x) => x.taken);
      case 'hunter': {
        const recs = (W.debug && W.debug.enemies) || [];
        return recs.filter((e) => defEnemies.includes(e.src)).every((e) => !e.alive);
      }
      case 'shards': return (W.shards || 0) >= (W.shardsTotal || 0);
      case 'coins': return coinState.got >= (Number(mission.n) || 1);
      case 'nopower': return !st.powers;
      case 'pacifist': return !st.enemies;
      case 'allcoins': return !!pk && coinState.got >= pk.total;
      default: return false;
    }
  }
  function updateMission() {
    if (!mission || ms.failed || over || mode !== 'play') return;
    if (mission.kind === 'time' && st.time > (Number(mission.t) || par)) failMission(L('the clock ran out', 'время вышло'));
  }
  // the mission, live: a line in the objectives panel (or in its place) with a countdown or a count, green when it is
  // met, red and struck through the moment it fails
  const misEl = mission ? h('div', { class: 'nr-mis', 'aria-hidden': 'true' }) : null;
  let misT = 0, misKey = '', misPlaced = false;
  function placeMission() {
    if (!misEl || misPlaced) return;
    misPlaced = true;
    const panel = view.querySelector('.nr-obj:not(.nr-obj--chip)');
    if (panel) panel.append(misEl); else { misEl.classList.add('nr-mis--solo'); view.append(misEl); }
  }
  function paintMission(dt) {
    if (!misEl) return;
    misT -= dt;
    if (misT > 0) return;
    misT = 0.25;
    placeMission();
    let extra = '', state = ms.failed ? 'failed' : '';
    const k = mission.kind;
    if (!ms.failed) {
      if (k === 'time') { const left = Math.max(0, (Number(mission.t) || par) - st.time); extra = fmtTime(left); if (left < 15) state = 'warn'; }
      else if (k === 'shards') { extra = `${W.shards || 0}/${W.shardsTotal || 0}`; if (missionMet()) state = 'done'; }
      else if (k === 'coins' || k === 'allcoins') { const need = k === 'coins' ? Number(mission.n) || 1 : (pk ? pk.total : 0); extra = `${coinState.got}/${need}`; if (missionMet()) state = 'done'; }
      else if (k === 'hunter') { const recs = (W.debug && W.debug.enemies) || []; const all = recs.filter((e) => defEnemies.includes(e.src)); extra = `${all.filter((e) => !e.alive).length}/${all.length}`; if (missionMet()) state = 'done'; }
    }
    const key = `${state}|${extra}|${LANG}`;
    if (key === misKey) return;
    const wasFailed = misKey.startsWith('failed');
    misKey = key;
    misEl.className = 'nr-mis' + (misEl.parentNode === view ? ' nr-mis--solo' : '') + (state ? ` is-${state}` : '');
    misEl.textContent = `${state === 'failed' ? '✗' : state === 'done' ? '✓' : '★'} ${L('Mission', 'Миссия')}: ${tr(mission.text)}${extra ? ' · ' + extra : ''}`;
    if (state === 'failed' && !wasFailed && !reducedMotion()) { misEl.classList.remove('is-shake'); void misEl.offsetWidth; misEl.classList.add('is-shake'); }
  }
  let bossShown = '';
  let bossT = 0;
  function paintBoss(dt) {
    bossT -= dt;
    if (bossT > 0) return;
    bossT = 0.1;
    let b = null;
    try { b = W.boss ? W.boss() : null; } catch { b = null; }
    bossEl.classList.toggle('on', !!b && mode === 'play');
    if (!b) return;
    const key = `${tr(b.name)}|${b.phase}|${b.phases}`;
    if (key !== bossShown) {
      bossShown = key;
      bossName.textContent = tr(b.name);
      bossPips.textContent = '';
      for (let i = 1; i <= b.phases; i++) bossPips.append(h('i', { class: i < b.phase ? 'done' : i === b.phase ? 'cur' : '' }));
    }
    bossFill.style.width = `${Math.round(b.hp01 * 1000) / 10}%`;
    if (bossHp >= 0 && b.hp01 < bossHp - 0.001) screenFx('chroma', b.alive ? 0.05 : 0.22);   // every blow on a boss lands visibly
    bossHp = b.hp01;
    bossEl.classList.toggle('open', b.open);
    bossEl.classList.toggle('down', !b.alive);
  }

  // ---------- world events ----------
  const pendingTips = [];
  let shownTips = 0;
  let shardCombo = 0;
  let shardT = 0;
  let portalIn = 0;
  function tip(raw) {
    const text = tr(raw);
    if (!text) return;
    shownTips++;
    toast(api.toasts, text, 'info', clamp(2200 + text.length * 45, 3200, 6500));
  }
  function onShard(ev) {
    const p = ev.pos ? toV3(ev.pos, new THREE.Vector3()) : null;
    let best = null;
    let bd = 3;
    const ref = p || (heroIndex(ev.hero) >= 0 ? heroes[heroIndex(ev.hero)].body.pos : null);
    if (ref) for (const s of shardList) { if (s.taken) continue; const d = s.pos.distanceTo(ref); if (d < bd) { bd = d; best = s; } }
    if (best) best.taken = true;
    shardCombo = shardT > 0 ? shardCombo + 1 : 1;
    shardT = 2.2;
    sfx.good(shardCombo);
    if (p) { fx.sparkle?.(p.clone(), '#ffd166'); fx.text?.(p.clone().setY(p.y + 0.6), '+1', '#ffd166'); }
    const total = W.shardsTotal || 0;
    if (total && W.shards >= total) {
      later(() => { sfx.power(); toast(api.toasts, L('Every shard found! ★', 'Все осколки найдены! ★'), 'good', 2600); }, 250);
      api.say(L('Every shard found.', 'Все осколки найдены.'));
    }
  }
  let gatesUsed = 0;
  let quakeT = -9;
  // a big centred title for a moment (arena waves)
  function showBanner(title, sub) {
    waveEl.textContent = '';
    waveEl.append(h('b', null, title), sub ? h('span', null, sub) : '');
    waveEl.classList.remove('on'); void waveEl.offsetWidth; waveEl.classList.add('on');
  }
  // ---------- coins and power-ups ----------
  const COINS_PER_HEART = 25;
  function onPickups(evs) {
    for (const ev of evs) {
      const hh = heroes[heroIndex(ev.hero)];
      if (!hh) continue;
      if (ev.type === 'coin') {
        coinState.got++; coinState.life++;
        fx.sparkle?.(ev.pos, '#ffd35a');
        if (!au.play('coin', { at: ev.pos, vol: 0.6, rate: 1 + (coinState.got % 5) * 0.03, jitter: 0.01 })) sfx.tone(1560 + (coinState.got % 5) * 90, 0.06, 'square', 0.022, 0, 0.0);
        if (coinState.life % COINS_PER_HEART === 0) {
          // a heart back for whoever is lowest (or a burst of score if nobody is hurt)
          let best = null;
          for (const o of heroes) if (o.hearts < o.S.hearts && (!best || o.hearts / o.S.hearts < best.hearts / best.S.hearts)) best = o;
          if (best) {
            best.hearts++; paintHearts(heroes.indexOf(best), false);
            toast(api.toasts, L(`${COINS_PER_HEART} coins — +1 ♥ for ${nm(best)}!`, `${COINS_PER_HEART} монет — +1 ♥: ${nm(best)}!`), 'good', 2200);
          } else toast(api.toasts, L(`${COINS_PER_HEART} coins — +250 score!`, `${COINS_PER_HEART} монет — +250 очков!`), 'good', 1800);
          sfx.power();
        }
      } else if (ev.type === 'power') {
        const P = POWER[ev.kind];
        if (!P) continue;
        let say = tr(P.say);
        if (P.weapon) { giveWeapon(hh, ev.kind); say = L(`${tr(P.say)} ${hh.ammo} rounds.`, `${tr(P.say)} Зарядов: ${hh.ammo}.`); }
        else if (ev.kind === 'ammo') {
          const w = weaponOf(hh);
          if (w) { const add = Math.ceil(GUNS[w].ammo * 0.6); hh.ammo = Math.min(GUNS[w].ammo * 3, hh.ammo + add); hh.bag[w] = hh.ammo; say = L(`+${add} rounds for the ${tr(POWER[w].name).toLowerCase()} (${hh.ammo}).`, `+${add} ${plural(add, ROUNDS)} — ${tr(POWER[w].name)} (${hh.ammo}).`); }
          else { giveWeapon(hh, 'blaster', 40); say = L('Ammo — and a blaster to use it with: 40 rounds.', 'Патроны — и бластер к ним: 40 зарядов.'); }
        } else hh.pw[ev.kind] = P.time;
        st.powers = (st.powers || 0) + 1;
        if (mission && mission.kind === 'nopower') failMission(L(`${nm(hh)} took a power-up`, `${nm(hh)} ${gx(hh, 'взял', 'взяла')} бонус`));
        fx.burst?.(ev.pos, P.color, 22, 4);
        sfx.power();
        toast(api.toasts, `${nm(hh)}: ${say}`, 'good', 2600);
        api.say(L(`${nm(hh)} picked up ${tr(P.name)}.`, `${nm(hh)} ${gx(hh, 'подобрал', 'подобрала')}: ${tr(P.name)}.`));
      }
    }
  }
  let shownPowers = '';
  let shownFire = false;
  function paintPowers() {
    const hh = heroes[active];
    const fire = !!weaponOf(hh);
    if (fire !== shownFire) {
      shownFire = fire;
      paintHint();
    }
    const guns = owned(hh);
    const list = Object.keys(POWER).filter((k) => !POWER[k].weapon && hh.pw[k] > 0);
    const key = list.map((k) => k + Math.ceil(hh.pw[k])).join('|') + '#' + guns.map((k) => k + (hh.bag[k] || 0)).join('|') + '@' + (weaponOf(hh) || '');
    touchEl.classList.toggle('nr-touch--guns', guns.length > 1);
    touchEl.classList.toggle('nr-touch--moves', movesOf(hh));
    if (key === shownPowers) return;
    shownPowers = key;
    powersEl.textContent = '';
    const cur = weaponOf(hh);
    for (const k of guns) {
      const n = hh.bag[k] || 0;
      const low = n <= Math.max(2, Math.ceil(GUNS[k].ammo * 0.15));
      powersEl.append(h('span', { class: 'nr-pw nr-pw--' + k + (k === cur ? ' cur' : ' off') + (low ? ' low' : '') }, h('b', null, tr(POWER[k].name)), ' ', `${n} ⁍`,
        k === cur ? (touchUI ? L(' · hold FIRE', ' · держи ОГОНЬ') : L(' · hold E', ' · держи E')) : ''));
    }
    if (guns.length > 1) powersEl.append(h('span', { class: 'nr-pw nr-pw--hint' }, touchUI ? L('⟳ GUN', '⟳ ОРУЖИЕ') : L('Q next gun', 'Q след. оружие')));
    for (const k of list) {
      const left = hh.pw[k];
      powersEl.append(h('span', { class: 'nr-pw nr-pw--' + k + (left < 3 ? ' low' : '') }, h('b', null, tr(POWER[k].name)), ' ', String(Math.ceil(left))));
    }
    powersEl.classList.toggle('on', list.length + guns.length > 0);
  }

  function onGate(ev) {
    const i = heroIndex(ev.hero);
    if (i < 0 || over) return;
    const hh = heroes[i];
    const b = hh.body;
    if (hh.dashT > 0) endDash(hh, false);
    const from = b.pos.clone();
    const yaw = typeof ev.yaw === 'number' ? ev.yaw : hh.yaw;
    spotNear(toV3(ev.to, tC), yaw, i, b.pos, hh);
    b.vel.set(0, 0, 0); b.grounded = false; b.ground = null; b.wall = null;
    hh.pound = null; hh.gliding = false; hh.jumpBuf = 0; hh.inv = Math.max(hh.inv, 0.8);
    hh.yaw = hh.yawVis = yaw;
    hh.prev.copy(b.pos); hh.root.position.copy(b.pos); hh.root.rotation.y = yaw;
    fx.burst?.(from.setY(from.y + 1), '#5ef2c0', 26, 6);
    fx.shockwave?.(b.pos.clone().setY(b.pos.y + 0.05), '#5ef2c0', 2.4);
    fx.burst?.(b.pos.clone().setY(b.pos.y + 0.8), hh.S.color, 20, 4);
    if (!au.play('geyser', { at: b.pos, vol: 0.9 })) { sfx.tone(300, 0.4, 'sine', 0.06, 1200); sfx.tone(900, 0.2, 'triangle', 0.04, 0, 0.3); }
    if (hh.active) { startSwoop(); buzz(40); }
    if (!gatesUsed++) toast(api.toasts, L('Rift geyser — whoosh, back up!', 'Гейзер разлома — вжух, и наверх!'), 'good', 2000);
    onStory('gate');
  }
  function onEvents(evs) {
    if (!evs || !evs.length) return;
    for (const ev of evs) {
      if (!ev || !ev.type) continue;
      switch (ev.type) {
        case 'shard': onShard(ev); break;
        case 'checkpoint': {
          const p = toV3(ev.pos, new THREE.Vector3());
          const moved = p.distanceTo(cp.pos) > 0.5;
          cp.pos.copy(p);
          if (typeof ev.yaw === 'number') cp.yaw = ev.yaw;
          if (moved && mode !== 'intro') {
            if (!au.play('checkpoint', { at: p, vol: 0.9, ref: 8 })) sfx.power();
            fx.shockwave?.(p.clone().setY(p.y + 0.05), '#3ddc97', 2.6);
            fx.text?.(p.clone().setY(p.y + 2.2), L('CHECKPOINT', 'ЧЕКПОИНТ'), '#3ddc97');
            toast(api.toasts, L('Checkpoint ✓', 'Чекпоинт ✓'), 'good', 1600);
            api.say(L('Checkpoint.', 'Чекпоинт.'));
          }
          break;
        }
        case 'hurt': hurt(ev); break;
        case 'void': fell(ev); break;
        case 'gate': onGate(ev); break;
        case 'crumble':
          if (ev.big && clock - quakeT > 0.6) { quakeT = clock; shakeCam(0.8); if (!au.play('quake', { vol: 1 })) { sfx.noise(0.9, 0.2, 500); sfx.tone(70, 0.7, 'sine', 0.09, 40); } buzz([60, 40, 90]); }
          break;
        case 'signal':
          if (ev.on) onStory(String(ev.id));
          if (mode !== 'intro') {
            if (au.play(ev.on ? 'switch_on' : 'switch_off', { at: ev.pos || null, vol: 0.8, ref: 6 })) { /* sampled */ }
            else if (ev.on) { sfx.tone(660, 0.07, 'square', 0.03); sfx.tone(990, 0.1, 'square', 0.03, 0, 0.07); }
            else { sfx.tone(700, 0.07, 'square', 0.025); sfx.tone(470, 0.1, 'square', 0.025, 0, 0.07); }
          }
          break;
        case 'tip': if (mode === 'intro') pendingTips.push(ev.text); else tip(ev.text); break;
        case 'alarm':
          if (ev.boss && ev.phase === 1) onStory(`${ev.boss}:start`);
          if ((ev.boss || ev.kind === 'warden') && ev.phase && !ev.open) au.roar(ev.kind, ev.pos);
          if (ev.boss && ev.open) { toast(api.toasts, L('Shield down — ZAP it now!', 'Щит снят — бей РАЗРЯДОМ!'), 'good', 2000); if (!au.play('boss_shield', { at: ev.pos || null, vol: 1, ref: 12, max: 200 })) sfx.power(); }
          if (ev.kind === 'sweep') { if (!au.play('sweep', { at: ev.pos || null, vol: 0.9, ref: 10, max: 160 })) sfx.tone(180, 0.5, 'sawtooth', 0.04, 360); toast(api.toasts, L('Floor beam! Jump it — or let Brick take it.', 'Луч по полу! Перепрыгни — или подставь Брика.'), 'bad', 1800); break; }
          if (!(ev.boss || ev.kind === 'warden') || !ev.phase) { if (!au.play('alert', { at: ev.pos || null, vol: 0.8, ref: 6 })) { sfx.tone(880, 0.1, 'square', 0.04); sfx.tone(880, 0.1, 'square', 0.04, 0, 0.16); } }
          if (ev.pos) fx.text?.(toV3(ev.pos, new THREE.Vector3()).add(tB.set(0, 2.4, 0)), '!', '#ff5f6d');
          break;
        case 'enemyDown': {
          st.enemies++;
          if (debris) {
            const recent = clock - shot.t < 0.5;
            try { debris.kill(toV3(ev.feet || ev.pos, new THREE.Vector3()), ev.kind, ev.variant, ev.boss, recent ? shot.dir : null, { how: ev.how, weapon: recent ? shot.wk : '', at: recent ? shot.at : null, pos: ev.pos ? toV3(ev.pos, new THREE.Vector3()) : null }); } catch { /* ignore */ }
          }
          // enemies sometimes drop ammo
          if (pk && !ev.boss && ev.how !== 'fall' && Math.random() < (def.arena ? 0.3 : 0.18)) { try { pk.spawn('ammo', toV3(ev.feet || ev.pos, new THREE.Vector3())); } catch { /* ignore */ } }
          if (arena) arena.frag(ev);
          if (mission && mission.kind === 'pacifist' && !ev.boss) failMission(L('an enemy was fragged', 'враг уничтожен'));
          if (!au.play(ev.boss ? 'boss_down' : 'enemy_down', { at: ev.pos || null, vol: 1, ref: ev.boss ? 14 : 5, max: ev.boss ? 260 : 90 })) { sfx.good(3); sfx.noise(0.2, 0.08, 2400); }
          if (ev.pos) { const p = toV3(ev.pos, new THREE.Vector3()); fx.burst?.(p.clone().setY(p.y + 0.6), '#3ddc97', 26, 5); fx.text?.(p.clone().setY(p.y + 1.6), '+50', '#3ddc97'); }
          break;
        }
        case 'portal': {
          const inside = Math.max(0, ev.inside | 0);
          const need = Math.max(1, ev.need | 0 || heroes.length);
          if (inside > portalIn && inside < need) {
            if (!au.play('portal', { vol: 0.8, rate: 1 + inside * 0.08, jitter: 0 })) sfx.tone(392 + inside * 98, 0.16, 'triangle', 0.05);
            toast(api.toasts, L(`Portal: ${inside} of ${need} — bring ${need - inside === 1 ? 'the last hero' : 'the others'}!`, `Портал: ${inside} из ${need} — ${need - inside === 1 ? 'веди последнего героя' : 'веди остальных'}!`), 'info', 2400);
          }
          portalIn = inside;
          portalN.textContent = String(inside);
          portalEl.classList.toggle('on', inside > 0);
          break;
        }
        case 'break':
          if (debris && ev.pos) { try { debris.shatter(toV3(ev.pos, new THREE.Vector3()), { size: ev.size ? [ev.size.x, ev.size.y, ev.size.z] : [1.6, 2.4, 1.6], material: 'stone', ember: 0.18 }); } catch { /* ignore */ } }
          if (!au.play('crumble', { at: ev.pos || null, vol: 1, ref: 6 })) { sfx.noise(0.45, 0.16, 1100); sfx.tone(90, 0.3, 'sine', 0.08, 50); }
          shakeCam(0.3);
          break;
        case 'exit': reachExit(); break;
        case 'shot': if (mode !== 'intro') au.shot(ev); break;
        case 'bounce': {
          const i = heroIndex(ev.hero);
          if (i < 0) break;
          const hh = heroes[i];
          const b = hh.body;
          const power = Number(ev.power) || 16;
          if (b.vel.y < power * 0.5) b.vel.y = power;
          b.grounded = false;
          hh.jumped = true; hh.cut = false; hh.sinceGround = COYOTE + 1; hh.jumpBuf = 0;
          hh.airJumps = hh.S.airJumps; hh.glideFuel = GLIDE_TIME; hh.dashReady = true;
          if (hh.pound) hh.pound = null;
          if (!au.play('bounce', { at: b.pos, vol: 0.85 })) sfx.tone(260, 0.28, 'sine', 0.07, 820);
          fx.burst?.(b.pos.clone(), '#3ddc97', 16, 4);
          break;
        }
        default: break;
      }
    }
  }

  // ---------- switching ----------
  function select(i, force) {
    if (mode === 'intro') skipIntro();
    if (over || mode === 'won' || i < 0 || i >= heroes.length || i === active) return false;
    if (N && !force && !N.canSelect(i)) return false;     // online: a hero another player has is theirs
    if (coop && i === active2) active2 = active;          // P1 takes P2's hero: they swap
    const prev = heroes[active];
    prev.active = false; prev.gliding = false;
    active = i;
    const hh = heroes[i];
    hh.active = true;
    if (mode === 'play') startSwoop(); else snapCamera();
    paintTeam(); paintHint();
    sfx.tone(523, 0.07, 'triangle', 0.05); sfx.tone(784, 0.1, 'triangle', 0.05, 0, 0.06);
    fx.sparkle?.(hh.body.pos.clone().setY(hh.body.pos.y + hh.S.height + 0.2), hh.S.color);
    if (!hh.hintShown && mode === 'play') {
      hh.hintShown = true;
      const t = touchUI ? {
        vera: { en: 'Vera: hold JUMP to glide. ZAP hits nodes and drones from afar.', ru: 'Вера: держи ПРЫЖОК, чтобы планировать. РАЗРЯД бьёт по узлам и дронам издалека.' },
        pix: { en: 'Pix: JUMP twice for a double jump, DASH in the air — and she fits through low tunnels.', ru: 'Пикс: ПРЫЖОК дважды — двойной прыжок, РЫВОК в воздухе. И она пролезает в низкие лазы.' },
        brick: { en: 'Brick: pushes crates, holds heavy plates, walks through lasers. POUND smashes cracked floors.', ru: 'Брик: толкает ящики, держит тяжёлые плиты, ходит сквозь лазеры. УДАР разбивает треснувший пол.' },
      }[hh.id] : {
        vera: { en: 'Vera: hold Space to glide. E zaps nodes and drones from afar.', ru: 'Вера: держи Пробел, чтобы планировать. E бьёт разрядом по узлам и дронам издалека.' },
        pix: { en: 'Pix: Space twice for a double jump, Shift dashes, E sniffs out shards — and she fits through low tunnels.', ru: 'Пикс: Пробел дважды — двойной прыжок, Shift — рывок, E — нюх на осколки. И она пролезает в низкие лазы.' },
        brick: { en: 'Brick: pushes crates, holds heavy plates, walks through lasers. Jump, then E: ground-pound.', ru: 'Брик: толкает ящики, держит тяжёлые плиты, ходит сквозь лазеры. Прыжок, потом E — удар о землю.' },
      }[hh.id];
      if (t) toast(api.toasts, tr(t), 'info', 3400);
    }
    api.say(L(`Now playing ${nm(hh)}.`, `Теперь ты играешь за ${acc(hh)}.`));
    return true;
  }
  function cycle(d) {
    if (heroes.length < 2) { if (mode === 'play') toast(api.toasts, L('Only Vera in this level.', 'На этом уровне только Вера.'), 'info', 1400); return; }
    let i = (active + d + heroes.length) % heroes.length;
    if (coop && i === active2) i = (i + d + heroes.length) % heroes.length;
    if (N) for (let k = 0; k < heroes.length && !N.selectable(i); k++) i = (i + d + heroes.length) % heroes.length;
    if (i !== active2) select(i);
  }
  // P2 switches among the heroes P1 is not playing
  function cycle2(d) {
    if (!coop || heroes.length < 3) return;
    let i = active2;
    do { i = (i + d + heroes.length) % heroes.length; } while (i === active);
    if (i === active2) return;
    heroes[active2].gliding = false;
    active2 = i;
    paintTeam(); paintHint();
    sfx.tone(392, 0.07, 'triangle', 0.05); sfx.tone(587, 0.1, 'triangle', 0.05, 0, 0.06);
    fx.sparkle?.(heroes[i].body.pos.clone().setY(heroes[i].body.pos.y + heroes[i].S.height + 0.2), heroes[i].S.color);
  }
  function setCoop(on) {
    if (on && N) { toast(api.toasts, L('Online, every player has their own hero.', 'Онлайн у каждого игрока свой герой.'), 'info', 2000); return; }
    if (touchUI && on) { toast(api.toasts, L('Two players needs a keyboard or gamepads.', 'Для двух игроков нужна клавиатура или геймпады.'), 'info', 2200); return; }
    if (on && heroes.length < 2) { toast(api.toasts, L('Two players from level 2 on — this level has one hero.', 'Вдвоём можно играть со 2-го уровня — здесь только один герой.'), 'info', 2400); return; }
    coop = !!on;
    active2 = coop ? heroes.findIndex((x, i) => i !== active) : -1;
    try { window.localStorage.setItem(COOP_KEY, coop ? '1' : '0'); } catch { /* ignore */ }
    coopBtn.classList.toggle('on', coop);
    coopBtn.setAttribute('aria-pressed', String(coop));
    paintTeam(); paintHint();
    if (coop) toast(api.toasts, L(`2 players! P2 plays ${nm(heroes[active2])}: arrows move · Enter jump · Right Shift ability · / dash · . switch — or a gamepad.`, `2 игрока! P2 играет за ${acc(heroes[active2])}: стрелки — ходьба · Enter — прыжок · правый Shift — умение · / — рывок · . — смена. Или геймпад.`), 'good', 5200);
    else toast(api.toasts, L('Back to one player.', 'Снова один игрок.'), 'info', 1600);
  }

  // ---------- HUD painting ----------
  function paintHearts(i, hit) {
    const c = cards[i];
    const hh = heroes[i];
    [...c.hearts.children].forEach((el, k) => el.classList.toggle('off', k >= hh.hearts));
    c.el.setAttribute('aria-label', L(`${nm(hh)}, ${hh.hearts} of ${hh.S.hearts} hearts${hh.active ? ', playing' : ''}. Key ${i + 1}.`, `${nm(hh)}, сердец: ${hh.hearts} из ${hh.S.hearts}${hh.active ? ', в игре' : ''}. Клавиша ${i + 1}.`));
    if (hit) { c.el.classList.remove('hit'); void c.el.offsetWidth; c.el.classList.add('hit'); }
    c.el.classList.toggle('low', hh.hearts <= 1);
  }
  function paintTeam() {
    cards.forEach((c, i) => { c.el.classList.toggle('on', i === active); c.el.classList.toggle('p2', coop && i === active2); c.el.classList.toggle('p1', coop && i === active); c.el.setAttribute('aria-pressed', String(i === active)); paintHearts(i, false); });
  }
  const K = (t) => h('span', { class: 'g-key' }, t);
  function paintHint() {
    const hh = heroes[active];
    hintEl.textContent = '';
    hintEl.className = `nr-hint nr-hint--${hh.id}`;
    const SP = L('Space', 'Пробел');
    const parts = {
      vera: [K(SP), L(' jump · hold to ', ' прыжок · держи — '), h('b', null, L('glide', 'полёт')), ' ', meterEl, ' · ', K('E'), ' ', h('b', null, L('zap', 'разряд'))],
      pix: [K(SP), '×2 ', h('b', null, L('double jump', 'двойной прыжок')), ' · ', K('Shift'), ' ', h('b', null, L('dash', 'рывок')), ' ', meterEl, ' · ', K('E'), L(' sniff · low tunnels', ' нюх · низкие лазы')],
      brick: [K(SP), ' + ', K('E'), ' ', h('b', null, L('ground-pound', 'удар о землю')), L(' · pushes crates · heavy · laser-proof', ' · толкает ящики · тяжёлый · лазеры нипочём')],
    }[hh.id] || [];
    const fire = !!(hh.pw && weaponOf(hh));
    const many = hh.bag && GUN_ORDER.filter((k) => (k === hh.weapon ? hh.ammo : hh.bag[k] || 0) > 0).length > 1;
    hintEl.append(h('span', { class: 'nr-hint-n' }, coop ? 'P1 ' + nm(hh) : nm(hh)), ...parts, ...(fire ? [' · ', K('E'), L(' hold to ', ' держи — '), h('b', null, L('fire', 'огонь'))] : []), ...(many ? [' · ', K('Q'), L(' next gun', ' след. оружие')] : []));
    if (coop && active2 >= 0) {
      hintEl.append(h('br'), h('span', { class: 'nr-hint-n nr-hint-p2' }, 'P2 ' + nm(heroes[active2])), K('←↑↓→'), L(' move · ', ' ходьба · '), K('Enter'), L(' jump · ', ' прыжок · '), K('R-Shift'), L(' ability · ', ' умение · '), K('/'), L(' dash · ', ' рывок · '), K('.'), L(' switch · ', ' смена · '), K(','), L(' gun — or a gamepad', ' оружие — или геймпад'));
    }
    actIc.textContent = hh.S.glide ? '⚡' : hh.S.dash ? '»' : '▼';
    actTxt.textContent = hh.S.glide ? L('ZAP', 'РАЗРЯД') : hh.S.dash ? L('DASH', 'РЫВОК') : L('POUND', 'УДАР');
    actBtn.setAttribute('aria-label', hh.S.glide ? L('Zap', 'Разряд') : hh.S.dash ? L('Dash', 'Рывок') : L('Ground-pound', 'Удар о землю'));
    actBtn.className = `nr-tb nr-tb--act nr-tb--${hh.id}`;
    if (fire) { actIc.textContent = '✸'; actTxt.textContent = L('FIRE', 'ОГОНЬ'); actBtn.setAttribute('aria-label', L('Fire', 'Огонь')); actBtn.classList.add('nr-tb--fire'); }
  }
  let shownSec = -1;
  let shownShards = -1;
  let shownCoins = -1;
  let shownMeter = -1;
  let shownCd = -1;
  let qPaintT = 0;
  function paintHud(dt) {
    const sec = Math.floor(st.time);
    if (sec !== shownSec) {
      shownSec = sec;
      timeEl.textContent = fmtTime(st.time);
      const v = bar.item('time');
      if (v) v.className = 'hud-v' + (st.time > par ? ' warn' : '');
    }
    if (W.shards !== shownShards) {
      const first = shownShards < 0;
      shownShards = W.shards;
      bar.set('shards', `${W.shards}/${W.shardsTotal || 0}`, (W.shardsTotal && W.shards >= W.shardsTotal ? 'good' : '') + (first ? '' : ' bump'));
    }
    if (pk && pk.total && coinState.got !== shownCoins) {
      const first = shownCoins < 0;
      shownCoins = coinState.got;
      bar.set('coins', `${coinState.got}/${pk.total}`, (coinState.got >= pk.total ? 'good' : '') + (first ? '' : ' bump'));
    }
    paintPowers();
    const hh = heroes[active];
    let m = -1;
    if (hh.S.glide) m = hh.glideFuel / GLIDE_TIME;
    else if (hh.S.dash) m = hh.dashReady && hh.dashT <= 0 ? 1 : 0;
    m = Math.round(m * 50) / 50;
    if (m !== shownMeter) {
      shownMeter = m;
      meter.style.width = `${Math.round(Math.max(0, m) * 100)}%`;
      meterEl.classList.toggle('empty', m <= 0);
      jumpBtn.style.setProperty('--fuel', hh.S.glide && !hh.body.grounded ? String(m) : '1');
    }
    const cd = hh.S.glide ? Math.round((hh.zapCd / ZAP_CD) * 20) / 20 : hh.S.dash ? (hh.dashReady ? 0 : 1) : 0;
    if (cd !== shownCd) { shownCd = cd; actBtn.style.setProperty('--cd', String(cd)); }
    qPaintT -= dt;
    if (qPaintT <= 0) { qPaintT = 2; paintQuality(); }
  }

  // ---------- quality ----------
  let qPref = readQuality();
  function paintQuality() {
    const tier = R.quality || 'high';
    const label = qPref === 'auto' ? `${tr(QNAME.auto)} · ${tr(QNAME[tier] || tier).toLowerCase()}` : tr(QNAME[qPref] || qPref);
    qBtn.textContent = '';
    qBtn.append(h('span', { class: 'nr-q-ic', 'aria-hidden': 'true' }, '◈'), h('span', { class: 'nr-q-t' }, label));
    qBtn.setAttribute('aria-label', L(`Graphics quality: ${label}. Click to change.`, `Качество графики: ${label}. Нажми, чтобы сменить.`));
    qBtn.title = L('Graphics quality', 'Качество графики');
    qBtn2.textContent = L(`Graphics: ${label}`, `Графика: ${label}`);
  }
  function setQuality(qv) {
    if (!QUALITIES.includes(qv)) return;
    qPref = qv;
    saveQuality(qv);
    try { R.setQuality(qv); } catch (err) { if (debug) console.warn(err); }
    paintQuality();
    fit();
    needRender = true;
  }
  function cycleQuality() { setQuality(QUALITIES[(QUALITIES.indexOf(qPref) + 1) % QUALITIES.length]); sfx.click(); }

  // ---------- pause ----------
  function togglePause(force) {
    const want = typeof force === 'boolean' ? force : !paused;
    if (want === paused || over || !W || gate === 1) return;
    paused = want;
    au.pause(paused);
    pauseEl.hidden = !paused;
    view.classList.toggle('nr-paused', paused);
    pauseIc.textContent = paused ? '▶' : '❚❚';
    pauseTxt.textContent = paused ? L('Resume', 'Продолжить') : L('Pause', 'Пауза');
    pauseBtn.setAttribute('aria-label', paused ? L('Resume', 'Продолжить') : L('Pause', 'Пауза'));
    if (paused) {
      clearInput();
      needRender = true;
      paintQuality();
      if (!touchUI) resumeBtn.focus({ preventScroll: true });
    } else api.stage.focus({ preventScroll: true });
    api.say(paused ? L('Paused.', 'Пауза.') : L('Resumed.', 'Продолжаем.'));
  }

  // ---------- the portal's lock (course.js): a small question about this level's lesson before the heroes go through ----------
  let gate = 0;                  // 1 = the lock is open on the screen and the world stands still, 2 = answered
  let closeGate = null;
  function reachExit() {
    if (over || gate === 1) return;
    if (gate === 2 || N || !Number.isInteger(api.index) || !lockWaits(api.index + 1)) { win(); return; }
    gate = 1; clearInput(); au.pause(true); api.toasts.textContent = '';
    try { closeGate = openLock({ host: view, level: api.index + 1, say: (t) => api.say(t), onDone: () => { gate = 2; closeGate = null; au.pause(false); api.stage.focus({ preventScroll: true }); win(); } }); } catch (err) { console.warn('Neon Rift: portal lock off', err); gate = 2; au.pause(false); win(); }
  }

  // ---------- win ----------
  function win() {
    if (over) return;
    over = true;
    mode = 'won';
    screenFx('ring', 0);
    const total = W.shardsTotal || 0;
    const got = Math.min(total, W.shards || 0);
    let all = got >= total;
    let fast = st.time <= par;
    let stars = 1 + (all ? 1 : 0) + (fast ? 1 : 0);
    let met = missionMet();
    // online: the host's numbers count for everyone, and the team mission adds its line
    let netWin = null;
    if (N) { try { netWin = N.onWin({ stars, all, fast, met }); } catch (err) { if (debug) console.warn(err); } }
    if (netWin) ({ stars, all, fast, met } = netWin);
    const fresh = met ? saveMission(api.index + 1) : false;
    // living.js: puzzle objectives, diamonds, the bank and the reward chest add their lines and points
    let bonus = null;
    try { bonus = live ? live.finish({ won: true, stars, all, fast, met, fresh, time: st.time, hits: st.hits, respawns: st.respawns, coins: coinState.got, coinsTotal: pk ? pk.total : 0, enemies: st.enemies, index: api.index }) : null; } catch (err) { if (debug) console.warn(err); }
    const score = (bonus ? bonus.score : 0) + Math.max(100, 1000 + got * 100 + (all ? 500 : 0) + Math.max(0, Math.round((par - st.time) * 10)) + st.enemies * 50 - st.respawns * 50 + (met ? 1500 : 0) + coinState.got * 10);
    const coinBest = saveCoins(api.index + 1, coinState.got);
    talkEl.classList.remove('on'); talk.q.length = 0;
    au.voiceSeq(Array.isArray(story.outro) ? story.outro : []);   // the outro, spoken over the results
    bossEl.classList.remove('on');
    heroes.forEach((hh) => { hh.gliding = false; if (hh.dashT > 0) endDash(hh, false); });
    for (const hh of heroes) fx.burst?.(hh.body.pos.clone().setY(hh.body.pos.y + 1), hh.S.color, 26, 4);
    view.classList.add('nr-won');
    cam.manualT = 0;
    const outro = Array.isArray(story.outro) && story.outro.length ? story.outro.map(([who, text]) => L(`${tr((CAST[who] || CAST.vera).name)}: “${tr(text)}”`, `${tr((CAST[who] || CAST.vera).name)}: «${tr(text)}»`)).join(' ') : null;
    const say = outro || (stars === 3 ? L('Every shard, under par, everyone through. That’s how a team does it!', 'Все осколки, быстрее нормы, все прошли. Вот как работает команда!')
      : !all && !fast ? L('We made it! There are shards left behind — and the clock beat us this time.', 'Прошли! Но осколки остались — и время в этот раз нас обогнало.')
        : !all ? L('Through the rift! A few shards are still out there.', 'Сквозь разлом! Несколько осколков ещё ждут.') : L('Every shard! Now let’s do it under par.', 'Все осколки! Теперь давай быстрее нормы.'));
    api.finish({
      won: true, stars, score,
      title: stars === 3 ? L('Flawless rift run', 'Безупречный проход') : L('Rift cleared', 'Разлом пройден'),
      say,
      stats: [[L('Time', 'Время'), fmtTime(st.time)], [L('Par', 'Норма'), `${fmtTime(par)}${fast ? ' ✓' : ''}`], [L('Shards', 'Осколки'), `${got} / ${total}`],
        ...(pk && pk.total ? [[L('Coins', 'Монеты'), `${coinState.got} / ${pk.total}${coinBest > coinState.got ? L(` · best ${coinBest}`, ` · рекорд ${coinBest}`) : coinState.got >= pk.total ? ' ✓' : ''}`]] : []),
        [L('Respawns', 'Возрождения'), String(st.respawns)], ...(st.enemies ? [[L('Frags', 'Фраги'), String(st.enemies)]] : []),
        ...(mission ? [[L('Mission', 'Миссия'), met ? `✓ ${tr(mission.text)}${fresh ? L(' · NEW +1500', ' · НОВОЕ +1500') : ' +1500'}` : `✗ ${tr(mission.text)}`]] : []), ...(bonus ? bonus.stats : []), ...(netWin && netWin.stats ? netWin.stats : [])],
      lesson: lv.lesson,
      delay: motion ? 1900 : 900,
    });
  }

  // ---------- layout ----------
  function fit() {
    const full = api.stage.classList.contains('stage--full');
    api.area.classList.toggle('nr-area--touch', touchUI);
    view.classList.toggle('nr-touchui', touchUI);
    api.stage.classList.toggle('stage--nr-touch', touchUI);
    if (full) view.style.height = '';
    else {
      const header = document.querySelector('header');
      const top = header ? header.getBoundingClientRect().height : 0;
      const w = view.clientWidth || api.area.clientWidth || 640;
      const tipsH = touchUI ? 0 : tips.getBoundingClientRect().height + 10;
      const avail = window.innerHeight - top - tipsH - 60;
      const hgt = clamp(Math.min(avail, w * (w < 600 ? 1.5 : 0.66)), 300, 980);
      view.style.height = `${Math.round(hgt)}px`;
    }
    resize();
    placeToasts();
  }
  function placeToasts() {
    const sr = api.stage.getBoundingClientRect();
    const below = touchUI && heroes.length ? teamEl : bar.el;
    const r = below.getBoundingClientRect();
    const top = (touchUI ? r.bottom : r.top + Math.min(r.height, 64)) - sr.top + 8;
    api.stage.style.setProperty('--nr-toast-top', `${Math.max(8, Math.round(top))}px`);
  }
  let lastW = 0;
  let lastH = 0;
  let aspectK = 1;     // a tall, narrow view (a phone held upright) sees little sideways: pull the camera back
  function resize() {
    const w = Math.max(1, Math.round(view.clientWidth));
    const hgt = Math.max(1, Math.round(view.clientHeight));
    if (w === lastW && hgt === lastH) return;
    lastW = w; lastH = hgt;
    const asp = w / hgt;
    aspectK = asp < 0.95 ? 1 + (0.95 - asp) * 0.5 : 1;
    try { R.setSize(w, hgt); } catch (err) { if (debug) console.warn(err); }
    needRender = true;
  }
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resize()) : null;
  ro?.observe(view);
  const onResize = () => fit();
  window.addEventListener('resize', onResize);
  // leaving full screen in the middle of a run pauses it; either way the layout is redone
  const onFull = (e) => {
    if (!e.detail && mode === 'play' && !paused && !over) togglePause(true);
    window.requestAnimationFrame(fit);
  };
  api.stage.addEventListener('g-fullscreen', onFull);
  const onLost = (e) => {
    e.preventDefault();
    if (over) return;
    if (!paused) togglePause(true);
    toast(api.toasts, L('The browser reset the 3D graphics. Choose “All levels” and start again.', 'Браузер сбросил 3D-графику. Выбери «Все уровни» и начни заново.'), 'bad', 6000);
  };
  canvas.addEventListener('webglcontextlost', onLost);

  // ---------- frame ----------
  function frame(dt) {
    pollPad();
    if ((paused && !N) || gate === 1) {     // online the pause menu opens but the shared world keeps running
      if (needRender) { needRender = false; try { R.render(0); } catch { /* ignore */ } }
      return;
    }
    if (hitStop > 0) { hitStop -= dt; dt *= 0.15; }
    if ((fxT -= dt) <= 0) {
      fxT = 0.15;
      const ah = heroes[active];
      const live = mode === 'play' && !over && ah && ah.alive;
      view.classList.toggle('nr-low', !!(live && motion && ah.hearts === 1 && ah.S.hearts > 1));
      view.classList.toggle('nr-fast', !!(live && motion && (ah.dashT > 0 || ah.slideT > 0 || ah.rollT > 0 || pwLeft(ah, 'speed') > 0)));
    }
    clock += dt; MO.env.t += dt;
    if (mode === 'play' && !over) st.time += dt;
    shardT = Math.max(0, shardT - dt);
    updWind(dt);
    if ((windEl.dataset.t = (+windEl.dataset.t || 0) + dt) > 0.25) {
      windEl.dataset.t = 0;
      const show = wind.base >= 1.5 && mode === 'play';
      windEl.classList.toggle('on', show);
      if (show) {
        const ang = Math.atan2(wind.x, wind.z) - cam.yaw;          // 0 = blowing away from the camera
        windArrow.style.transform = `rotate(${(-ang * 180 / Math.PI - 90).toFixed(0)}deg)`;
        windTxt.textContent = L(` ${wind.speed.toFixed(1)} m/s`, ` ${wind.speed.toFixed(1).replace('.', ',')} м/с`);
      }
    }
    const input = mode === 'play' && !over && !paused ? readInput() : null;
    press.jump = press.action = press.dash = press.kick = false;
    const input2 = coop && active2 >= 0 && mode === 'play' && !over ? readInput2() : null;
    press2.jump = press2.action = press2.dash = false;
    if (N) { try { N.frame(dt, input); } catch (err) { if (debug) console.warn(err); } }
    // the heroes: the active one gets the input, the others idle where they are
    const steps = Math.max(1, Math.min(4, Math.ceil(dt / MAX_STEP)));
    const h2 = dt / steps;
    for (let k = 0; k < steps; k++) {
      // online: guests' heroes get their players' inputs on the host; a guest steps only its own hero
      for (let i = 0; i < heroes.length; i++) { const hh = heroes[i]; const ni = N ? N.input(i) : undefined; if (ni === false) continue; stepHero(hh, h2, ni !== undefined ? ni : hh.active ? input : i === active2 ? input2 : null); }
      if (input) { input.jumpPressed = false; input.actionPressed = false; input.dashPressed = false; }
      if (input2) { input2.jumpPressed = false; input2.actionPressed = false; input2.dashPressed = false; }
      if (N) N.stepped();
    }
    let evs = null;
    try { evs = W.update(clock, dt, heroes); } catch (err) { if (debug) console.warn(err); }
    if (N) { try { evs = N.world(evs, dt); } catch (err) { if (debug) console.warn(err); } }
    onEvents(evs);
    if (build) { try { build.events(evs); } catch (err) { if (debug) console.warn(err); } }
    try { ch5.update(dt); } catch (err) { if (debug) console.warn(err); }
    if (falls) { try { falls.update(dt, heroes, heroes[active].body.pos); } catch (err) { if (debug) console.warn(err); } }
    if (ch6) { try { ch6.update(dt, clock, mode, over); } catch (err) { if (debug) console.warn(err); } }
    try { paintReticle(clock); } catch { reticle.sp.visible = false; }
    try { culler.update(dt); } catch { /* ignore */ }
    if (debris) { try { debris.setTier(R.quality); debris.update(dt); } catch (err) { if (debug) console.warn(err); } }
    if (arena) { try { arena.update(dt); } catch (err) { if (debug) console.warn(err); } }
    if (decor && R.quality !== decorQ) { decorQ = R.quality; decor.setQuality(decorQ); }
    if (env) { try { env.update(dt, clock); } catch (err) { if (debug) console.warn(err); } }
    if (pk) { let pe = null; try { pe = pk.update(clock, dt, heroes, pwLeft); } catch (err) { if (debug) console.warn(err); } if (pe && pe.length) onPickups(pe); }
    if (live) { try { live.update(dt, clock, wind, mode, over); } catch (err) { if (debug) console.warn(err); } }
    if (build) { try { build.update(dt, clock); } catch (err) { if (debug) console.warn(err); } }
    for (const hh of heroes) animateHero(hh, dt);
    if (mode === 'intro' && intro) updateIntro(dt);
    else updateCamera(dt, input);
    paintHud(dt);
    updateTalk(dt);
    au.frame(camera, dt, wind);
    if (mode === 'play') { checkStoryAt(); updateMission(); }
    updateDepth(dt);
    paintBoss(dt);
    paintMission(dt);
    try { R.setShadowFocus?.(heroes[active].body.pos); } catch { /* ignore */ }
    try { fx.update?.(dt); } catch (err) { if (debug) console.warn(err); }
    try { R.render(dt); } catch (err) { if (debug) console.warn(err); }
    needRender = false;
  }
  // every real contact of a foot: a sound by surface and weight, a puff of dust when it comes down hard
  function footsteps(hh, dt) {
    hh.stepT -= dt;
    const n = hh.model.nSteps || 0;
    if (!n || !hh.alive || !near(hh)) return;
    const light = hh.id === 'pix'; let top = 0;
    for (let i = 0; i < n; i++) { const c = hh.model.steps[i]; top = Math.max(top, c.v); if (debris && c.v > (light ? 1.3 : hh.S.heavy ? 0.7 : 1.05) && hh.sinceGround < 0.05) { try { debris.step(c, hh.S.heavy ? 0.42 : light ? 0.12 : 0.18); } catch { /* ignore */ } } }
    if (hh.stepT > 0 || hh.speedSm < 0.6 || hh.dashT > 0 || hh.rollT > 0 || hh.slideT > 0) return;
    hh.stepT = 0.115;
    au.footstep(hh, clamp(0.55 + 0.35 * top, 0.5, 1.15));
  }
  function animateHero(hh, dt) {
    const b = hh.body;
    const air = !b.grounded && (hh.sinceGround > 0.09 || b.vel.y > 0.5);
    let a;
    if (!hh.alive) a = 'dead';
    else if (over) a = 'cheer';
    else if (hh.hurtT > 0) a = 'hurt';
    else if (hh.pound) a = hh.pound === 'hop' ? 'jump' : 'pound';
    else if (hh.zapT > 0) a = 'zap';
    else if (hh.dashT > 0) a = 'dash';
    else if (hh.rollT > 0) a = 'roll';
    else if (hh.slideT > 0) a = 'slide';
    else if (hh.kickT > 0) a = 'kick';
    else if (hh.gliding) a = 'glide';
    else if (air) a = b.vel.y > 0 ? (hh.doubleT > 0 ? 'double' : 'jump') : 'fall';
    else if (b.pushing && hh.speedSm > 0.15) a = 'push';
    else a = hh.speedSm > 0.4 ? 'run' : 'idle';
    const s = hh.s;
    s.speed = hh.speedSm; s.vy = b.vel.y; s.grounded = !!b.grounded; s.action = a; s.active = hh.active; s.blink = hh.inv > 0;
    s.gun = !!weaponOf(hh); s.firing = hh.zapT > 0; s.wind = wind; s.guard = hh.guard;
    s.want = hh.yaw; s.hitT += dt;
    // what the hero stands on, and how far that moved since the last frame (platforms, lifts, crates, other heroes)
    const g = b.grounded ? b.ground : null;
    s.gdx = s.gdy = s.gdz = 0;
    if (g && g.kind !== 'static' && typeof g.x === 'number') {
      if (g === hh.ride) { s.gdx = g.x - hh.rideX; s.gdy = g.y - hh.rideY; s.gdz = g.z - hh.rideZ; if (Math.abs(s.gdx) + Math.abs(s.gdy) + Math.abs(s.gdz) > 2) s.gdx = s.gdy = s.gdz = 0; }
      hh.ride = g; hh.rideX = g.x; hh.rideY = g.y; hh.rideZ = g.z;
    } else {
      hh.ride = null;
      if (N && b.grounded && hh.speedSm < 0.3) { s.gdx = b.pos.x - hh.root.position.x; s.gdy = b.pos.y - hh.root.position.y; s.gdz = b.pos.z - hh.root.position.z; if (Math.abs(s.gdx) + Math.abs(s.gdy) + Math.abs(s.gdz) > 0.6) s.gdx = s.gdy = s.gdz = 0; }   // a team-mate online, standing on something that moves
    }
    // pushing: where the face of the crate is, for the hands
    if (a === 'push') {
      const fx0 = Math.sin(hh.yawVis); const fz0 = Math.cos(hh.yawVis);
      const hit = W.raycast(mo3.set(b.pos.x, b.pos.y + 0.55, b.pos.z), md3.set(fx0, 0, fz0), b.radius + 0.9);
      s.face = hit ? hit.dist : 0; s.faceTop = hit && hit.ref && Number.isFinite(hit.ref.maxY) ? hit.ref.maxY - b.pos.y : 1;
    }
    hh.root.position.copy(b.pos);
    hh.root.rotation.y = hh.yawVis;
    try { hh.model.update(clock, dt, s); } catch (err) { if (debug) console.warn(err); }
    footsteps(hh, dt);
    try { paintGun(hh, dt); } catch (err) { if (debug) console.warn(err); }
    au.hero(hh, dt);
  }

  // ---------- the living world: sagging platforms, wind, critters, depth, puzzles, coins and diamonds ----------
  try {
    live = createLiving({ api, lv, def, index: api.index, W, R, scene, camera, heroes, pk, fx, sfx, view, toast, debug,
      say: (t) => api.say(tr(t)), banner: (a, b) => showBanner(tr(a), tr(b)), mission: () => ({ mission, failed: ms.failed }), stats: () => st, coins: () => coinState.got });
  } catch (err) { console.warn('Neon Rift: living world off', err); live = null; }
  // ---------- construction (build.js): the Hideout, joint missions (joint.js), build spots, materials ----------
  try {
    build = createBuild({ api, lv, def, W, R, scene, camera, canvas, view, heroes, fx, sfx, debris, bar, debug, later, live: () => live,
      toast: (t, kind, ms) => toast(api.toasts, tr(t), kind, ms), say: (t) => api.say(tr(t)), banner: (a, b) => showBanner(tr(a), tr(b)),
      p1: () => heroes[active], p2: () => (coop && active2 >= 0 ? heroes[active2] : null), camYaw: () => cam.yaw,
      mode: () => mode, paused: () => paused, coop: () => coop, setCoop: (on) => setCoop(on), emit: (ev) => onEvents([ev]),
      finish: (r) => { if (over) return; over = true; try { W.clearShots?.(); } catch { /* ignore */ } api.finish(r); },
      missions: () => JOINT.map((m) => ({ key: 'joint:' + m.id, name: m.name, blurb: m.blurb })) });
  } catch (err) { console.warn('Neon Rift: construction off', err); build = null; }
  // ---------- chapters 6 and 7: tides, live water and rails, ghost trains, quicksand, sun mirrors, sandstorms ----------
  let ch6 = null;
  if (wants6(def)) {
    try {
      ch6 = createCh6({ def, W, R, scene, heroes, fx, sfx, index: api.index, quality: R.quality, debug, wind,
        hurt: (id, dmg, from) => hurt({ hero: id, dmg, from }), fall: (id) => fell({ hero: id }),
        toast: (t, kind, ms) => toast(api.toasts, tr(t), kind, ms), shake: (k) => shakeCam(k) });
    } catch (err) { console.warn('Neon Rift: chapter 6 off', err); ch6 = null; }
  }

  // ---------- language switch while the level runs (from the pause menu): repaint, keep the run ----------
  const onLang = () => {
    for (const [n, t] of liveText) n.textContent = tr(t);
    paintPause(); paintTips(); paintHint(); paintTeam(); paintQuality();
    pauseTxt.textContent = paused ? L('Resume', 'Продолжить') : L('Pause', 'Пауза');
    pauseBtn.setAttribute('aria-label', paused ? L('Resume', 'Продолжить') : L('Pause', 'Пауза'));
    pauseBtn.title = L('Pause (P)', 'Пауза (P)');
    coopBtn.title = L('Two players on one screen (C)', 'Два игрока на одном экране (C)');
    windEl.title = L('Wind', 'Ветер');
    teamEl.setAttribute('aria-label', L('Heroes', 'Герои'));
    canvas.setAttribute('aria-label', L(`3D view of ${tr(lv.name)}`, `3D-вид: ${tr(lv.name)}`));
    jumpBtn.setAttribute('aria-label', L('Jump', 'Прыжок'));
    swBtn.setAttribute('aria-label', L('Switch hero', 'Сменить героя'));
    gunBtn.setAttribute('aria-label', L('Next gun', 'Следующее оружие'));
    shownPowers = ''; bossShown = '';
    relabelShell(api.stage);
    needRender = true;
    if (paused) pauseEl.querySelector('.nr-lang [aria-pressed="true"]')?.focus({ preventScroll: true });
  };
  window.addEventListener('neonrift:lang', onLang);

  // ---------- start ----------
  later(() => { speak(story.intro); if (mission) toast(api.toasts, L(`Mission: ${tr(mission.text)}`, `Миссия: ${tr(mission.text)}`), 'info', 4200); }, motion ? 1300 : 300);
  // two players: remembered from the last time (keyboard and gamepad only)
  try { if (window.localStorage.getItem(COOP_KEY) === '1' && !touchUI && heroes.length > 1) { coop = true; active2 = heroes.findIndex((x, i) => i !== active); coopBtn.classList.add('on'); coopBtn.setAttribute('aria-pressed', 'true'); } } catch { /* ignore */ }
  paintTeam(); paintHint(); paintQuality();
  fit();
  if (motion) buildIntro();
  else { mode = 'play'; snapCamera(); updateCamera(0, null); later(() => endIntroBanner(), 1400); }
  function endIntroBanner() { banner.classList.add('out'); later(() => banner.remove(), 600); }
  if (!motion) {
    for (const t of pendingTips.splice(0)) tip(t);
    api.say(L(`${tr(lv.name)}. Get ${heroes.length > 1 ? 'every hero' : 'Vera'} into the portal.`, `${tr(lv.name)}. Доведи до портала ${heroes.length > 1 ? 'всех героев' : 'Веру'}.`));
  }
  // ---------- online: a room's level (online.js); null when playing alone or on one screen ----------
  try {
    N = attachOnline({
      api, def, index: api.index, W, heroes, view, fx, sfx, st, par,
      get clock() { return clock; }, set clock(v) { clock = v; },
      get active() { return active; }, get mode() { return mode; }, get over() { return over; },
      select: (i, force) => select(i, force), skip: () => skipIntro(), win: () => win(), quit: () => api.quit(),
      paintHearts: (i, hit) => paintHearts(i, hit), hitFlash: () => hitFlash(), toast: (t, kind, ms) => toast(api.toasts, t, kind, ms),
      coopOff: () => { coopBtn.hidden = true; if (!coop) return; coop = false; active2 = -1; coopBtn.classList.remove('on'); coopBtn.setAttribute('aria-pressed', 'false'); paintTeam(); paintHint(); },
    });
  } catch (err) { console.warn('Neon Rift: online off', err); N = null; }
  const stopLoop = loop((raw) => { frame(raw * speed); return true; });

  // ---------- debug hook (?debug only) ----------
  if (debug) {
    const vec = (v) => [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)];
    const virtBtn = { jump: 0, action: 0, dash: 0 };
    window.__nr = {
      world: W,
      net: () => N,
      live: () => live,
      build: () => build,
      pk,
      culler,
      coop: (on) => { if (on !== undefined) setCoop(!!on); return { coop, p1: heroes[active].id, p2: active2 >= 0 ? heroes[active2].id : null }; },
      decor: () => decor,
      env: () => env,
      debris: () => debris,
      ch5: () => ch5,
      audio: () => au.debug(),
      au,
      ch6: () => ch6,
      wind: (speed, dir) => { if (speed !== undefined) wind.base = speed; if (dir !== undefined) wind.dir = dir; return { x: +wind.x.toFixed(2), z: +wind.z.toFixed(2), speed: +wind.speed.toFixed(2) }; },
      coins: () => coinState.got,
      power: (kind, t = 10) => { heroes[active].pw[kind] = t; },
      hearts: (n) => { heroes[active].hearts = n; paintHearts(active, false); },
      screenFx: (kind, stop) => screenFx(kind, stop),
      fire: () => { const hh = heroes[active]; hh.zapCd = 0; zap(hh, !!weaponOf(hh)); },
      // scripted co-op walk for the site clips: P1 forward-left, P2 forward-right, both jump now and then
      hold: (i) => { keys.delete('KeyW'); keys.delete('ArrowUp'); if (i % 8 < 6) { keys.add('KeyW'); keys.add('ArrowUp'); keys.add(i % 16 < 8 ? 'KeyA' : 'KeyD'); keys.add(i % 16 < 8 ? 'ArrowRight' : 'ArrowLeft'); } else { keys.delete('KeyA'); keys.delete('KeyD'); keys.delete('ArrowLeft'); keys.delete('ArrowRight'); } if (i % 8 === 3) { press.jump = true; press2.jump = true; } },
      weapon: (kind, rounds) => { const hh = heroes[active]; giveWeapon(hh, kind, rounds); hh.zapCd = 0; },
      ammo: () => heroes[active].ammo,
      swap: (dir = 1) => switchGun(heroes[active], dir),
      bag: () => { const hh = heroes[active]; stow(hh); return { hand: weaponOf(hh), ...hh.bag }; },
      pw: () => ({ ...heroes[active].pw }),
      get R() { return R; },
      THREE,
      state: () => ({
        level: api.index + 1, name: tr(lv.name), mode, paused, over, time: +st.time.toFixed(2), par,
        shards: W.shards, shardsTotal: W.shardsTotal, active: heroes[active].id, heroes: heroes.map((x) => x.id),
        respawns: st.respawns, teamWipes: st.teamWipes, enemies: st.enemies, zaps: st.zaps, hits: st.hits, tips: shownTips,
        portal: portalIn, quality: qPref, tier: R.quality, touchUI, checkpoint: vec(cp.pos),
        cam: { yaw: +cam.yaw.toFixed(3), pitch: +cam.pitch.toFixed(3), dist: +cam.dist.toFixed(2), cur: +cam.cur.toFixed(2), pos: vec(camera.position), focus: vec(cam.disp), swoop: !!cam.swoop },
        stats: R.stats ? R.stats() : null,
      }),
      team: () => heroes.map((x) => ({
        id: x.id, active: x.active, pos: vec(x.body.pos), vel: vec(x.body.vel), grounded: !!x.body.grounded, hearts: x.hearts,
        action: x.s.action, inv: +x.inv.toFixed(2), gliding: x.gliding, glideFuel: +x.glideFuel.toFixed(2), airJumps: x.airJumps,
        dashReady: x.dashReady, dashing: x.dashT > 0, lastDash: +x.lastDash.toFixed(3), pound: x.pound, yaw: +x.yawVis.toFixed(3), pushing: !!x.body.pushing, alive: x.alive,
      })),
      setPos(id, x, y, z) {
        const i = heroIndex(id);
        if (i < 0) return false;
        const hh = heroes[i];
        hh.body.pos.set(x, y, z); hh.body.vel.set(0, 0, 0); hh.body.grounded = false; hh.body.ground = null;
        hh.prev.copy(hh.body.pos); hh.root.position.copy(hh.body.pos);
        if (hh.active) snapCamera();
        return true;
      },
      teleport(x, y, z) { return this.setPos(heroes[active].id, x, y, z); },
      select: (id) => select(typeof id === 'number' ? id : heroIndex(id)),
      press(name, ms = 90) {
        if (name === 'jump') { press.jump = true; virt.jump = true; virtBtn.jump++; const n = virtBtn.jump; later(() => { if (virtBtn.jump === n) virt.jump = false; }, ms); }
        else if (name === 'action') press.action = true;
        else if (name === 'dash') press.dash = true;
        else if (name === 'switch' || name === 'next') cycle(1);
        else if (name === 'prev') cycle(-1);
        else if (name === 'pause') togglePause();
        else if (name === 'recenter') recenter();
        else return false;
        return true;
      },
      hold(name, on = true) { if (name === 'jump') { virt.jump = !!on; if (on) press.jump = true; } return true; },
      move(x, y, ms = 0) { virt.on = !!(x || y); virt.x = x; virt.y = y; virt.world = false; virt.until = ms ? performance.now() + ms : 0; return true; },
      moveWorld(x, z, ms = 0) { virt.on = !!(x || z); virt.x = x; virt.y = z; virt.world = true; virt.until = ms ? performance.now() + ms : 0; return true; },
      camera(yaw, pitch, dist) {
        if (typeof yaw === 'number') cam.yaw = yaw;
        if (typeof pitch === 'number') cam.pitch = clamp(pitch, CAM.pitchMin, CAM.pitchMax);
        if (typeof dist === 'number') cam.dist = clamp(dist, CAM.min, CAM.max);
        cam.manualT = 0;
        return true;
      },
      look(dx, dy) { look.dx += dx; look.dy += dy; },
      zoom(f) { look.zoom *= f; },
      skip: () => skipIntro(),
      pause: (on) => togglePause(on),
      quality: (qv) => { if (qv) setQuality(qv); return { pref: qPref, tier: R.quality }; },
      cycleQuality,
      hurt: (id, dmg = 1, from) => hurt({ type: 'hurt', hero: id || heroes[active].id, dmg, from: from || null }),
      fall: (id) => fell({ type: 'void', hero: id || heroes[active].id }),
      emit: (ev) => onEvents([ev]),
      win: () => win(),
      lock: () => reachExit(),
      raycast: (o, d, m, opt) => W.raycast(new THREE.Vector3(...o), new THREE.Vector3(...d).normalize(), m, opt),
    };
  }

  // ---------- cleanup: everything this level made goes away ----------
  return () => {
    stopLoop();
    for (const id of timers) window.clearTimeout(id);
    timers.clear();
    document.removeEventListener('keydown', onDown);
    document.removeEventListener('keyup', onUp);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('neonrift:lang', onLang);
    document.removeEventListener('visibilitychange', onVis);
    api.stage.removeEventListener('g-fullscreen', onFull);
    api.stage.removeEventListener('pointerdown', onAnyPointer, true);
    view.removeEventListener('wheel', onWheel);
    view.removeEventListener('touchmove', onTouchMove);
    canvas.removeEventListener('webglcontextlost', onLost);
    ro?.disconnect();
    for (const hh of heroes) { try { hh.trail?.stop(); } catch { /* ignore */ } }
    try { pk?.dispose(); } catch { /* ignore */ }
    try { live?.dispose(); } catch { /* ignore */ }
    try { build?.dispose(); } catch { /* ignore */ }
    try { N?.dispose(); } catch { /* ignore */ }
    try { decor?.dispose(); } catch { /* ignore */ }
    try { env?.dispose(); } catch { /* ignore */ }
    try { debris?.dispose(); } catch { /* ignore */ }
    try { fxUi.dispose(); } catch { /* ignore */ }
    try { falls?.dispose(); } catch { /* ignore */ }
    try { au.dispose(); } catch { /* ignore */ }
    try { ch6?.dispose(); } catch { /* ignore */ }
    try { ch5.dispose(); } catch { /* ignore */ }
    try { scene.remove(reticle.sp); reticle.mat.dispose(); reticle.tex.dispose(); } catch { /* ignore */ }
    try { W.dispose(); } catch (err) { console.warn('Neon Rift: world cleanup failed', err); }
    for (const hh of heroes) {
      hh.root.removeFromParent();
      try { hh.model.dispose(); } catch (err) { console.warn('Neon Rift: hero cleanup failed', err); }
    }
    let gl = null;
    try { gl = R.renderer && R.renderer.getContext(); } catch { gl = null; }
    try { R.dispose(); } catch (err) { console.warn('Neon Rift: renderer cleanup failed', err); }
    // make sure the WebGL context is released now, not whenever the garbage collector gets to it
    try { if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* ignore */ }
    canvas.remove();
    view.remove();
    tips.remove();
    if (debug) delete window.__nr;
  };
}

// the shell's own texts in Russian (core.js keeps the English ones)
const SHELL_RU = {
  vera: 'Вера: ',
  starsOf: (n, max) => `${n} из ${max} ${plural(max, { ru: ['звезды', 'звёзд', 'звёзд'] }, 'ru')}`,
  soundOn: 'Звук вкл.', soundOff: 'Звук выкл.', sound: 'Звук', soundTitle: 'Звук вкл./выкл. (M)',
  full: 'Весь экран', fullOff: 'Обычный экран',
  levels: 'Уровни ', levelsTitle: 'К уровням (Esc)',
  choose: 'Выбери уровень',
  levelAria: (n, name, open, stars) => `Уровень ${n}: ${name}${open ? '' : ' (закрыт)'}${stars != null ? `, звёзд: ${stars}` : ''}`,
  chapters: 'Главы',
  levelTag: (n) => `УРОВЕНЬ ${String(n).padStart(2, '0')}`,
  locked: '🔒 сначала пройди предыдущий',
  best: (s) => `рекорд ${s}`,
  noScore: 'результата пока нет',
  endless: 'БЕЗ КОНЦА', endlessLabel: 'Без конца',
  unlockAfter: (n) => `🔒 откроется после уровня ${n}`,
  unlockAll: (n) => `🔒 откроется после всех ${n} уровней`,
  level: (n) => `Уровень ${n}`,
  isNew: (tag) => `НОВОЕ · ${tag}`,
  start: '▶ Старт ',
  allLevels: 'Все уровни',
  briefSay: (label, name) => `${label}: ${name}. Нажми Enter, чтобы начать.`,
  next: 'Следующий уровень ▶ ',
  unlocked: (name) => `${name}: открыто ▶`,
  again: '↻ Ещё раз', retry: '↻ Попробовать снова',
  share: '↗ Бросить вызов другу',
  shareText: (game, label, name, score, stars) => `Я прошёл ${label.toLowerCase()} «${name}» в ${game}: ${score} очков${stars ? ' ' + '★'.repeat(stars) : ''}. Сможешь больше? Бесплатно, прямо в браузере:`,
  shareCopied: 'Ссылка скопирована — отправь её другу',
  challenge: (score) => `Друг бросил тебе вызов: набери больше ${score} очков на этом уровне.`,
  beatFriend: 'Ты обошёл друга!',
  lineEndless: 'Отличный забег! Лучший результат сохранится в этом браузере.',
  lineLost: 'В этот раз не вышло. Прочитай подсказку ниже — и попробуем снова.',
  line3: 'Идеально — все три звезды!',
  line2: 'Пройдено! Здесь осталась ещё одна звезда.',
  line1: 'Пройдено! Здесь ждут ещё две звезды.',
  runOver: 'Забег окончен', cleared: 'Уровень пройден', failed: 'Уровень не пройден',
  newBest: 'НОВЫЙ РЕКОРД',
  upFrom: (n) => `Было ${n} ★`,
  whatThisWas: 'Что это было: ',
  resultSay: (title, score, stars) => `${title}. Очки: ${score}.${stars != null ? ` Звёзд: ${stars}.` : ''}`,
  int: (n) => fmtNum(n, 'ru'),
};
// ---------- the story in pictures: one animated illustration per chapter (story/chN.svg) ----------
const STORY_ALT = {
  1: { en: 'Neon City at night: a glowing rift in the sky pulls shards of light upward while Vera, Pix and Brick stand on a rooftop', ru: 'Неон-Сити ночью: светящийся разлом в небе тянет вверх осколки света, а Вера, Пикс и Брик стоят на крыше' },
  2: { en: 'The Underside: a cavern of glowing crystals where the Null Queen watches from the dark behind the three heroes', ru: 'Изнанка: пещера светящихся кристаллов, где из темноты за тремя героями следит Королева Пустоты' },
  3: { en: 'The Prism Labs: a white beam splits into colours through a prism while the Architect turns as a hologram above the heroes', ru: 'Лаборатории «Призма»: белый луч распадается в призме на цвета, а над героями вращается голограмма Архитектора' },
  4: { en: 'The Aurora Glacier: ice spires under the northern lights, the Frost Wyrm coiled behind them and snow falling on the heroes', ru: 'Ледник Сияния: ледяные шпили под северным сиянием, за ними свернулся Ледяной Змей, на героев падает снег' },
  5: { en: 'The Cascade Highlands: waterfalls and a lightning storm as the Magpie flies off with a stolen shard above the heroes', ru: 'Каскадное нагорье: водопады и гроза, а над героями улетает Сорока с украденным осколком' },
  6: { en: 'The Drowned Line: a flooded metro tunnel where a ghost train glides past, jellyfish drones glow over the water and the Conductor waits in the dark with a gold shard in its headlamp', ru: 'Затонувшая линия: затопленный тоннель метро, мимо скользит поезд-призрак, над водой светятся медузы-дроны, а в темноте ждёт Диспетчер с золотым осколком в фаре' },
  7: { en: 'The Glass Desert: dunes of glass sand under a white sun, a sun temple whose door opens to a mirrored sunbeam, a sun kite in the wind and the observatory domes on the horizon', ru: 'Стеклянная пустыня: дюны из стеклянного песка под белым солнцем, храм солнца, чья дверь открывается отражённому лучу, воздушный змей на ветру и купола обсерватории на горизонте' },
};
const CHAPTER_AT = [];          // level index → [chapter number, index of the chapter's first level]
{ let n = 0, first = 0; LEVELS.forEach((lv, i) => { const m = lv.chapter && /(\d+)/.exec(lv.chapter.en || ''); if (m) { n = +m[1]; first = i; } CHAPTER_AT[i] = [n, first]; }); }
const storyImg = (n, lazy) => h('img', { src: `/assets/play/neonrift/story/ch${n}.svg`, alt: tr(STORY_ALT[n]), width: '1200', height: '360', decoding: 'async', loading: lazy ? 'lazy' : 'eager' });
function chapterArt(lv, i) {
  const [n] = CHAPTER_AT[i] || [];
  return STORY_ALT[n] ? h('div', { class: 'nr-chart' }, storyImg(n, true)) : null;
}
function briefArt(i) {
  if (i === 'endless') return null;
  const [n, first] = CHAPTER_AT[i] || [];
  if (!STORY_ALT[n]) return null;
  const opens = first === i;
  return h('figure', { class: 'nr-story' + (opens ? ' nr-story--open' : '') }, storyImg(n),
    h('figcaption', null, h('b', null, tr(LEVELS[first].chapter)), opens ? h('span', null, L('A new chapter begins', 'Начинается новая глава')) : null));
}
const root = document.getElementById('game');
if (root) {
  root.lang = LANG;
  const game = new (withBuild(withOnline(withEconomy(withCourse(Game)))))(root, {   // hideout.js: the Hideout and joint missions   // economy.js adds the wallet, quests, shop and level-end chest; online.js the Online menu
    id: 'neon-rift',
    title: 'Neon Rift',
    levels: LEVELS,
    endless: ARENA,
    immersive: true,
    controls: {
      en: 'Move: WASD or arrows (the camera decides where forward is) · Jump: Space — hold for a higher jump; Vera glides while you hold it · E: ability — Vera zaps, Brick ground-pounds (in the air), Pix sniffs out shards · Shift: Pix dashes · Switch hero: Tab or 1 2 3 · Camera: drag with the mouse, Z / X, wheel zooms · P pause · F full screen · M sound · Esc levels. Phone: thumb stick, JUMP / ACTION / SWITCH, drag to look, pinch to zoom. Gamepad: sticks, A jump, X ability, B dash, LB/RB switch, Start pause.',
      ru: 'Ходьба: WASD или стрелки (вперёд — туда, куда смотрит камера) · Прыжок: Пробел — держи для высокого прыжка; пока держишь, Вера планирует · E: умение — Вера бьёт разрядом, Брик бьёт о землю (в прыжке), Пикс вынюхивает осколки · Shift: рывок Пикс · Смена героя: Tab или 1 2 3 · Камера: тяни мышью, Z / X, колесо — зум · P пауза · F весь экран · M звук · Esc уровни. Телефон: стик, ПРЫЖОК / УМЕНИЕ / СМЕНА, тяни для обзора, щипок — зум. Геймпад: стики, A прыжок, X умение, B рывок, LB/RB смена, Start пауза.',
    },
    howto: {
      en: 'Every hero in a level has to stand in the portal to open it. Shards and the par time earn the other two stars. Progress is saved in this browser only.',
      ru: 'Портал откроется, только когда в нём встанут все герои уровня. Осколки и норма времени приносят ещё две звезды. Прогресс сохраняется только в этом браузере.',
    },
    tr,
    get ui() { return LANG === 'ru' ? SHELL_RU : null; },
    menuExtra: () => langSwitch(),
    chapterArt,
    briefArt,
    play,
  });
  // a switch repaints the open screen in the new language; progress and a running level are kept
  window.addEventListener('neonrift:lang', () => {
    root.lang = LANG;
    if (game.mode === 'menu') { game.menu(); game.view.querySelector('.nr-lang [aria-pressed="true"]')?.focus({ preventScroll: true }); }
    else if (game.mode === 'brief' && game.cur != null) game.brief(game.cur);
    else relabelShell(game.stage);
  });
}
