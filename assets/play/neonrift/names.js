// VERAQIS Play — NEON RIFT: names (names.js) — nicknames and team names that other players will see.
// A small, deliberately strict filter for English and Russian: allowed characters only, a length range, and
// no swear words or hate words — also when they are spelled with digits (5h1t), mixed alphabets (Latin letters
// that look Cyrillic and back) or separators (f.u.c.k). Players pick names; there is no chat (quick emotes only),
// so names are the only free text anyone sees. The server checks names again (nr_name_ok in schema.sql):
// this module only gives the player a quick answer.

// lower case, ё → е, leetspeak digits/symbols → letters, separators removed
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 6: 'b', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '|': 'i' };
// Cyrillic letters that look Latin → Latin, and the other way round
const CYR2LAT = { а: 'a', в: 'b', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', і: 'i', ї: 'i', ј: 'j' };
const LAT2CYR = { a: 'а', b: 'в', e: 'е', k: 'к', m: 'м', h: 'н', o: 'о', p: 'р', c: 'с', t: 'т', y: 'у', x: 'х', u: 'и', i: 'и', r: 'г', n: 'п' };

// word roots, matched anywhere in the folded name (strict on purpose: a false positive only means "pick another name")
const EN = ['fuck', 'fuk', 'fck', 'shit', 'cunt', 'bitch', 'nigg', 'niga', 'fag', 'whore', 'slut', 'dick', 'cock', 'pussy', 'rapist',
  'nazi', 'hitler', 'porn', 'asshole', 'bastard', 'retard', 'kkk', 'wank', 'twat', 'penis', 'vagina', 'boob', 'tits', 'jizz', 'heil'];
const RU = ['хуй', 'хуе', 'хуя', 'хуи', 'хер', 'пизд', 'пезд', 'бля', 'долбо', 'сука', 'суки', 'сучк', 'мудак', 'мудо',
  'пидор', 'пидар', 'педик', 'шлюх', 'гандон', 'залуп', 'дроч', 'говн', 'жопа', 'нацист', 'гитлер', 'порно', 'дебил', 'даун', 'чмо', 'урод', 'хохол', 'жид', 'чурк'];
// the short root еб- only at the start or after a vowel / ъ / ь (so Глеб, хлебушек, Себастьян are fine)
const EB = /(^|[аеиоуыэюяъь])еб([аулино]|$)/;
// names that pretend to be staff or the game itself
const RESERVED = ['admin', 'moderator', 'veraqis', 'support', 'system', 'official', 'админ', 'модератор'];

function fold(s) {
  let out = '';
  for (const ch of String(s).toLowerCase().replace(/ё/g, 'е')) {
    const c = LEET[ch] || ch;
    if (/[a-zа-я]/.test(c)) out += c;
  }
  return out;
}
const toLat = (s) => [...s].map((c) => CYR2LAT[c] || c).join('');
const toCyr = (s, b = 'в') => [...s].map((c) => (c === 'b' ? b : LAT2CYR[c] || c)).join('');
// Russian words typed in Latin letters ("suka", "pizda", "blya") — checked against a narrower list (PHON)
const DI = [['sch', 'щ'], ['shch', 'щ'], ['zh', 'ж'], ['kh', 'х'], ['ch', 'ч'], ['sh', 'ш'], ['ts', 'ц'], ['ya', 'я'], ['yu', 'ю'], ['yo', 'е'], ['ja', 'я'], ['ju', 'ю']];
const PH = { a: 'а', b: 'б', v: 'в', w: 'в', g: 'г', d: 'д', e: 'е', z: 'з', i: 'и', j: 'й', y: 'й', k: 'к', q: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', r: 'р', s: 'с', c: 'к', t: 'т', u: 'у', f: 'ф', h: 'х', x: 'х' };
function phon(s) { let t = s; for (const [a, b] of DI) t = t.split(a).join(b); return [...t].map((c) => PH[c] || c).join(''); }
const PHON = ['хуй', 'хуя', 'пизд', 'бля', 'сука', 'мудак', 'пидор', 'пидар', 'шлюх', 'гандон', 'залуп', 'дроч', 'говн', 'еблан', 'ебан', 'ебат', 'ебал', 'жопа', 'чмо'];
// collapse repeats ("fuuuck" → "fuck")
const squeeze = (s) => s.replace(/(.)\1+/g, '$1');

export function isRude(s) {
  const f = fold(s);
  if (!f) return false;
  const forms = [f, squeeze(f)];
  for (const x of forms) {
    const lat = toLat(x);
    const cyr = toCyr(x);
    const cyrB = toCyr(x, 'б');      // b read as б: only the longer roots (short ones would catch "Kebab", "Nebula")
    if (EB.test(cyr) || EN.some((w) => lat.includes(w)) || RU.some((w) => cyr.includes(w) || (w.length > 3 || w === 'бля' ? cyrB.includes(w) : false))) return true;
    const ph = phon(x);
    if (PHON.some((w) => ph.includes(w))) return true;
    if (RESERVED.some((w) => lat.includes(w) || cyr.includes(w))) return true;
  }
  return false;
}

// { ok, value, reason: 'short' | 'long' | 'chars' | 'rude' }
export function checkName(raw, { min = 3, max = 16 } = {}) {
  const value = String(raw == null ? '' : raw).normalize('NFC').replace(/\s+/g, ' ').trim();
  if ([...value].length < min) return { ok: false, value, reason: 'short' };
  if ([...value].length > max) return { ok: false, value, reason: 'long' };
  // letters (Latin, Cyrillic), digits, space, _ - . — and at least two letters; no links
  if (!/^[A-Za-zА-Яа-яЁё0-9 _.-]+$/.test(value) || (value.match(/[A-Za-zА-Яа-яЁё]/g) || []).length < 2 || /\.(com|ru|net|org|io|tech|gg)\b/i.test(value)) return { ok: false, value, reason: 'chars' };
  if (isRude(value)) return { ok: false, value, reason: 'rude' };
  return { ok: true, value, reason: '' };
}

export const NAME_REASON = {
  short: { en: 'Too short.', ru: 'Слишком коротко.' },
  long: { en: 'Too long.', ru: 'Слишком длинно.' },
  chars: { en: 'Use letters, digits, spaces, _ - . only.', ru: 'Только буквы, цифры, пробел и _ - .' },
  rude: { en: 'Please pick a friendlier name.', ru: 'Выбери, пожалуйста, имя подружелюбнее.' },
  taken: { en: 'That name is taken.', ru: 'Это имя уже занято.' },
};

// a friendly default for a new profile: "Neon Fox 482"
export function randomName(seed = Math.random()) {
  const a = ['Neon', 'Rift', 'Prism', 'Volt', 'Glide', 'Frost', 'Nova', 'Echo', 'Pixel', 'Spark'];
  const b = ['Fox', 'Golem', 'Bot', 'Runner', 'Comet', 'Wisp', 'Hawk', 'Lynx', 'Otter', 'Moth'];
  const n = Math.floor(seed * 1e6);
  return `${a[n % a.length]} ${b[Math.floor(n / 10) % b.length]} ${100 + (Math.floor(n / 100) % 900)}`;
}
