// VERAQIS Code — the page /academy/code/: the code box with an input field, files and the example library.
// Nothing runs by itself, and a program is never taken from the address of the page: only from the keyboard, a file the
// visitor opens, or the library.
import { createBench, h, store, FILE } from './bench.js';
import { examples } from './examples.js';
import { createBoard } from '../live/board.js';

const KEY = 'veraqis.code.play', STDIN = 'veraqis.code.play.stdin', MAX = 200_000;
const ui = document.documentElement.lang === 'ru' ? 'ru' : 'en', L = (en, ru) => (ui === 'ru' ? ru : en);
const root = document.getElementById('vc-play'), library = examples(ui), first = library[0];

const stdin = h('textarea', { id: 'vc-stdin', rows: '2', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', wrap: 'off', translate: 'no' });
stdin.value = store.get(STDIN) ?? '';
stdin.addEventListener('input', () => store.set(STDIN, stdin.value || null));
const below = h('div', { class: 'vc-input' }, h('label', { for: 'vc-stdin' }, L('Input ', 'Ввод '), h('span', {}, L('— one line for every input()', '\u00a0— по одной строке на каждый input()'))), stdin);

const picker = h('input', { type: 'file', accept: '.py,.js,.mjs,.txt,text/plain', hidden: true, 'aria-hidden': 'true', tabindex: '-1' });
const tool = (text, name, action) => h('button', { type: 'button', class: 'vc-btn', 'aria-label': name, title: name, onclick: action }, text);
const undo = tool(L('Bring back my code', 'Вернуть мой код'), L('Bring back my code', 'Вернуть мой код'), () => bringBack()); undo.hidden = true;
const tools = [undo, tool(L('Clear', 'Очистить'), L('Clear the output', 'Очистить вывод'), () => bench.clear()), tool(L('Open', 'Открыть'), L('Open a file', 'Открыть файл'), () => picker.click()), tool(L('Save', 'Сохранить'), L('Save as a file', 'Сохранить в файл'), () => saveFile()), picker];

const board = createBoard(L); let printed = '';
const bench = createBench({
  ui, langs: ['py', 'js'], starter: { py: first.py, js: first.js }, key: KEY, rows: 16, timeoutMs: 60_000, helpers: true, tools, below,
  input: () => { const l = stdin.value.replace(/\r\n?/g, '\n').split('\n'); if (l.at(-1) === '') l.pop(); return l; },
  onLang: () => { undo.hidden = true; paint(); ask(); board.idle(); }, begin: () => { printed = ''; }, onOutput: (parts) => { for (const p of parts) if (p[0] === 'out' && printed.length < 40_000) printed += p[1]; }, end: () => board.show(printed),
});

// The input field is there only for programs that read something.
const ask = () => { below.hidden = !/\binput\s*\(|\bstdin\b|\bopen\(\s*0\b/.test(bench.editor.value); };

// ---- code that was replaced can be brought back
let replaced = null;      // { lang, text }
const known = (text) => !text.trim() || library.some((x) => x.py === text || x.js === text);
function put(text) {
  const old = bench.editor.value; if (old === text) return;
  replaced = known(old) ? null : { lang: bench.lang, text: old }; undo.hidden = !replaced;
  bench.replace(text); ask();
}
function bringBack() { if (!replaced || replaced.lang !== bench.lang) return; const { text } = replaced; replaced = null; undo.hidden = true; bench.replace(text); paint(); ask(); }

// ---- the library: the buttons are part of the page, this only makes them work
const buttons = [...document.querySelectorAll('[data-ex]')];
function paint() { const now = library.find((x) => x[bench.lang] === bench.editor.value); for (const b of buttons) b.setAttribute('aria-current', String(b.dataset.ex === now?.id)); }
for (const b of buttons) {
  b.disabled = false;
  b.addEventListener('click', () => {
    const x = library.find((e) => e.id === b.dataset.ex); bench.stop(); put(x[bench.lang]);
    if (x.stdin && !stdin.value.trim()) { stdin.value = x.stdin.join('\n'); store.set(STDIN, stdin.value); }
    paint(); const run = bench.el.querySelector('.vc-run'); run.focus({ preventScroll: true });
    bench.el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
}
bench.editor.area.addEventListener('input', () => { paint(); ask(); });

// ---- files
picker.addEventListener('change', async () => {
  const f = picker.files[0]; picker.value = ''; if (!f) return;
  if (f.size > MAX) { bench.say(L('This file is too large: a program is at most 200 KB here.', 'Файл слишком большой: здесь программа может занимать до 200\u00a0КБ.'), 'no'); return; }
  const text = (await f.text()).replace(/\r\n?/g, '\n').replace(/^\ufeff/, '');
  if (text.includes('\0')) { bench.say(L('This is not a text file.', 'Это не текстовый файл.'), 'no'); return; }
  const lang = /\.m?js$/i.test(f.name) ? 'js' : /\.py$/i.test(f.name) ? 'py' : bench.lang;
  bench.setLang(lang); put(text); paint(); bench.say(L(`${f.name} is open. Look through a program from someone else before you run it.`, `Файл ${f.name} открыт. Чужую программу сначала прочитай, потом запускай.`)); bench.editor.focus();
});
function saveFile() {
  const url = URL.createObjectURL(new Blob([bench.editor.value], { type: 'text/plain' })), a = h('a', { href: url, download: FILE[bench.lang] });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

bench.act.after(board.el); root.replaceChildren(bench.el); paint(); ask();
