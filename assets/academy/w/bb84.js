// The final mission: BB84 over the station's quantum link. Mira sends 16 photons in random bases; you pick bases,
// measure, compare bases in public, check a sample and decide: keep the key or throw it away (someone listened).
import { rng } from './qsim.js';

export function mount(el, o, api) {
  const { h, L } = o;
  const rnd = rng();
  const N = 16, B = ['+', '×'];
  let r = null, round = 0, okKeep = false, okCatch = false;
  const table = h('table', { class: 'w-bb' });
  const wrap = h('div', { class: 'w-scroll' }, table);
  const line = h('div', { class: 'w-bb-line', 'aria-hidden': 'true' });
  const bRand = h('button', { type: 'button', class: 'btn ghost', onclick: randomBases }, L('Random bases', 'Случайные базисы'));
  const bMeas = h('button', { type: 'button', class: 'btn', onclick: measure }, L('1 · Measure the photons', '1 · Измерить фотоны'));
  const bCmp = h('button', { type: 'button', class: 'btn', onclick: compare }, L('2 · Compare bases in public', '2 · Сравнить базисы открыто'));
  const bSamp = h('button', { type: 'button', class: 'btn', onclick: sample }, L('3 · Check a sample of bits', '3 · Проверить часть битов'));
  const bKeep = h('button', { type: 'button', class: 'btn primary', onclick: () => decide(true) }, L('Keep the key', 'Оставить ключ'));
  const bDrop = h('button', { type: 'button', class: 'btn ghost', onclick: () => decide(false) }, L('Throw it away — someone listened', 'Выбросить — кто-то подслушивал'));
  const stat = h('p', { class: 'w-mono' });
  const say = h('p', { class: 'w-small', role: 'status' });
  const score = h('p', { class: 'w-mono w-small' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: get one clean key through, and catch a listener once. Pick a basis for every photon (tap + / ×), measure, compare bases, check a sample — then decide.', 'Цель: получить один чистый ключ и один раз поймать подслушивающего. Выбери базис для каждого фотона (нажимай + / ×), измерь, сравни базисы, проверь часть битов — и реши.'));
  el.append(h('p', { class: 'w-title' }, L('Quantum link — station → lab', 'Квантовая линия — станция → лаборатория')), line, wrap,
    h('div', { class: 'w-row' }, bRand, bMeas, bCmp, bSamp), stat, h('div', { class: 'w-row' }, bKeep, bDrop), say, score, goal);
  newRound();

  function newRound() {
    round++;
    // a listener appears on alternate rounds until each case has been met once, then at random
    const eve = okKeep && okCatch ? rnd() < 0.5 : okKeep ? true : okCatch ? false : round % 2 === 0;
    r = { eve, step: 'pick', a: [], ab: [], tb: Array(N).fill(null), res: [], keep: [], samp: [], errs: 0 };
    for (let i = 0; i < N; i++) { r.a.push(rnd() < 0.5 ? 1 : 0); r.ab.push(rnd() < 0.5 ? 1 : 0); }
    line.classList.remove('go'); void line.offsetWidth; line.classList.add('go');
    say.textContent = L(`Round ${round}: Mira has sent 16 photons. Choose how to measure each one.`, `Раунд ${round}: Мира отправила 16 фотонов. Выбери, как измерить каждый.`);
    draw();
  }
  function randomBases() { if (r.step !== 'pick') return; for (let i = 0; i < N; i++) r.tb[i] = rnd() < 0.5 ? 1 : 0; draw(); }
  function toggle(i) { if (r.step !== 'pick') return; r.tb[i] = r.tb[i] == null ? 0 : 1 - r.tb[i]; draw(); }
  function measure() {
    if (r.step !== 'pick') return;
    if (r.tb.some((x) => x == null)) { say.textContent = L('Pick a basis for every photon first (or press Random bases).', 'Сначала выбери базис для каждого фотона (или нажми «Случайные базисы»).'); return; }
    for (let i = 0; i < N; i++) {
      let basis = r.ab[i], bit = r.a[i];
      if (r.eve) { const eb = rnd() < 0.5 ? 1 : 0; const ebit = eb === basis ? bit : (rnd() < 0.5 ? 1 : 0); basis = eb; bit = ebit; }   // intercept and resend
      r.res.push(r.tb[i] === basis ? bit : (rnd() < 0.5 ? 1 : 0));
    }
    r.step = 'measured';
    say.textContent = L('Measured. Some results are Mira’s bits, some are coin tosses — you cannot tell which yet.', 'Измерено. Часть результатов — биты Миры, часть случайна, как подброшенная монета. Какие именно, пока не понять.');
    draw();
  }
  function compare() {
    if (r.step !== 'measured') { say.textContent = r.step === 'pick' ? L('Measure first.', 'Сначала измерь.') : ''; return; }
    for (let i = 0; i < N; i++) if (r.tb[i] === r.ab[i]) r.keep.push(i);
    r.step = 'sifted';
    say.textContent = L(`Bases announced (bits stay secret). They matched in ${r.keep.length} of 16 positions — that is the sifted key.`, `Базисы объявлены (биты остаются в секрете). Они совпали в ${r.keep.length} позициях из 16 — это просеянный ключ.`);
    draw();
  }
  function sample() {
    if (r.step !== 'sifted') { say.textContent = r.step === 'pick' || r.step === 'measured' ? L('Compare the bases first.', 'Сначала сравни базисы.') : ''; return; }
    r.samp = r.keep.filter((_, k) => k % 2 === 0);
    r.errs = r.samp.filter((i) => r.res[i] !== r.a[i]).length;
    r.step = 'checked';
    const rate = r.samp.length ? Math.round((100 * r.errs) / r.samp.length) : 0;
    say.textContent = L(`Sample of ${r.samp.length} bits compared in the open: ${r.errs} disagree (${rate}%). Those bits are burnt now; the other ${r.keep.length - r.samp.length} would be the key.`, `Открыто сравнили ${r.samp.length} битов: не совпали ${r.errs} (${rate}%). Эти биты в ключ больше не годятся; остальные ${r.keep.length - r.samp.length} стали бы ключом.`);
    draw();
  }
  function decide(keep) {
    if (r.step !== 'checked') { say.textContent = L('Check a sample before you decide.', 'Прежде чем решать, проверь часть битов.'); return; }
    let msg;
    if (keep && r.errs === 0 && !r.eve) { okKeep = true; msg = L('Clean key kept: the line was quiet, and Mira and you now share bits nobody else has.', 'Чистый ключ сохранён: линию никто не подслушивал, и теперь у вас с Мирой есть биты, которых больше ни у кого нет.'); }
    else if (!keep && r.errs > 0) { okCatch = true; msg = L('Right call: errors in the sample mean someone measured the photons on the way. Key thrown away — the listener got nothing usable.', 'Верное решение: ошибки в выборке значат, что кто-то измерял фотоны по дороге. Ключ выброшен — подслушивающему ничего не досталось.'); }
    else if (keep && r.errs > 0) msg = L('Unsafe: the sample had errors, so someone was listening. Never keep a key with errors.', 'Опасно: в выборке были ошибки, значит, кто-то подслушивал. Ключ с ошибками оставлять нельзя.');
    else if (keep && r.eve) msg = L('A listener was on the line but slipped through this short check by luck. Real systems compare hundreds of bits, so that never happens in practice.', 'На линии был подслушивающий, но такая короткая проверка его не заметила. Настоящие системы сравнивают сотни битов, так что на практике такого не бывает.');
    else if (r.eve) msg = L('No errors showed up in this short sample, so there was no evidence — the listener got lucky this time. Throwing the key away was still safe.', 'В этой короткой выборке ошибок не нашлось, так что улик не было — подслушивающему в этот раз повезло. Выбросить ключ всё равно было безопасно.');
    else msg = L('No errors at all — you threw away a good key. Nothing bad happened, but the line was clean.', 'Ошибок не было вовсе — ты выбросил хороший ключ. Ничего страшного, но линия была чистой.');
    say.textContent = msg + L(r.eve ? ' (This round, someone really was listening.)' : ' (This round, nobody was listening.)', r.eve ? ' (В этом раунде кто-то действительно подслушивал.)' : ' (В этом раунде никто не подслушивал.)');
    r.step = 'done';
    if (okKeep && okCatch) { goal.classList.add('ok'); goal.textContent = L('Mission complete: one key delivered clean, one listener caught. That is quantum key distribution.', 'Миссия выполнена: один чистый ключ доставлен, один подслушивающий пойман. Это и есть квантовое распределение ключа.'); if (!api.isSolved()) api.solved(); }
    draw();
    setTimeout(() => { if (r.step === 'done') newRound(); }, 3200);
  }
  function draw() {
    table.textContent = '';
    const row = (label, cells, cls = '') => table.append(h('tr', { class: cls }, h('th', {}, label), ...cells));
    const idx = [...Array(N).keys()];
    row('#', idx.map((i) => h('td', { class: 'w-mono w-small' }, String(i + 1))));
    row(L('Mira’s basis', 'Базис Миры'), idx.map((i) => h('td', { class: 'w-mono' }, r.step === 'sifted' || r.step === 'checked' || r.step === 'done' ? B[r.ab[i]] : '?')));
    row(L('Your basis', 'Твой базис'), idx.map((i) => h('td', {}, h('button', { type: 'button', class: 'w-bbb' + (r.tb[i] == null ? ' unset' : ''), disabled: r.step !== 'pick', onclick: () => toggle(i), 'aria-label': `${i + 1}` }, r.tb[i] == null ? '·' : B[r.tb[i]]))));
    row(L('Your result', 'Твой результат'), idx.map((i) => h('td', { class: 'w-mono' + (r.keep.length && !r.keep.includes(i) ? ' drop' : '') }, r.res.length ? String(r.res[i]) : '')));
    row(L('Sample check', 'Проверка'), idx.map((i) => { const inS = r.samp.includes(i); return h('td', { class: 'w-mono ' + (inS ? (r.res[i] === r.a[i] ? 'okc' : 'bad') : (r.keep.includes(i) && r.step !== 'sifted' && r.samp.length ? 'key' : '')) }, inS ? (r.res[i] === r.a[i] ? '✓' : '✗') : (r.keep.includes(i) && r.samp.length ? '🔑' : '')); }));
    stat.textContent = r.keep.length ? L(`Sifted: ${r.keep.length} bits${r.samp.length ? ` · sample ${r.samp.length}, errors ${r.errs} · key ${r.keep.length - r.samp.length} bits` : ''}`, `Просеяно: ${r.keep.length} бит${r.samp.length ? ` · выборка ${r.samp.length}, ошибок ${r.errs} · ключ ${r.keep.length - r.samp.length} бит` : ''}`) : '';
    bRand.disabled = r.step !== 'pick'; bMeas.disabled = r.step !== 'pick'; bCmp.disabled = r.step !== 'measured'; bSamp.disabled = r.step !== 'sifted';
    bKeep.disabled = bDrop.disabled = r.step !== 'checked';
    score.textContent = `${okKeep ? '✓' : '○'} ${L('clean key delivered', 'чистый ключ доставлен')}   ${okCatch ? '✓' : '○'} ${L('listener caught', 'подслушивающий пойман')}`;
  }
}
