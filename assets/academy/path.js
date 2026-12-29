// The path: one lesson of the Academy for one level of Neon Rift, in the order in which things build on each other.
// Level n (1–30) belongs to lesson n here and to portal lock n (assets/play/neonrift/locks.js). Pure data and two reads of
// localStorage; used by the game, by the lesson pages and by the page /academy/path/.
const T = (en, ru) => ({ en, ru });
const S = (course, slug, en, ru, more) => ({ course, slug, name: T(en, ru), ...more });

export const PATH = [
  S('computer-zero', 'lamp-and-bit', 'One lamp, one bit', 'Одна лампочка — один бит'),
  S('computer-zero', 'kitchen-weights', 'Kitchen weights: binary numbers', 'Гирьки на весах: двоичные числа'),
  S('computer-zero', 'letters-and-colours', 'A coat check for letters and colours', 'Гардероб для букв и цветов'),
  S('computer-zero', 'locks-and-doors', 'Locks and doors: how a machine decides', 'Замки и двери: как машина решает'),
  S('computer-zero', 'carry-the-one', 'Carry the one: a machine that adds', 'Один в уме: машина, которая складывает'),
  S('computer-zero', 'the-latch', 'The bolt that remembers: memory', 'Задвижка, которая помнит: память'),
  S('computer-zero', 'cook-and-recipe', 'The cook and the recipe: the processor', 'Повар и рецепт: процессор'),
  S('computer-zero', 'railway-switch', 'The railway switch: conditions and loops', 'Стрелка на рельсах: условия и циклы', { extra: ['final-mission', T('Put the machine together', 'Собери машину')] }),
  S('crypto-zero', 'secret-note', 'A secret note: message, cipher, key', 'Секретная записка: сообщение, шифр, ключ'),
  S('crypto-zero', 'count-the-keys', 'Count the keys', 'Посчитай ключи'),
  S('crypto-zero', 'worn-buttons', 'Worn buttons: letters give themselves away', 'Стёртые кнопки: буквы выдают себя'),
  S('crypto-zero', 'two-switches', 'Two switches, one lamp', 'Два выключателя, одна лампа'),
  S('crypto-zero', 'one-time-page', 'A page used once', 'Страница на один раз'),
  S('crypto-zero', 'clock-arithmetic', 'Clock arithmetic', 'Арифметика на циферблате'),
  S('crypto-zero', 'mixing-paint', 'Mixing paint: a secret agreed in the open', 'Смешай краску: секрет при всех'),
  S('crypto-zero', 'open-padlocks', 'Open padlocks', 'Открытые замки'),
  S('crypto-zero', 'fingerprint-and-seal', 'A fingerprint and a seal', 'Отпечаток и печать'),
  S('crypto-zero', 'long-passwords', 'Long passwords', 'Длинный пароль'),
  S('rescue-math', 'hashes', 'Hashes: a fingerprint for every file', 'Хеши: отпечаток для каждого файла'),
  S('crypto-zero', 'final-mission', 'A safe channel from four tools', 'Защищённый канал из четырёх инструментов'),
  S('quantum', 'qubits', 'Qubits: more than 0 and 1', 'Кубиты: больше, чем 0 и 1'),
  S('quantum', 'quantum-gates', 'Quantum gates', 'Квантовые вентили'),
  S('quantum', 'entanglement', 'Two qubits and entanglement', 'Два кубита и запутанность'),
  S('quantum', 'grover', 'Grover’s search', 'Поиск Гровера'),
  S('quantum', 'shor', 'Shor’s algorithm', 'Алгоритм Шора'),
  S('quantum', 'quantum-errors', 'Fragile qubits: error correction', 'Хрупкие кубиты: коррекция ошибок'),
  S('quantum', 'crypto-agility', 'Change the lock, keep the door', 'Сменить замок, не трогая дверь'),
  S('quantum', 'quantum-key', 'A key no one can copy', 'Ключ, который нельзя скопировать'),
  S('qc-lab', 'cooldown', 'Colder than space', 'Холоднее космоса'),
  S('qc-lab', 'logical-qubit', 'A logical qubit', 'Логический кубит', { extra: ['first-run', T('Switch the machine on', 'Включить машину')] }),
];
/** The parts of the path, one for every chapter of the game: first level, last level, what is learnt. */
export const PARTS = [
  { from: 1, to: 8, name: T('How a computer thinks', 'Как думает компьютер'), before: [['electricity-zero', T('Electricity from zero: what flows in the wires', 'Электричество с нуля: что бежит по проводам')]] },
  { from: 9, to: 12, name: T('First secrets', 'Первые секреты') },
  { from: 13, to: 16, name: T('A secret agreed in the open', 'Секрет, о котором договорились при всех') },
  { from: 17, to: 20, name: T('Fingerprints, seals, a safe channel', 'Отпечатки, печати, защищённый канал') },
  { from: 21, to: 24, name: T('Qubits', 'Кубиты'), before: [['net-zero', T('Networks and security from zero', 'Сети и безопасность с нуля')], ['quantum-zero', T('Quantum from zero: ten slow lessons', 'Кванты с нуля: десять неспешных уроков')]] },
  { from: 25, to: 28, name: T('What quantum does to locks', 'Что квант делает с замками') },
  { from: 29, to: 30, name: T('Inside the machine', 'Внутри машины') },
];
export const partOf = (level) => PARTS.findIndex((p) => level >= p.from && level <= p.to);
export const lessonHref = (s, lang, slug = s.slug) => `/academy/${lang === 'ru' ? 'ru/' : ''}${s.course}/${slug}/`;
export const levelHref = (level, lang) => `/play/neon-rift/${lang === 'ru' ? 'ru/' : ''}?level=${level}`;
export const pathHref = (lang) => `/academy/${lang === 'ru' ? 'ru/' : ''}path/`;
/** The level that belongs to a lesson: 1–30, or 0. */
export const levelOf = (course, slug) => PATH.findIndex((s) => s.course === course && s.slug === slug) + 1;

const read = (key) => { try { const v = JSON.parse(localStorage.getItem(key) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
export const LOCK_KEY = 'veraqis.neonrift.locks';
export function progress() {
  const lessons = read('veraqis.academy').lessons || {}, levels = (read('veraqis.play.v1')['neon-rift'] || {}).levels || {}, locks = read(LOCK_KEY);
  return PATH.map((s, i) => ({ lesson: !!lessons[`${s.course}/${s.slug}`], stars: Math.min(3, Number((levels[i + 1] || {}).stars) || 0), lock: [0, 1, 2].map((k) => (Array.isArray(locks[i + 1]) && locks[i + 1][k] ? 1 : 0)), open: i === 0 || Number((levels[i] || {}).stars) > 0 }));
}
export function saveLock(level, round) {
  const all = read(LOCK_KEY), a = [0, 1, 2].map((k) => (Array.isArray(all[level]) && all[level][k] ? 1 : 0)), fresh = !a[round]; a[round] = 1; all[level] = a;
  try { localStorage.setItem(LOCK_KEY, JSON.stringify(all)); } catch { /* storage blocked: it counts for this visit */ } return fresh;
}
