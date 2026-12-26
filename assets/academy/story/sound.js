// Every sound of the story, made here from noise and a few oscillators. Silent until the visitor switches it on; the choice is remembered.
const KEY = 'veraqis.story.sound'; let ac = null, out = null, noise = null, loops = {}; const read = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
function open() {
  if (ac) return ac; const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ac = new A(); out = ac.createGain(); out.gain.value = .55; const c = ac.createDynamicsCompressor(); out.connect(c); c.connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return ac;
}
const gain = (v, to = out) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; }, hiss = (type, f, q, to) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(); s.buffer = noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(to); s.start(0, Math.random() * 2); return s; }, osc = (type, f, to, det = 0) => { const o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(to); o.start(); return o; };
const wobble = (param, f, depth) => { const g = ac.createGain(); g.gain.value = depth; g.connect(param); return osc('sine', f, g); };
const LOOPS = {      // each: fills a gain node, gives back what has to be stopped
  rain: (g) => [hiss('highpass', 2600, .3, gain(.05, g)), hiss('bandpass', 850, .5, gain(.07, g))], wind: (g) => { const v = gain(.10, g), s = hiss('bandpass', 260, 2.2, v); return [s, wobble(v.gain, .13, .06)]; },
  sea: (g) => { const v = gain(.10, g); return [hiss('lowpass', 420, .4, v), wobble(v.gain, .09, .07)]; }, hum: (g) => [osc('sine', 50, gain(.10, g)), osc('sine', 100, gain(.05, g)), osc('triangle', 150, gain(.012, g)), hiss('bandpass', 3000, 6, gain(.004, g))],
  tape: (g) => [hiss('highpass', 4200, .2, gain(.018, g)), osc('sine', 61, gain(.03, g)), wobble(gain(.01, g).gain, .8, .006)], drone: (g) => [osc('sine', 55, gain(.09, g)), osc('sine', 82.4, gain(.035, g), 4), osc('sine', 82.4, gain(.035, g), -5), hiss('lowpass', 180, .5, gain(.10, g))],
  pump: (g) => { const v = gain(.10, g); return [hiss('bandpass', 190, 3, v), wobble(v.gain, 1.4, .08), osc('sine', 47, gain(.05, g))]; }, train: (g) => { const v = gain(.06, g); return [hiss('bandpass', 1200, 1.4, v), wobble(v.gain, 4.6, .055)]; }, clock: () => [],
};
const hit = (type, f, q, vol, dur, delay = 0) => { const t = ac.currentTime + delay, g = gain(0), s = hiss(type, f, q, g); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0004, t + dur); s.stop(t + dur + .05); };
const ONCE = {
  on: () => { hit('bandpass', 2300, 3, .30, .035); hit('lowpass', 300, 1, .30, .05); }, off: () => { hit('bandpass', 1500, 3, .20, .03); }, key: () => { hit('bandpass', 1900 + Math.random() * 700, 2.5, .22, .03); hit('lowpass', 420, 1, .16, .04); },
  thunder: () => { hit('lowpass', 150, .6, .75, 3.6, .9); hit('lowpass', 420, .5, .25, 1.1, .85); }, bell: () => { const t = ac.currentTime; for (const [f, v] of [[1180, .06], [1480, .05], [2660, .025], [3340, .015]]) { const g = gain(0), o = osc('sine', f, g); for (let i = 0; i < 30; i++) { g.gain.setValueAtTime(v, t + i * .05); g.gain.exponentialRampToValueAtTime(v * .35, t + i * .05 + .045); } g.gain.exponentialRampToValueAtTime(.0003, t + 2.3); o.stop(t + 2.4); } },
  bolt: () => { hit('bandpass', 700, 2, .5, .12); hit('lowpass', 210, 1, .7, .22, .06); hit('bandpass', 2600, 5, .14, .4, .07); }, hang: () => { hit('bandpass', 900, 2, .4, .07); hit('lowpass', 260, 1, .4, .1); }, door: () => { hit('lowpass', 120, 1, .8, 1.3); hit('bandpass', 480, 9, .22, .9, .1); }, coin: () => { const t = ac.currentTime; for (const [f, v] of [[4200, .05], [6300, .035], [8800, .02]]) { const g = gain(0), o = osc('sine', f, g); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0002, t + 1.3); o.stop(t + 1.4); } },
};
export const sound = {
  on: read(), want: [],
  toggle() { this.on = !this.on; try { localStorage.setItem(KEY, this.on ? '1' : '0'); } catch { /* counts for this visit */ } if (this.on) { open()?.resume(); } else this.scene([]); return this.on; },
  /** The sounds that go on while a picture is shown; the others fade out. */
  scene(list) { this.want = list; if (!ac || ac.state !== 'running') { if (!this.on || !list.length || !ac) return; } for (const k of Object.keys(loops)) if (!list.includes(k)) { const l = loops[k]; delete loops[k]; l.g.gain.setTargetAtTime(0, ac.currentTime, .35); setTimeout(() => l.s.forEach((x) => { try { x.stop(); } catch { /* already silent */ } }), 1800); } for (const k of list) if (!loops[k] && LOOPS[k]) { const g = gain(0); loops[k] = { g, s: LOOPS[k](g) }; g.gain.setTargetAtTime(1, ac.currentTime, .6); } },
  play(name) { if (this.on && ac && ac.state === 'running' && ONCE[name]) ONCE[name](); },
};
// switched on in an earlier lesson: browsers allow sound only after a touch or a key
if (sound.on) for (const e of ['pointerdown', 'keydown']) addEventListener(e, function go() { removeEventListener(e, go); if (sound.on && open()) ac.resume().then(() => sound.scene(sound.want)); }, { passive: true });
