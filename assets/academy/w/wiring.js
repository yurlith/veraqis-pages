// Stage 3: wiring the fridge. Attenuators on five plates cool the thermal noise coming down a drive line and heat
// the plates with the drive power they swallow. Model after Krinner et al., EPJ Quantum Technol. 6, 2 (2019):
// plate temperatures and cooling powers of a Bluefors XLD400, 100 lines, −78 dBm average power at each qubit.
// Thermal photons: n_out = A·n_in + (1 − A)·n_BE(T_plate), A = 10^(−dB/10), f = 6 GHz.
export function mount(el, o, api) {
  const { h, L } = o;
  const loc = o.lang === 'ru' ? 'ru-RU' : 'en-US';
  const F = 6, HK = 0.04799243, LINES = 100, PQ = 1e-3 * 10 ** (-78 / 10);
  const nbe = (T) => 1 / Math.expm1((HK * F) / T);
  const PLATES = [
    { n: L('50 K plate', 'Плита 50 K'), T: 35, cool: 30 },
    { n: L('4 K plate', 'Плита 4 K'), T: 2.85, cool: 1.5 },
    { n: L('Still', 'Испаритель'), T: 0.882, cool: 0.04 },
    { n: L('Cold plate', 'Холодная плита'), T: 0.082, cool: 200e-6 },
    { n: L('Mixing chamber', 'Камера смешения'), T: 0.010, cool: 19e-6, mxc: true },
  ];
  const STEPS = [0, 10, 20, 30];
  const att = api.isSolved() ? [0, 20, 0, 20, 20] : [0, 0, 0, 0, 0];
  const num = (x, d) => x.toLocaleString(loc, { maximumFractionDigits: d, minimumFractionDigits: d });
  const fmtW = (w) => (w >= 1 ? `${num(w, 1)} ${L('W', 'Вт')}` : w >= 1e-3 ? `${num(w * 1e3, 0)} ${L('mW', 'мВт')}` : `${num(w * 1e6, 0)} ${L('µW', 'мкВт')}`);
  const sup = (e) => [...String(Math.abs(e))].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]).join('');
  const sci = (x) => { if (x >= 0.01) return num(x, x >= 10 ? 0 : 3); const e = Math.floor(Math.log10(x)), m = x / 10 ** e; return `${num(m, 1)}·10⁻${sup(e)}`; };

  const src = h('div', { class: 'w-plate top' });
  const rows = PLATES.map((p, i) => {
    const btns = STEPS.map((db) => {
      const b = h('button', { type: 'button', class: 'btn', 'aria-pressed': 'false', 'aria-label': `${p.n}: ${db} ${L('dB', 'дБ')}` }, `${db}`);
      b.addEventListener('click', () => { att[i] = db; draw(); });
      return b;
    });
    const nOut = h('span', { class: 'w-mono' }), load = h('span', { class: 'w-meter' }, h('span')), pct = h('span', { class: 'w-mono' });
    const row = h('div', { class: 'w-plate' + (p.mxc ? ' mxc' : '') },
      h('span', { class: 'w-wr-name' }, h('b', {}, p.n), h('br'), h('span', { class: 'w-small' }, (p.T >= 1 ? `${p.T} K` : `${Math.round(p.T * 1000)} ${L('mK', 'мК')}`) + ' · ' + L('cools', 'отводит') + ' ' + fmtW(p.cool))),
      h('span', { class: 'w-wr-att', role: 'group', 'aria-label': L('Attenuator, dB', 'Аттенюатор, дБ') }, ...btns),
      h('span', { class: 'w-wr-out' }, h('span', { class: 'w-small' }, L('photons after', 'фотонов после')), ' ', nOut, h('br'), load, ' ', pct));
    return { row, btns, nOut, load, pct };
  });
  const chip = h('div', { class: 'w-plate mxc w-wr-chip' });
  const stats = h('div', { class: 'w-ctr' });
  const say = h('p', { class: 'w-small', role: 'status' });
  const goal = h('p', { class: 'w-goal' }, L('Goal for 100 drive lines: at most 0.003 thermal photons reach the qubit, no plate spends more than 10% of its cooling power on the drive, and the generator needs no more than +10 dBm.',
    'Цель для 100 линий управления: до кубита доходит не больше 0,003 теплового фотона, ни одна плита не тратит на сигнал больше 10% своей холодопроизводительности, а генератору хватает не больше +10 дБм.'));
  el.append(h('p', { class: 'w-title' }, L('One drive line, from 300 K down to the chip', 'Одна линия управления: от 300 K до чипа')),
    h('div', { class: 'w-wiring' }, src, ...rows.map((r) => r.row), chip), stats, say, goal);
  draw();

  function draw() {
    const total = att.reduce((a, b) => a + b, 0);
    let n = nbe(300), P = PQ * 10 ** (total / 10);
    const srcW = P, srcDbm = 10 * Math.log10(srcW * 1e3);
    src.textContent = '';
    src.append(h('b', {}, L('Room temperature, 300 K', 'Комната, 300 K')), h('span', { class: 'w-mono' }, `${L('generator', 'генератор')} ${srcDbm >= 0 ? '+' : ''}${num(srcDbm, 0)} ${L('dBm', 'дБм')} · ${num(n, 0)} ${L('photons', 'фотонов')}`));
    let worst = 0, worstI = 0;
    PLATES.forEach((p, i) => {
      const A = 10 ** (-att[i] / 10), heat = (LINES * P * (1 - A)) / p.cool;
      n = A * n + (1 - A) * nbe(p.T); P *= A;
      const r = rows[i];
      r.btns.forEach((b, k) => { const on = STEPS[k] === att[i]; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
      r.nOut.textContent = sci(n);
      r.load.firstChild.style.width = `${Math.min(100, heat * 1000)}%`;
      r.load.classList.toggle('bad', heat > 0.1);
      r.pct.textContent = `${heat >= 10 ? num(heat * 100, 0) : num(heat * 100, heat < 0.001 ? 3 : 1)}% ${L('of cooling', 'мощности')}`;
      if (heat > worst) { worst = heat; worstI = i; }
    });
    const tphi = 2 / (n * 2 * Math.PI * 2e6) * 1e6;                 // µs, κ/2π = 2 MHz, dispersive shift matched to κ
    chip.textContent = '';
    chip.append(h('b', {}, L('Chip: readout resonator', 'Чип: резонатор считывания')), h('span', { class: 'w-mono' }, `${sci(n)} ${L('photons', 'фотона')} · T${'φ'} ${L('limit', 'предел')} ${tphi >= 1e4 ? '> 10 000' : tphi < 0.01 ? '< ' + num(0.01, 2) : num(tphi, tphi < 10 ? 2 : 0)} ${L('µs', 'мкс')}`));
    stats.textContent = '';
    const c = (label, v, bad) => stats.append(h('span', { class: 'w-c' + (bad ? ' bad' : '') }, h('b', {}, v), ' ', label));
    c(L('total attenuation', 'суммарное затухание'), `${total} ${L('dB', 'дБ')}`);
    c(L('thermal photons at the qubit', 'тепловых фотонов у кубита'), sci(n), n > 0.003);
    c(L('worst plate load', 'самая загруженная плита'), `${num(worst * 100, worst < 0.01 ? 2 : 1)}%`, worst > 0.1);
    c(L('generator', 'генератор'), `${srcDbm >= 0 ? '+' : ''}${num(srcDbm, 0)} ${L('dBm', 'дБм')}`, srcDbm > 10);
    const okN = n <= 0.003, okH = worst <= 0.1, okS = srcDbm <= 10;
    say.textContent = !okS ? L('The generator cannot push that much power. Too much attenuation in total.', 'Генератор столько не выдаст. Суммарно слишком много затухания.')
      : !okH ? (PLATES[worstI].mxc || worstI === 3 ? L(`The ${PLATES[worstI].n.toLowerCase()} is boiling: the colder the plate, the less power it can take. Move attenuation up to warmer plates.`, `${PLATES[worstI].n} перегревается: чем холоднее плита, тем меньше мощности она выдерживает. Перенеси затухание выше, на тёплые плиты.`)
        : L('A warm plate is overloaded — that only happens with a huge generator power. Remove some attenuation.', 'Перегружена тёплая плита — так бывает только при огромной мощности генератора. Убери часть затухания.'))
      : !okN ? (total < 50 ? L('Room-temperature noise is still pouring down the line. Add attenuation.', 'По линии всё ещё идёт шум комнатной температуры. Добавь затухания.')
        : L('An attenuator glows at its own temperature. The warm plates alone cannot make the noise small — put the last attenuators on the cold plates.', 'Аттенюатор и сам излучает шум при своей температуре. Одни тёплые плиты шум не уберут — последние аттенюаторы ставь на холодные плиты.'))
        : '';
    if (okN && okH && okS) {
      goal.classList.add('ok');
      goal.textContent = L(`Line ready: ${att.join(' / ')} dB, ${sci(n)} photons at the qubit, worst plate at ${num(worst * 100, 1)}%. ETH Zurich’s 100-qubit setup uses 0 / 20 / 0 / 20 / 20.`,
        `Линия готова: ${att.join(' / ')} дБ, у кубита ${sci(n)} фотона, самая нагруженная плита занята на ${num(worst * 100, 1)}%. В установке ETH Zurich на 100 кубитов — 0 / 20 / 0 / 20 / 20.`);
      if (!api.isSolved()) api.solved();
    } else if (!api.isSolved()) goal.classList.remove('ok');
  }
}
