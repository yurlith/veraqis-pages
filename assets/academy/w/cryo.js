// Stage 2: cool the dilution refrigerator, step by step and in the right order. Plates cool on a sped-up clock;
// the qubit's thermal excitation p₁ = 1/(1 + e^(hf/kT)) at the mixing chamber shows when it is cold enough.
export function mount(el, o, api) {
  const { h, L } = o;
  const lang = o.lang === 'ru' ? 'ru-RU' : 'en-US';
  const HF_K = 0.24;                                       // hf/k for 5 GHz, kelvin
  const PLATES = [
    { k: 'p50', name: L('50 K plate', 'плита 50 K') }, { k: 'p4', name: L('4 K plate', 'плита 4 K') },
    { k: 'still', name: L('still', 'испаритель') }, { k: 'cp', name: L('cold plate', 'холодная плита') }, { k: 'mxc', name: L('mixing chamber + chip', 'камера смешения + чип') },
  ];
  const STEPS = [
    { k: 'vac', label: L('Pump the vacuum cans', 'Откачать вакуум в кожухах') },
    { k: 'pt', label: L('Start the pulse tube', 'Запустить пульсационную трубку') },
    { k: 'cond', label: L('Condense the ³He/⁴He mixture', 'Сконденсировать смесь ³He/⁴He') },
    { k: 'circ', label: L('Pump the still: start circulating', 'Откачивать испаритель: запустить циркуляцию') },
    { k: 'window', label: L('Open the window (the chief’s idea)', 'Открыть окно (идея шефа)') },
  ];
  const TARGET = { start: { p50: 295, p4: 295, still: 295, cp: 295, mxc: 295 }, pt: { p50: 45, p4: 3.2, still: 3.6, cp: 3.8, mxc: 4 }, cond: { p50: 45, p4: 3.2, still: 1.4, cp: 1.2, mxc: 1.1 }, circ: { p50: 45, p4: 3.2, still: 0.8, cp: 0.1, mxc: 0.01 } };
  let done = [], T = { ...TARGET.start }, from = null, to = null, t0 = 0, hours = 0, raf = 0;
  const order = ['vac', 'pt', 'cond', 'circ'];
  const plates = h('div', { class: 'w-fridge' });
  const btns = h('div', { class: 'w-steps2' }, ...[STEPS[1], STEPS[4], STEPS[3], STEPS[0], STEPS[2]].map((s) => h('button', { type: 'button', class: 'btn', 'data-k': s.k, onclick: () => act(s.k) }, s.label)));
  const clock = h('p', { class: 'w-mono w-small' });
  const qline = h('p', { class: 'w-big' });
  const say = h('p', { class: 'w-small', role: 'status' });
  const goal = h('p', { class: 'w-goal' }, L('Goal: bring the mixing chamber to base temperature without ruining the cooldown. The order of the steps matters — the buttons are shuffled.', 'Цель: охладить камеру смешения до базовой температуры и не испортить охлаждение. Порядок шагов важен — кнопки перемешаны.'));
  el.append(h('p', { class: 'w-title' }, L('Dilution refrigerator “Snow Owl”', 'Рефрижератор растворения «Полярная сова»')), h('div', { class: 'w-qrow' }, plates, h('div', { class: 'w-qside' }, btns, clock, qline, say)), goal);
  if (api.isSolved()) { done = [...order]; T = { ...TARGET.circ }; hours = 48; }
  draw();

  function fmtT(v) { return v >= 1 ? `${v.toLocaleString(lang, { maximumFractionDigits: v >= 10 ? 0 : 1 })} K` : `${(v * 1000).toLocaleString(lang, { maximumFractionDigits: 0 })} ${L('mK', 'мК')}`; }
  function p1(Tk) { return 1 / (1 + Math.exp(HF_K / Tk)); }
  function act(k) {
    if (raf) return;
    if (k === 'window') { say.textContent = L('Outside is about 223 K. The chip needs 0.01 K. The window stays shut, chief.', 'Снаружи около 223 K, а чипу нужно 0,01 K. Окно остаётся закрытым, шеф.'); return; }
    const need = order[done.length];
    if (done.includes(k)) { say.textContent = L('Already done.', 'Уже сделано.'); return; }
    if (k !== need) {
      const msg = {
        pt: L('Cooling without vacuum: the air inside freezes onto the plates as ice. Warm up, pump out, start again — a week lost.', 'Охлаждение без вакуума: воздух внутри намерзает на плиты льдом. Придётся отогреть холодильник, откачать воздух и начать заново. Неделя потеряна.'),
        cond: done.includes('pt') ? '' : L('The mixture needs cold plates to condense on — at room temperature it just stays a gas.', 'Смесь конденсируется только на холодных плитах, а при комнатной температуре она так и останется газом.'),
        circ: L('There is no liquid in the still yet — pumping it does nothing. Condense the mixture first.', 'В испарителе ещё нет жидкости — откачка ничего не даст. Сначала сконденсируй смесь.'),
        vac: '',
      }[k] || L('Not yet — something has to happen first.', 'Ещё рано — сначала должно произойти кое-что другое.');
      say.textContent = msg;
      if (k === 'pt' && !done.includes('vac')) { hours += 168; done = []; T = { ...TARGET.start }; }
      draw(); return;
    }
    done.push(k);
    const tgt = k === 'vac' ? T : TARGET[k];
    say.textContent = { vac: L('Cans pumped to a high vacuum: nothing left to carry heat in.', 'Кожухи откачаны до глубокого вакуума: теперь тепло не проникает внутрь через воздух.'), pt: L('The pulse tube runs. Plates sink towards 50 K and 4 K over about a day.', 'Пульсационная трубка работает. Плиты примерно за сутки остывают до 50 K и 4 K.'), cond: L('The mixture condenses into the still and the mixing chamber.', 'Смесь конденсируется в испарителе и камере смешения.'), circ: L('Helium-3 is pumped from the still and crosses into the dilute phase in the mixing chamber. Each crossing takes heat with it.', 'Гелий-3 откачивают из испарителя, и он переходит в разбавленную фазу в камере смешения. Каждый переход уносит с собой тепло.') }[k];
    hours += { vac: 6, pt: 26, cond: 4, circ: 12 }[k];
    animate(tgt);
  }
  function animate(tgt) {
    from = { ...T }; to = { ...tgt }; t0 = performance.now();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { T = to; finish(); return; }
    const step = (now) => {
      const a = Math.min(1, (now - t0) / 1600), e = 1 - Math.pow(1 - a, 3);
      for (const p of PLATES) T[p.k] = Math.exp(Math.log(from[p.k]) + (Math.log(to[p.k]) - Math.log(from[p.k])) * e);
      draw();
      if (a < 1) raf = requestAnimationFrame(step); else { raf = 0; finish(); }
    };
    raf = requestAnimationFrame(step);
  }
  function finish() {
    T = { ...to }; draw();
    if (done.length === order.length) {
      goal.classList.add('ok'); goal.textContent = L(`Base temperature: ${fmtT(T.mxc)}. Thermal excitation of the qubit: about ${p1(T.mxc).toExponential(0)} — effectively zero. The chip is ready.`, `Базовая температура: ${fmtT(T.mxc)}. Тепловое возбуждение кубита: около ${p1(T.mxc).toExponential(0)} — практически ноль. Чип готов.`);
      if (!api.isSolved()) api.solved();
    }
  }
  function draw() {
    plates.textContent = '';
    plates.append(h('div', { class: 'w-plate top' }, h('span', {}, L('300 K top flange', 'верхний фланец 300 K')), h('b', { class: 'w-mono' }, '295 K')));
    for (const p of PLATES) {
      const v = T[p.k], cold = Math.max(0, Math.min(1, (Math.log(295) - Math.log(v)) / (Math.log(295) - Math.log(0.01))));
      const row = h('div', { class: 'w-plate' + (p.k === 'mxc' ? ' mxc' : '') }, h('span', {}, p.name), h('b', { class: 'w-mono' }, fmtT(v)));
      row.style.background = `hsl(${30 + cold * 190} 70% ${92 - cold * 10}%)`; plates.append(row);
    }
    clock.textContent = L(`Lab clock: +${hours} h${hours >= 168 ? ' (including a lost week)' : ''}`, `Часы лаборатории: +${hours} ч${hours >= 168 ? ' (включая потерянную неделю)' : ''}`);
    const p = p1(T.mxc);
    qline.textContent = L(`Qubit thermally excited: ${p >= 0.001 ? (p * 100).toFixed(1) + '%' : p.toExponential(1)}`, `Кубит возбуждён теплом: ${p >= 0.001 ? (p * 100).toFixed(1).replace('.', ',') + ' %' : p.toExponential(1)}`);
    [...btns.children].forEach((b) => { b.classList.toggle('on', done.includes(b.dataset.k)); });
  }
}
