// The path page: shows what is done (this browser's progress), marks where to go on and opens that part.
import { PATH, PARTS, partOf, progress, lessonHref, levelHref } from '/assets/academy/path.js';
const RU = document.documentElement.lang === 'ru', L = (en, ru) => (RU ? ru : en), lang = RU ? 'ru' : 'en', P = progress();
let next = 0;                                                // the first pair that is not finished
for (let i = 0; i < PATH.length; i++) if (!P[i].lesson || !P[i].stars) { next = i + 1; break; }
for (const li of document.querySelectorAll('.pt li[data-n]')) {
  const n = Number(li.dataset.n), p = P[n - 1], [a, b] = li.querySelectorAll('.pt-m'), lock = p.lock.filter(Boolean).length;
  a.textContent = p.lesson ? L('done ✓', 'пройден ✓') : '';
  b.textContent = p.stars ? `${'★'.repeat(p.stars)}${'☆'.repeat(3 - p.stars)} · ${L(`lock ${lock} of 3`, `замок ${lock} из 3`)}` : p.open ? '' : L(`opens after level ${n - 1}`, `откроется после уровня ${n - 1}`);
  li.querySelector('.pt-g').classList.toggle('shut', !p.open && !p.stars); li.classList.toggle('now', n === next && P.some((x) => x.lesson || x.stars));
}
const begun = P.some((x) => x.lesson || x.stars), go = document.getElementById('pt-go');
if (go && begun && next) { const s = PATH[next - 1], toLesson = !P[next - 1].lesson; go.href = toLesson ? lessonHref(s, lang) : levelHref(next, lang); go.textContent = toLesson ? L(`Go on: lesson ${next}`, `Дальше: урок ${next}`) : L(`Go on: level ${next}`, `Дальше: уровень ${next}`); }
if (go && !next) { go.href = lessonHref({ course: 'qc-lab' }, lang, 'first-run'); go.textContent = L('Everything is done. Switch the machine on', 'Всё пройдено. Включить машину'); }
if (begun && next && !location.hash) history.replaceState(null, '', `#part${partOf(next) + 1}`);
document.documentElement.dataset.parts = PARTS.length;
