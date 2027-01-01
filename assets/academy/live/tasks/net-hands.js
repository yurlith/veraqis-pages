// Scenes under the Run button of the course "The internet, hands on". The questions show real screens (live/screen.js), the other tasks are done at the table.
import { h, digits, bulb } from '../kit.js';
import { css as base } from '../tools-chain.js';
import { css as own } from '../tools-qnet.js';
base(); own();
export const tasks = {}, code = {};
const list = (v) => h('span', { class: 'd0-vals' }, [v].flat().map((x) => h('code', {}, Array.isArray(x) ? x.join(' · ') : String(x)))), C = (s, t, f) => { code[`${s}/${t}`] = f; };
/** What goes in stands on the left, line by line; on the right a lamp, digits, or the lines the program gave back. */
const io = (rows, kind = 'text') => (L) => { const left = h('span', { class: 'b0-in d0-in' }), d = kind === 'num' ? digits() : null, b = kind === 'lamp' ? bulb() : null, t = h('span', { class: 'd0-vals' }); return { in: left, out: d ? d.el : b ? b.el : t, before(a) { left.replaceChildren(...rows(a, L).map(([k, v]) => h('p', {}, h('small', {}, k), list(v)))); if (d) return d.set(null); if (b) b.set(false); t.replaceChildren(); }, after(got) { if (d) return d.set(got, { count: true }); if (b) { b.set(got === true); return; } const all = Array.isArray(got) ? got : [got === '' || got == null ? L('(nothing)', '(пусто)') : got]; t.replaceChildren(...(all.length ? all : [L('(nothing)', '(пусто)')]).map((x) => h('code', { class: 'on' }, Array.isArray(x) ? x.join(', ') : typeof x === 'object' && x ? JSON.stringify(x) : String(x)))); } }; };
C('files', 't4', io(([w, a], L) => [[L('word', 'слово'), w], [L('lines', 'строки'), a]]));
C('card', 't3', io(([m], L) => [[L('MAC address', 'MAC-адрес'), m]], 'lamp'));
C('address', 't5', io(([a, b, p], L) => [[L('first', 'первый'), `${a}/${p}`], [L('second', 'второй'), `${b}/${p}`]], 'lamp'));
C('switch', 't3', io(([f, n], L) => [[L('sockets', 'разъёмов'), n], [L('from → to, socket', 'от → кому, разъём'), f.map(([a, b, p]) => `${a} → ${b}, ${p}`)]]));
C('trunk', 't3', io(([t], L) => [[L('label', 'ярлык'), `0x${t.toString(16).toUpperCase().padStart(4, '0')}`]], 'num'));
const ip = (n) => [24, 16, 8, 0].map((k) => (n >>> k) & 255).join('.');
C('paths', 't3', io(([a, s], L) => [[L('packet for', 'пакет для'), ip(a)], [L('signposts', 'указатели'), s.map(([n, b, w]) => `${ip(n)}/${b} → ${w}`)]]));
C('nat', 't2', io(([c, p], L) => [[L('calls from', 'звонят'), c], [L('answers come to port', 'ответы на порты'), p]]));
