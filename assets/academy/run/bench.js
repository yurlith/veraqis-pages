// VERAQIS Code — the code box: language switch, editor, Run/Stop, download progress, output and errors.
// Lesson tasks (task.js) and the playground (play.js) are built on it. Whatever a program prints is shown as text only.
import { createRunner } from './runner.js';
import { createEditor } from './editor.js';
import { explain } from './explain.js';
import { PYTHON, megabytes } from './python.js';

export const NAME = { py: 'Python', js: 'JavaScript' }, FILE = { py: 'main.py', js: 'main.js' };
const LOADED = 'veraqis.code.python', CHOICE = 'veraqis.code.lang', VERSION = `${PYTHON.pyodide}-${PYTHON.stdlib}`;

export function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) e.append(k);
  return e;
}
/** localStorage that never throws: private windows and full disks only cost the draft. */
export const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* not kept */ } },
};

let sheet = null;
/** The module brings its own stylesheet, so lesson pages need no change. */
export function styles() {
  return (sheet ??= new Promise((done) => {
    if (document.querySelector('link[data-vc]')) { done(); return; }
    const link = h('link', { rel: 'stylesheet', href: new URL('./run.css', import.meta.url).href, 'data-vc': true });
    link.onload = link.onerror = () => done(); setTimeout(done, 4000); document.head.append(link);
  }));
}

const runners = {};      // one per language for the whole page: Python is large
let boxes = 0;           // the keyboard hint is shown under the first box only
const runner = (lang) => (runners[lang] ??= createRunner({ lang }));

export const sentence = (parts) => parts.map(([t, code]) => (code ? h('code', { translate: 'no' }, t) : t));

/** What a program prints. Each batch becomes one block, so even very long output stays cheap to lay out. */
function createOutput(label) {
  const el = h('pre', { class: 'vc-out', tabindex: '0', role: 'log', 'aria-live': 'polite', 'aria-label': label, translate: 'no', dir: 'ltr' });
  let line = null, size = 0;
  const piece = (stream, text) => (stream === 'out' ? document.createTextNode(text) : h('span', { class: stream }, text));
  const row = (stream, text) => { const r = h('div', { class: 'vc-row' }, piece(stream, text)); if (text.endsWith('\n')) r.append(h('br')); el.append(r); return r; };
  return {
    el,
    clear() { el.replaceChildren(); line = null; size = 0; el.setAttribute('aria-live', 'polite'); },
    get empty() { return size === 0; },
    note(text) { el.append(h('div', { class: 'vc-row none' }, text)); },
    write(parts) {
      const follow = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
      for (let [stream, text] of parts) {
        size += text.length;
        if (line) { const i = text.indexOf('\n'); line.append(piece(stream, i < 0 ? text : text.slice(0, i))); if (i < 0) continue; line = null; text = text.slice(i + 1); }
        const end = text.lastIndexOf('\n'); if (end >= 0) row(stream, text.slice(0, end));
        if (end < text.length - 1) line = row(stream, text.slice(end + 1));
      }
      if (size > 3000) el.setAttribute('aria-live', 'off');      // a screen reader should not read out a flood
      if (follow) el.scrollTop = el.scrollHeight;
    },
  };
}

/**
 * options
 *   ui 'en' | 'ru', langs ['py', 'js'], lang (first choice), starter { py, js }, key (drafts are kept under key.py and key.js), rows
 *   timeoutMs, helpers (print and input in JavaScript), input() → lines for input(), check(lang) → JSON text of a task's check
 *   tools (extra buttons for the upper bar), task (true in lessons), onLang(lang), begin(), end(result, lang)
 */
export function createBench(options) {
  const { ui = 'en', langs = ['py', 'js'], starter = {}, key, rows = 8, timeoutMs = 10_000, helpers = false, task = false } = options;
  const L = (en, ru) => (ui === 'ru' ? ru : en), nb = '\u00a0';
  const mb = (n) => megabytes(n, ui), seconds = (ms) => (ms < 1000 ? `${Math.max(1, Math.round(ms))}${nb}${L('ms', 'мс')}` : `${(ms / 1000).toFixed(1).replace('.', L('.', ','))}${nb}${L('s', 'с')}`);
  const saved = store.get(CHOICE); let lang = langs.includes(options.lang) ? options.lang : langs.includes(saved) ? saved : langs[0];
  const draftKey = (l) => `${key}.${l}`, first = (l) => store.get(draftKey(l)) ?? starter[l] ?? '';
  const id = `vc-${Math.random().toString(36).slice(2, 8)}`;

  // ---- drafts
  let unsaved = 0, busy = false, show = null;
  const save = () => { clearTimeout(unsaved); unsaved = 0; store.set(draftKey(lang), editor.value === (starter[lang] ?? '') ? null : editor.value); };
  const later = () => { clearTimeout(unsaved); unsaved = setTimeout(save, 250); };
  addEventListener('pagehide', () => { if (unsaved) save(); });
  document.addEventListener('visibilitychange', () => { if (unsaved && document.visibilityState === 'hidden') save(); });

  // ---- parts
  const status = h('p', { class: 'vc-status', role: 'status' });
  const say = (text, kind = '') => { status.className = `vc-status ${kind}`; status.replaceChildren(...[text].flat()); };
  const editor = createEditor({ lang, value: first(lang), label: L(`Code, ${NAME[lang]}`, `Код, ${NAME[lang]}`), describedBy: `${id}-hint`, keysLabel: L('Keys', 'Клавиши'), onInput: () => { later(); options.onInput?.(); }, onRun: () => run() });
  const file = h('span', { class: 'vc-file' }, FILE[lang]);
  const switches = langs.length > 1 ? h('div', { class: 'vc-langs', role: 'group', 'aria-label': L('Language of the program', 'Язык программы') }, langs.map((l) => h('button', { type: 'button', 'data-lang': l, onclick: () => setLang(l) }, NAME[l]))) : null;
  const go = h('button', { type: 'button', class: 'vc-btn main vc-run', onclick: () => press() });
  const label = (running) => { go.classList.toggle('main', !running); go.classList.toggle('stop', running); go.replaceChildren(h('span', { 'aria-hidden': 'true' }, running ? '■' : '▶'), running ? L('Stop', 'Стоп') : L('Run', 'Запустить')); };
  const walk = h('button', { type: 'button', class: 'vc-btn vc-walk', onclick: () => { if (!busy) run(true); } }, L('Line by line', 'По строчкам'));
  const loadText = h('p'), loadBar = h('span'), track = h('div', { class: 'vc-track', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': L('Python download', 'Загрузка Python') }, loadBar), load = h('div', { class: 'vc-load', hidden: true }, loadText, track);
  const output = createOutput(L('What the program printed', 'Что напечатала программа')), notes = h('div', { class: 'vc-notes', 'aria-live': 'polite' });
  const title = h('p', { class: 'vc-title' }, L('Output', 'Вывод')), panel = h('div', { class: 'vc-panel', hidden: task }, title, output.el, notes);
  const hint = h('p', { class: boxes++ ? 'vc-hide' : 'vc-hint', id: `${id}-hint` }, h('kbd', {}, 'Ctrl'), '+', h('kbd', {}, 'Enter'), L(' runs the program. ', ' запускает программу. '), h('kbd', {}, 'Tab'), L(' indents; to leave the editor, press ', ' делает отступ; чтобы выйти из редактора, нажми '), h('kbd', {}, 'Esc'), L(', then ', ', затем '), h('kbd', {}, 'Tab'), '.');
  const gap = h('span', { class: 'vc-gap' }), tools = options.tools || null;
  const el = h('div', { class: `vc ${task ? 'vc-task' : 'vc-play'}` }, task
    ? [h('div', { class: 'vc-bar' }, switches, file, gap, tools), editor.el, h('div', { class: 'vc-bar vc-act' }, go, walk, status), load, hint, panel]
    : [h('div', { class: 'vc-bar' }, switches, file, gap, tools), h('div', { class: 'vc-bar vc-act' }, go, walk, status), load, editor.el, panel, options.below || null, hint]);
  el.style.setProperty('--vc-rows', String(rows));

  const idle = () => {      // before anything ran: what the first run is going to cost
    if (lang === 'py' && !runner('py').warm && store.get(LOADED) !== VERSION) say(L(`The first run downloads Python: up to ${mb(PYTHON.total)}${nb}MB, once.`, `Первый запуск загрузит Python: до ${mb(PYTHON.total)}${nb}МБ, один раз.`)); else say('');
  };
  function paint() {
    switches?.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
    walk.hidden = lang !== 'py'; file.textContent = FILE[lang]; editor.setLabel(L(`Code, ${NAME[lang]}`, `Код, ${NAME[lang]}`));
  }
  function clear() {
    show?.stop(); show?.el.remove(); show = null; output.clear(); notes.replaceChildren(); editor.mark(0); title.hidden = output.el.hidden = false; if (task) panel.hidden = true;
  }
  const empty = () => { if (!task) output.note(L('What the program prints appears here.', 'Здесь появится то, что напечатает программа.')); };
  const reveal = () => { if (!panel.hidden && panel.getBoundingClientRect().top > innerHeight - 110) panel.scrollIntoView({ block: 'nearest' }); };      // on a phone the output is below the fold
  function setLang(l, { quiet = false } = {}) {
    if (l === lang || !langs.includes(l)) return;
    if (busy) runner(lang).stop();
    save(); lang = l; editor.setLang(l, first(l)); if (!quiet) store.set(CHOICE, l); paint(); clear(); empty(); idle(); options.onLang?.(l);
  }

  /** The error in words, then the engine's own report. */
  function errorBox(error, l) {
    const words = explain(error, l, ui, { task }), line = error.line;
    const place = line ? h('button', { type: 'button', onclick: () => editor.goto(line) }, L(`line ${line}`, `строка ${line}`)) : null;
    return h('div', { class: 'vc-error' }, h('p', {}, h('strong', {}, error.name || L('Error', 'Ошибка')), place && ' · ', place), words.length ? h('p', { class: 'vc-say' }, sentence(words)) : null, h('pre', { class: 'vc-trace', translate: 'no', dir: 'ltr', tabindex: '0' }, error.trace || error.message));
  }
  const FAILED = {
    network: L('Python could not be downloaded. Check the connection and press Run again.', 'Python не загрузился. Проверь связь и нажми «Запустить» ещё раз.'),
    script: L('The code runner could not be loaded. Reload the page; if that does not help, try a newer browser.', 'Не удалось загрузить среду запуска. Обнови страницу. Если не поможет, попробуй более новый браузер.'),
    wasm: L('This browser does not let WebAssembly run here, so Python cannot start. JavaScript programs still work.', 'Этот браузер не разрешает здесь WebAssembly, поэтому Python не запустится. Программы на JavaScript работают.'),
    sandbox: L('This browser did not let the sandbox be closed, so programs are not run in it.', 'В этом браузере не удалось надёжно изолировать песочницу, поэтому программы в нём не запускаются.'),
    crash: L('Python stopped unexpectedly and is starting again. Press Run once more.', 'Python неожиданно остановился и запускается заново. Нажми «Запустить» ещё раз.'),
    start: L('Python could not start in this browser. A newer browser version usually helps.', 'Python не запустился в этом браузере. Обычно помогает более новая версия браузера.'),
  };

  let since = 0, quiet = null;
  /** Runs the program without a word, only if that costs nothing: for the scene that follows the typing. Null if it was not run. */
  async function peek(limit = 1500) {
    const l = lang, r = runner(l); if (busy || quiet || r.busy || (l === 'py' && !r.warm)) return null;
    quiet = r.run(editor.value, { check: options.check?.(l) ?? null, timeoutMs: limit, onStatus: () => {}, onOutput: () => {} }); const result = await quiet.catch(() => null); quiet = null; return lang === l && !busy ? result : null;
  }
  function press() { if (!busy) run(); else if (performance.now() - since > 350) runner(lang).stop(); }      // the second half of a double click must not stop what the first half started
  /** slow: do not only run the program but show it one line at a time (steps.js). */
  async function run(slow = false) {
    if (busy) return; slow = slow === true;
    const l = lang, r = runner(l); busy = true; if (quiet) await quiet; since = performance.now(); if (r.busy) r.stop();
    save(); clear(); label(true); el.classList.add('vc-busy'); if (!slow) options.begin?.(l);
    let started = 0, clock = 0; const cold = l === 'py' && !r.warm;
    say(cold ? L('Starting Python…', 'Запускаю Python…') : L('Running…', 'Выполняется…'));
    const onStatus = (state, info) => {
      if (state === 'loading' && performance.now() - since > 250) {
        const p = Math.round((100 * info.done) / info.total); load.hidden = false; loadBar.style.setProperty('--p', `${p}%`); track.setAttribute('aria-valuenow', String(p));
        loadText.textContent = L(`Downloading Python: ${mb(info.done)} of ${mb(info.total)}${nb}MB`, `Загружаю Python: ${mb(info.done)} из ${mb(info.total)}${nb}МБ`); say(L('Downloading Python…', 'Загружаю Python…'));
      } else if (state === 'starting') { load.hidden = true; if (cold) say(L('Starting Python…', 'Запускаю Python…')); }
      else if (state === 'running') {
        load.hidden = true; started = performance.now(); if (l === 'py') store.set(LOADED, VERSION); say(L('Running…', 'Выполняется…'));
        clock = setInterval(() => say(L(`Running… ${Math.round((performance.now() - started) / 1000)}${nb}s`, `Выполняется… ${Math.round((performance.now() - started) / 1000)}${nb}с`)), 1000);
      }
    };
    const result = await r.run(editor.value, { stdin: options.input?.() ?? [], check: options.check?.(l) ?? null, timeoutMs, helpers: helpers && l === 'js', steps: slow ? { at: options.failed?.() ?? 0 } : null, onStatus, onOutput: (parts) => { if (slow) return; options.onOutput?.(parts); if (lang === l) { panel.hidden = false; output.write(parts); } } });
    clearInterval(clock); busy = false; load.hidden = true; label(false); el.classList.remove('vc-busy');
    if (lang !== l) return;      // switched to the other language meanwhile
    if (slow && (result.status === 'ok' || result.status === 'error') && (result.steps?.length || !result.error)) {
      if (result.missing) { say(L('The function from the task was not found.', 'Функция из задания не найдена.'), 'no'); return; }
      const m = await import('./steps.js'); show = m.player({ code: editor.value, result, L, onClose: () => { show = null; say(''); } }); act.after(show.el); say(''); show.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return;
    }
    if (task && output.empty) title.hidden = output.el.hidden = true;

    const { status: s, error } = result, loop = L('Is there a loop that never ends?', 'Нет ли в ней бесконечного цикла?');
    if (s === 'ok') {
      say(L(`Finished in ${seconds(result.ms)}.`, `Готово за ${seconds(result.ms)}.`), 'ok');
      if (output.empty && !task) output.note(l === 'py' ? L('The program printed nothing. print(…) shows a value.', 'Программа ничего не напечатала. Показать значение можно через print(…).') : L('The program printed nothing. console.log(…) shows a value.', 'Программа ничего не напечатала. Показать значение можно через console.log(…).'));
    } else if (s === 'error' && error) {
      panel.hidden = false; editor.mark(error.line); notes.append(errorBox(error, l));
      say(error.line ? L(`Stopped by an error on line ${error.line}.`, `Остановлено из-за ошибки в строке ${error.line}.`) : L('Stopped by an error.', 'Остановлено из-за ошибки.'), 'no');
    } else if (s === 'error') say(L(`The program ended itself with the code ${/^-?\d+$/.test(result.exit) ? result.exit : 1}.`, `Программа сама завершилась с кодом ${/^-?\d+$/.test(result.exit) ? result.exit : 1}.`), 'no');
    else if (s === 'timeout') say(L(`Stopped after ${timeoutMs / 1000}${nb}seconds. ${loop}`, `Остановлено через ${timeoutMs / 1000}${nb}секунд. ${loop}`), 'no');
    else if (s === 'limit') say(L(`Stopped: the program printed more than 200,000 characters. ${loop}`, `Остановлено: программа напечатала больше 200${nb}000 символов. ${loop}`), 'no');
    else if (s === 'stopped') say(L('Stopped.', 'Остановлено.'));
    else say(FAILED[result.why] || FAILED.start, 'no');
    options.end?.(result, l); reveal();
  }

  const act = go.parentElement; label(false); paint(); empty(); idle();
  return {
    el, act, editor, notes, panel, output, say, run, peek, setLang, save, errorBox,
    get lang() { return lang; }, get busy() { return busy; },
    stop() { if (busy) runner(lang).stop(); },
    clear() { clear(); empty(); },
    /** Puts new text into the editor; Ctrl+Z brings the old one back. */
    replace(text) { editor.set(text, { undoable: true }); save(); clear(); empty(); if (!busy) idle(); },
  };
}
