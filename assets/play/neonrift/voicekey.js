// NEON RIFT — spoken lines: the key of a line and the walk that finds every line in a level.
// The key is who says it + its English text, hashed (FNV-1a, 32 bit, base 36). It is shared by audio.js (at run
// time) and _dev/audio/extract_lines.mjs (when the voices are generated), so a line finds its recording in either
// language; a line whose English text changes has no voice until it is generated again (its subtitle still shows).
// Node-safe: no DOM.
export const SPEAKERS = ['vera', 'pix', 'brick', 'echo', 'queen', 'maw', 'architect', 'wyrm', 'magpie'];
const CAST = new Set(SPEAKERS);

export function voiceKey(who, text) {
  const en = String(text && typeof text === 'object' ? (text.en ?? text.ru ?? '') : (text ?? '')).normalize('NFC').trim();
  const s = `${who}|${en}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `${who}_${h.toString(36)}`;
}

// a spoken text: { en, ru } or a plain string with a space or punctuation in it (not a hero id like 'pix')
export const isLine = (t) => (typeof t === 'string' && !CAST.has(t) && /[\s.,!?…—]/.test(t))
  || (!!t && typeof t === 'object' && !Array.isArray(t) && (typeof t.en === 'string' || typeof t.ru === 'string'));

// Every [who, text] line anywhere in a level definition (story intro / outro / at / on, riddles, ambushes, a
// runner's taunts and end). fn(who, text, path) is called once per occurrence.
export function linesOf(def, fn, path = '') {
  const seen = new Set();
  (function walk(v, where) {
    if (!v || typeof v !== 'object' || seen.has(v)) return;
    seen.add(v);
    if (Array.isArray(v)) {
      if (v.length === 2 && typeof v[0] === 'string' && CAST.has(v[0]) && isLine(v[1])) { fn(v[0], v[1], where); return; }
      for (const x of v) walk(x, where);
      return;
    }
    if (Array.isArray(v.taunts)) for (const t of v.taunts) if (isLine(t)) fn(v.speaker || 'magpie', t, where + ':taunt');
    for (const k of Object.keys(v)) {
      if (k === 'blocks' || k === 'solve' || k === 'items') continue;
      walk(v[k], where);
    }
  })(def, path);
}
