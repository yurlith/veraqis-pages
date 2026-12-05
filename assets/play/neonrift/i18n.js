// VERAQIS Play — NEON RIFT: languages. English and Russian, both complete.
// Texts live where they are defined, as { en: '…', ru: '…' } (a plain string means "same in every language").
// The language is picked once at start: ?lang= → localStorage 'neonrift.lang' → the page (data-lang on #game or
// <html>, then <html lang>) → navigator.language (ru / uk / be / kk → Russian) → English. setLang() switches it
// at runtime, remembers the choice and fires the window event 'neonrift:lang' so open screens can repaint.
// Node-safe: the level validator imports modules that import this one, so nothing here touches the DOM on load
// unless a window exists.

export const LANGS = ['en', 'ru'];
const STORE = 'neonrift.lang';
const explicit = (v) => { const s = String(v || '').trim().toLowerCase().slice(0, 2); return LANGS.includes(s) ? s : null; };

function detect() {
  if (typeof window === 'undefined') return 'en';
  try { const v = explicit(new URLSearchParams(window.location.search).get('lang')); if (v) return v; } catch { /* ignore */ }
  try { const v = explicit(window.localStorage.getItem(STORE)); if (v) return v; } catch { /* storage blocked */ }
  try {
    const d = document.documentElement;
    const g = document.getElementById('game');
    const v = explicit(g && g.dataset.lang) || explicit(d.dataset.lang) || explicit(d.lang);
    if (v) return v;
  } catch { /* ignore */ }
  try {
    const nav = String(window.navigator.language || '').toLowerCase().slice(0, 2);
    if (['ru', 'uk', 'be', 'kk'].includes(nav)) return 'ru';
  } catch { /* ignore */ }
  return 'en';
}

export let LANG = detect();

// A text in the current language: plain strings come back as they are, { en, ru } objects give their LANG
// entry (English if that one is missing). null / undefined give ''.
export function tr(s, lang = LANG) {
  if (s == null) return '';
  if (typeof s !== 'object') return s;
  const v = s[lang];
  return v != null ? v : (s.en != null ? s.en : '');
}

// The right word form for a count: forms = { en: ['coin', 'coins'], ru: ['монета', 'монеты', 'монет'] }
// (a plain array is taken as English).
export function plural(n, forms, lang = LANG) {
  const f = Array.isArray(forms) ? forms : (forms && (forms[lang] || forms.en)) || [];
  if (!f.length) return '';
  const a = Math.abs(Number(n) || 0);
  if (lang === 'ru' && f.length >= 3 && !Array.isArray(forms)) {
    if (!Number.isInteger(a)) return f[1];
    const d = a % 10;
    const h = a % 100;
    if (d === 1 && h !== 11) return f[0];
    if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return f[1];
    return f[2];
  }
  return a === 1 ? f[0] : f[f.length > 1 ? 1 : 0];
}

export function setLang(l) {
  const v = explicit(l);
  if (!v) return LANG;
  LANG = v;
  if (typeof window === 'undefined') return LANG;
  try { window.localStorage.setItem(STORE, v); } catch { /* storage blocked */ }
  try { window.dispatchEvent(new CustomEvent('neonrift:lang', { detail: v })); } catch { /* ignore */ }
  return LANG;
}

// Helpers for data files.
// mapText(v, fn): fn applied to every language of a text (a plain string stays a plain string).
export function mapText(v, fn) {
  if (v == null || typeof v !== 'object') return fn(v, 'en');
  const out = {};
  for (const k of Object.keys(v)) out[k] = fn(v[k], k);
  return out;
}
// A whole number in the current language's style: 12,345 / 12 345.
export function fmtNum(n, lang = LANG) {
  const v = Math.round(Number(n) || 0);
  try { return v.toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US'); } catch { return String(v); }
}
