// NEON RIFT — level data for chapters 6 and 7 (levels 25–32): the Drowned Line (theme 'metro') and the Glass
// Desert (theme 'dunes'). Same schema as levels.js (see its header and _dev/NEONRIFT.md); the new keys — tides,
// live water, rails, ghost trains, quicksand, sun mirrors, sandstorms — are run by ch6.js and drawn by ch6art.js.
// Design and story: _dev/ch6/DESIGN.md. Every level carries `solve`, replayed by _dev/levels/validate.mjs (which
// models water: heroes float at top − min(0.6, 0.45·h), the bottom of deep water is out of reach, crates float and
// carry their riders, quicksand floats Vera and Pix but swallows Brick). Physics budget as in levels.js: climb Vera
// 1.35 · Pix 2.3 · Brick 0.75 · step 0.35; gaps Vera 3.4 · Pix 4.5 (7 with the double jump) · Brick 1.7; ducts 1.1 m.
// Russian: Vera and Pix are "she", Brick "he" (game.js gx); the Conductor and the Astronomer are "he".

// ---------- geometry helpers (as in levels.js) ----------
const q = (v) => Math.round(v * 1000) / 1000;
function box(x, y, z, sx, sy, sz, m, tint) {
  const b = { p: [q(x), q(y), q(z)], s: [q(Math.abs(sx)), q(Math.abs(sy)), q(Math.abs(sz))], m };
  if (tint) b.tint = tint;
  return b;
}
function span(x0, z0, x1, z1, y0, y1, m, tint) {
  return box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, m, tint);
}
const post = (x, z, w, y0, y1, m, tint) => span(x - w / 2, z - w / 2, x + w / 2, z + w / 2, y0, y1, m, tint);
// stairs filling x0..x1 × z0..z1, climbing toward `dir` from y0 to y1 in n steps
function stairs(x0, z0, x1, z1, dir, n, y0, y1, m, base) {
  const out = [];
  const bottom = base ?? y0 - 1;
  for (let i = 0; i < n; i++) {
    const a = i / n; const b = (i + 1) / n;
    const top = y0 + (y1 - y0) * b;
    if (dir === '+z') out.push(span(x0, z0 + (z1 - z0) * a, x1, z0 + (z1 - z0) * b, bottom, top, m));
    else if (dir === '-z') out.push(span(x0, z1 - (z1 - z0) * b, x1, z1 - (z1 - z0) * a, bottom, top, m));
    else if (dir === '+x') out.push(span(x0 + (x1 - x0) * a, z0, x0 + (x1 - x0) * b, z1, bottom, top, m));
    else out.push(span(x1 - (x1 - x0) * b, z0, x1 - (x1 - x0) * a, z1, bottom, top, m));
  }
  return out;
}
// a wall along `axis` at cross position c, from a0 to a1, y0..y1, with holes [[from, to, holeY0, holeY1], ...]
function wall(axis, a0, a1, c, th, y0, y1, m, holes = [], tint) {
  const cuts = [a0, a1];
  for (const [h0, h1] of holes) cuts.push(Math.max(a0, Math.min(a1, h0)), Math.max(a0, Math.min(a1, h1)));
  const xs = [...new Set(cuts.map(q))].sort((u, v) => u - v);
  const out = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const u0 = xs[i]; const u1 = xs[i + 1];
    if (u1 - u0 < 1e-6) continue;
    const mid = (u0 + u1) / 2;
    let ranges = [[y0, y1]];
    for (const [h0, h1, hy0, hy1] of holes) {
      if (mid <= h0 || mid >= h1) continue;
      const next = [];
      for (const [r0, r1] of ranges) {
        if (hy1 <= r0 || hy0 >= r1) { next.push([r0, r1]); continue; }
        if (hy0 > r0) next.push([r0, hy0]);
        if (hy1 < r1) next.push([hy1, r1]);
      }
      ranges = next;
    }
    for (const [r0, r1] of ranges) {
      if (r1 - r0 < 1e-6) continue;
      out.push(axis === 'x' ? span(u0, c - th / 2, u1, c + th / 2, r0, r1, m, tint) : span(c - th / 2, u0, c + th / 2, u1, r0, r1, m, tint));
    }
  }
  return out;
}
// a low duct for Pix (clearance 1.1 m) over the corridor x0..x1 × z0..z1, running along `axis`
function duct(x0, z0, x1, z1, floor, axis, m, clear = 1.1, th = 0.4) {
  const top = floor + clear;
  const out = [span(axis === 'x' ? x0 : x0 - th, axis === 'z' ? z0 : z0 - th, axis === 'x' ? x1 : x1 + th, axis === 'z' ? z1 : z1 + th, top, top + th, m)];
  if (axis === 'x') out.push(span(x0, z0 - th, x1, z0, floor, top, m), span(x0, z1, x1, z1 + th, floor, top, m));
  else out.push(span(x0 - th, z0, x0, z1, floor, top, m), span(x1, z0, x1 + th, z1, floor, top, m));
  return out;
}
function ring(cx, cz, r, n, a0, step, fn) {
  const out = [];
  for (let i = 0; i < n; i++) { const a = a0 + step * i; const res = fn(cx + Math.cos(a) * r, cz + Math.sin(a) * r, a, i); if (Array.isArray(res)) out.push(...res); else if (res) out.push(res); }
  return out;
}

// ---------- item helpers ----------
const SH = 0.8;
const shard = (x, y, z) => ({ type: 'shard', p: [q(x), q(y), q(z)] });
const checkpoint = (x, y, z, tag) => ({ type: 'checkpoint', p: [x, y, z], ...(tag ? { tag } : {}) });
const sign = (x, y, z, text) => ({ type: 'sign', p: [x, y, z], text });
const tip = (x, y, z, r, text) => ({ p: [x, y, z], r, text });
const L = (en, ru) => ({ en, ru });
// water: a still pool (top at y) or a tide's water (its level starts at y)
const water = (x0, z0, x1, z1, y, extra = {}) => ({ type: 'water', p: [q((x0 + x1) / 2), q(y), q((z0 + z1) / 2)], s: [q(x1 - x0), q(z1 - z0)], ...extra });

// ---------- materials ----------
const ST = 'stone';            // tiled platforms and walls (cream tiles in the metro, sandstone in the desert)
const IR = 'metal';            // cast iron (verdigris) / brass
const RK = 'rock';             // the track bed, raw rock
const NE = 'neon';             // old station panels
const SODIUM = 'glow:#ffb347';
const TEAL = 'glow:#4fd1c5';
const SUN = 'glow:#ffd166';

// =====================================================================================================
// CHAPTER 6 · THE DROWNED LINE (25–28, theme 'metro') — the first metro under Neon City, sunk a hundred years ago.
// New: water you swim in, tides (pumps and lock valves raise and lower it), floating crates that carry Brick up,
// live rails and live water, ghost trains to ride, jellyfish drones and rust crabs, and the Conductor.
// =====================================================================================================

// ---------- 25 · THE DROWNED LINE ----------
// Lantern Square station: stairs down from the street, a flooded passage to swim, the platform hall whose train
// tunnel is flooded to its low arch (only Pix fits under it swimming — she starts the pumps and the tunnel drains),
// then the lock: Brick rides the crate up as the lock fills, Vera and Pix swim up, and the bridge leads to the portal.
function drownedLine() {
  const blocks = [
    span(-3.2, -5, 3.2, 3, -1, 4, ST),                                       // the street landing
    span(-3.8, -5, -3.2, 9, 0, 8, ST), span(3.2, -5, 3.8, 9, 0, 8, ST),     // its walls
    span(-3.8, -5.6, 3.8, -5, -1, 8, ST),
    ...stairs(-3.2, 3, 3.2, 9, '-z', 12, 0, 4, ST),                         // down into the station
    span(-9, 9, 9, 24, -1, 0, ST),                                          // the concourse
    span(-9.6, 9, -9, 24, 0, 5, ST), span(9, 9, 9.6, 24, 0, 5, ST),
    span(-9.6, 8.4, -3.8, 9, -1, 5, ST), span(3.8, 8.4, 9.6, 9, -1, 5, ST),
    span(-9.6, 24, -4.6, 24.6, -1, 5, ST), span(4.6, 24, 9.6, 24.6, -1, 5, ST),
    ...[-7, -5, -3, 3, 5, 7].map((x) => post(x, 16, 0.45, 0, 1.0, IR)),    // ticket barriers
    post(-7.5, 21, 1.2, 0, 0.6, ST),                                        // a bench
    // the flooded passage
    span(-4, 24, 4, 36, -3, -2.4, RK),
    ...stairs(-4, 36, 4, 40, '+z', 7, -2.4, 0, ST, -3),
    span(-4.6, 24, -4, 40, -3, 4, ST), span(4, 24, 4.6, 40, -3, 4, ST),
    // the platform hall: platform 1 (east), the track bed (west), the walls
    span(-2, 40, 8, 64, -3, 0, ST),
    span(-10, 40, -2, 82, -3.4, -2.2, RK),
    span(-10.6, 40, -10, 78, -3.4, 5, ST), span(8, 40, 8.6, 64, 0, 5, ST),
    span(-10.6, 39.4, -4.6, 40, -3.4, 5, ST), span(4.6, 39.4, 8.6, 40, -3.4, 5, ST),   // the hall's back wall
    span(-3.4, 40, -2, 41.6, -3.4, -0.8, ST), span(-3.4, 41.6, -2, 43.2, -3.4, -0.4, ST),   // steps out of the water
    // the train tunnel: its arch is 0.2 m above the platforms — under water only a small head fits
    span(-10, 64, -2, 78, 0.2, 0.8, ST),
    span(-2, 64, 8.6, 64.6, 0, 5, ST),                                     // platform 1 ends here
    span(-10, 63.4, -2, 64, 0.8, 5, ST),                                    // nothing climbs over the tunnel
    span(-2, 64.6, -1.4, 78, -3.4, 0.8, ST),                               // tunnel east wall
    span(-1.4, 64.6, 8.6, 77.4, -3.4, 5, ST),                              // solid rock beside it
    // the pump room
    ...stairs(-10, 78, -2, 82, '+z', 7, -2.2, 0, ST, -3.4),
    span(-12, 82, 6, 92, -3.4, 0, ST),
    span(-2, 78, 6, 82, -3.4, 0, ST), span(-12, 78, -10, 82, -3.4, 0, ST),
    span(-12.6, 78, -12, 83, 0, 5, ST), span(-12.6, 91, -12, 92, 0, 5, ST), span(6, 78, 6.6, 86, 0, 5, ST), span(6, 88, 6.6, 92, 0, 5, ST),
    span(-1.4, 77.4, 6.6, 78, 0, 5, ST),
    span(6.6, 85.4, 8.6, 85.6, 0, 3, ST), span(6.6, 88.4, 8.6, 88.6, 0, 3, ST), span(8.6, 85.4, 9.2, 88.6, -1, 3, ST), span(6.6, 85.6, 8.6, 88.4, -1, 0, ST),   // a nook behind the rusty grate
    // the lock
    span(-4, 92, 4, 100, -3.4, -1.4, ST),
    ...wall('z', 92, 100, -4.3, 0.6, -3.4, 5, ST, [[95.4, 96.6, -1.4, -0.3]]), span(4, 92, 4.6, 100, -3.4, 5, ST),
    post(-3, 93, 1.2, -3.4, -0.7, ST),                                      // a step out of the empty lock
    span(2.6, 92, 4, 100, -3.4, 0, ST),                                    // the walkway along it
    span(-12, 92, -4.6, 92.6, 0, 5, ST), span(4.6, 92, 6.6, 92.6, 0, 5, ST),
    span(-4, 100, 4, 100.6, -3.4, 3.2, ST),                                // the lock's far wall
    ...duct(-8, 95.4, -4.6, 96.6, -1.4, 'x', ST),                          // a drain pocket (Pix, at low water)
    span(-8, 95.4, -4.6, 96.6, -3.4, -1.4, ST), span(-8.4, 95, -8, 97, -3.4, 0.1, ST),
    // the bridge over the old line and the portal
    span(-2, 100.6, 2, 116, 2.7, 3.2, IR),
    span(-2.6, 100, -2, 116, 3.2, 3.8, IR), span(2, 100, 2.6, 116, 3.2, 3.8, IR),     // railings
    post(-6, 108, 2.2, -12, 2.4, ST),                                       // a pillar off the bridge (glide)
    span(-5, 116, 5, 128, -6, 3.2, ST),
    post(-4.2, 126.8, 0.5, 3.2, 8, SODIUM), post(4.2, 126.8, 0.5, 3.2, 8, SODIUM),
  ];
  return {
    chapter: L('Chapter 6 · The Drowned Line', 'Глава 6 · Затонувшая линия'),
    name: L('The Drowned Line', 'Затонувшая линия'),
    blurb: L('Swim, pump, float', 'Плыви, качай, всплывай'),
    title: L('The Drowned Line', 'Затонувшая линия'),
    say: L('Someone robbed the Magpie. The trail goes down — into the old metro.', 'Кто-то обокрал Сороку. След ведёт вниз — в старое метро.'),
    intro: L('A month of quiet, and then the street grates of Neon City begin to hum. At night the lights dim in pulses that run down the lines of the first metro — the one that sank a hundred years ago. The Magpie crash-lands on the team’s rooftop, soaking wet: someone has stolen its gold shard. A trail of wet gold feathers leads underground, to Lantern Square station.',
      'Месяц тишины — а потом уличные решётки Неон-Сити начинают гудеть. По ночам свет тускнеет толчками, и толчки бегут вдоль линий первого метро — того, что затонуло сто лет назад. На крышу к команде падает Сорока, мокрая до последнего пёрышка: у неё украли золотой осколок. След из мокрых золотых перьев ведёт под землю, на станцию «Фонарная площадь».'),
    brief: [
      [L('NEW · WATER', 'НОВОЕ · ВОДА'), L('Everyone swims — slowly. Jump out of the water from the surface. Brick swims too, but he climbs out only where it is low.', 'Плавают все — медленно. Из воды выпрыгивают с поверхности. Брик тоже плавает, но выбирается только там, где низко.'), true],
      [L('NEW · PUMPS AND LOCKS', 'НОВОЕ · НАСОСЫ И ШЛЮЗЫ'), L('Valves raise and lower the water. Low water opens tunnels; high water lifts swimmers — and floating crates — to high ledges.', 'Вентили поднимают и опускают воду. Низкая вода открывает туннели, высокая поднимает пловцов — и плавучие ящики — к высоким уступам.'), true],
      [L('LIVE RAIL', 'РЕЛЬС ПОД ТОКОМ'), L('The glowing third rail stings. Jump over it.', 'Светящийся контактный рельс жалит. Перепрыгивай его.'), true],
      [L('MISSION', 'МИССИЯ'), L('Clear it in under 3:30.', 'Пройди быстрее чем за 3:30.'), true],
    ],
    mission: { kind: 'time', t: 210, text: L('clear it in under 3:30', 'пройти быстрее чем за 3:30') },
    lesson: L('water is a lift with no buttons: lower it to walk, raise it to climb.', 'вода — это лифт без кнопок: опусти её, чтобы пройти, подними, чтобы забраться.'),
    story: {
      intro: [
        ['magpie', L('Help! HELP! Someone stole my shiny! The GOLD one!', 'Помогите! ПОМОГИТЕ! У меня украли блестяшку! ЗОЛОТУЮ!')],
        ['pix', L('Aww. Now you know how it feels.', 'Ой. Теперь ты знаешь, каково это.')],
        ['echo', L('Gold feathers… going down into the old metro. The Drowned Line.', 'Золотые перья… уходят вниз, в старое метро. Затонувшая линия.')],
        ['brick', L('Brick does not like water. Water likes Brick even less.', 'Брик не любит воду. Вода Брика любит ещё меньше.')],
      ],
      at: [
        { p: [-4, 0, 60], r: 4, lines: [['vera', L('The tunnel is flooded to the arch. I won’t fit under it.', 'Туннель затоплен до самого свода. Я под ним не пролезу.')], ['pix', L('I will. Small head, big plans.', 'А я пролезу. Голова маленькая, планы большие.')]] },
        { p: [3.3, 0, 96], r: 3, lines: [['brick', L('Brick on the box. Box on the water. Brick goes up.', 'Брик на ящике. Ящик на воде. Брик едет вверх.')]] },
      ],
      on: {
        pump: [['echo', L('The pumps still work after a hundred years. Someone has kept them oiled.', 'Насосы работают и через сто лет. Кто-то их смазывал.')]],
        fill: [['vera', L('The lock is filling — everybody up!', 'Шлюз наполняется — все наверх!')]],
      },
      outro: [
        ['magpie', L('Feathers! MY feathers! The thief went that way!', 'Перья! МОИ перья! Вор побежал туда!')],
        ['echo', L('The trains down here are running again. On whose light?', 'Здешние поезда снова ходят. Только на чьём свете?')],
      ],
    },
    def: {
      theme: 'metro', wind: 0.4,
      heroes: ['vera', 'pix', 'brick'],
      start: { p: [0, 4, 0], yaw: 0 },
      annex: { p: [-12, 0, 87], side: '-x' },                             // the pontoon puzzle off the pump room
      killY: -18,
      par: 210,
      blocks,
      surfaces: [
        water(-4, 24, 4, 36, -0.6),                                         // the flooded passage
        water(-10, 40, -2, 82, -0.5, { tide: 'pump' }),                     // the hall and the tunnel
        water(-4, 92, 4, 100, -1.45, { tide: 'fill' }),                     // the lock
      ],
      tides: [
        { id: 'pump', low: -2.25, high: -0.5, when: 'pump', invert: true, rate: 0.8 },   // the pumps drain it
        { id: 'fill', low: -1.45, high: 2.9, when: 'fill', rate: 0.9 },                  // the valve fills the lock
      ],
      rails: [{ from: [-6, -2.2, 41], to: [-6, -2.2, 77.6] }],
      items: [
        shard(0, 4 + SH, -3.5),                   // behind the start
        shard(-7.5, 0.6 + SH, 21),                // on the bench
        shard(0, 0.3, 30),                        // over the flooded passage (jump while swimming)
        shard(6, 0 + SH, 52),                     // platform 1
        shard(-8.5, -2.2 + 0.9, 71),              // in the tunnel
        shard(-10.5, 0 + SH, 90),                 // pump room corner
        shard(7.6, 0 + SH, 87),                   // behind the rusty grate (Brick)
        shard(-6.6, -1.4 + 0.6, 96),              // in the drain pocket (Pix, low water)
        shard(0, 3.2 + 1.2, 108),                 // over the bridge
        shard(-6, 2.4 + SH, 108),                 // on the pillar off the bridge (Vera glides, Pix jumps)
        shard(3, 3.2 + SH, 126),                  // behind the portal
        checkpoint(0, 0, 19, 'concourse'),
        checkpoint(3, 0, 45, 'platform'),
        checkpoint(-4, 0, 86, 'pumps'),
        { type: 'switch', id: 'pump', p: [-9, 0, 84.5] },
        { type: 'switch', id: 'fill', p: [5, 0, 90.5] },
        { type: 'cracked', p: [6.3, 1.5, 87], s: [0.6, 3, 2.8], tag: 'grate' },
        { type: 'crate', p: [1.9, -0.7, 99.25], tag: 'pontoon' },
        { type: 'portal', p: [0, 3.2, 122] },
        sign(4, 0, 12, L('LANTERN SQUARE · line 1', 'ФОНАРНАЯ ПЛОЩАДЬ · линия 1')),
        sign(-6, 0, 82.8, L('PUMP ROOM', 'НАСОСНАЯ')),
        sign(-1.6, 0, 91.2, L('LOCK 1 · valve →', 'ШЛЮЗ 1 · вентиль →')),
      ],
      enemies: [
        { type: 'sentry', model: 'jelly', p: [0, 2.8, 27], path: [[-2.5, 2.8, 27], [2.5, 2.8, 35]], speed: 1.1, range: 8, fov: 60 },
        { type: 'crawler', model: 'crab', p: [5, 0, 57], range: 5 },
        { type: 'crawler', model: 'crab', p: [1, 0, 88], range: 5 },
      ],
      tips: [
        tip(0, 0, 22, 3, L('Deep water: everyone swims — slowly. Jump while swimming to grab what floats above.', 'Глубокая вода: плавают все — медленно. Подпрыгни из воды, чтобы схватить то, что висит над ней.')),
        tip(-1, 0, 60, 3.5, L('Flooded to the arch: only a small head fits under it. Pix can swim through to the pumps.', 'Затоплено до свода: пролезет только маленькая голова. Пикс может проплыть к насосам.')),
        tip(-6, 0, 86, 3, L('The pumps! Switch them on and the tunnel drains. Mind the live rail on the track bed.', 'Насосы! Включи их — и туннель осушится. Осторожно с рельсом под током на путях.')),
        tip(3.3, 0, 94, 3, L('A crate floats. Stand Brick on it, turn the valve — the lock fills and lifts him to the bridge.', 'Ящик плавает. Поставь на него Брика и поверни вентиль — шлюз наполнится и поднимет его к мосту.')),
      ],
    },
    solve: [
      ['go', 'all', 'concourse'],
      ['go', 'all', 'platform'],
      ['deny', 'vera', 'pumps'], ['deny', 'brick', 'pumps'],
      ['go', 'pix', 'pumps'],
      ['hit', 'pix', 'pump'],
      ['go', 'vera', 'pumps'], ['go', 'brick', 'pumps'],
      ['pound', 'grate'],
      ['deny', 'pix', [0, 3.2, 104]], ['deny', 'vera', [0, 3.2, 104]],
      ['go', 'brick', [1.9, 0, 99.25]],
      ['hit', 'pix', 'fill'],
      ['go', 'brick', [0, 3.2, 104]],
      ['go', 'vera', [0, 3.2, 104]], ['go', 'pix', [0, 3.2, 104]],
      ['go', 'all', 'portal'],
    ],
  };
}


// ---------- 26 · GHOST TRAINS ----------
// Grand Junction: a ferry train shuttles across the chasm (ride its roof; stand back when it comes in), a freight
// line crosses the island (wait for it, then cross), and in the breaker hall the express runs over live water to
// the island where the breaker is — cut the power, the express stops, the water goes dead: swim to the far quay.
function ghostTrains() {
  const blocks = [
    span(-8, -4, 8, 12, -6, 0, ST),                                          // platform A
    span(-8.6, -4.6, 8.6, -4, -6, 6, ST), span(-8.6, -4, -8, 12, 0, 6, ST), span(8, -4, 8.6, 12, 0, 6, ST),
    post(-6.5, 10.5, 0.4, 0, 3.4, IR), post(6.5, 10.5, 0.4, 0, 3.4, IR), span(-6.7, 10.3, 6.7, 10.7, 3.4, 3.7, IR),   // the berth frame
    span(-8, 36, 8, 48, -6, 0, ST),                                         // island B
    span(-8.6, 36, -8, 48, 0, 3, ST), span(8, 36, 8.6, 48, 0, 3, ST),
    // the freight crossing: a cutting with walls and one gap
    span(-19.6, 48, 19.6, 52, -6, -0.3, RK),
    span(-19.6, 47.4, -8, 48, -6, 0, ST), span(8, 47.4, 19.6, 48, -6, 0, ST), span(-19.6, 52, -8, 52.6, -6, 0, ST), span(8, 52, 19.6, 52.6, -6, 0, ST),
    ...wall('x', -19.6, 19.6, 47.7, 0.6, 0, 2.6, ST, [[-1.5, 1.5, 0, 2.6]]),
    ...wall('x', -19.6, 19.6, 52.3, 0.6, 0, 2.6, ST, [[-1.5, 1.5, 0, 2.6]]),
    span(-20.2, 47.4, -19.6, 52.6, -0.3, 2.6, ST), span(19.6, 47.4, 20.2, 52.6, -0.3, 2.6, ST),     // buffer stops
    span(-8, 52, 8, 60, -6, 0, ST),                                         // platform C (the breaker hall)
    span(-12.6, 52, -8, 60, -6, 5, ST), span(8, 52, 12.6, 60, -6, 5, ST),
    // the breaker hall: live water, the express viaduct piers, the breaker island, the far quay
    span(-12, 60, 12, 96, -9, -3.6, RK),
    span(-12.6, 60, -12, 106, -9, 5, ST), span(12, 60, 12.6, 106, -9, 5, ST),
    ...[66, 74, 82].map((z) => post(0, z, 1, -3.6, -2.4, IR)),
    span(3, 76, 9, 84, -6, 0, ST),                                          // the breaker island
    post(-8, 74, 1.2, -3.6, 1.2, IR),                                       // a signal mast in the lake
    span(-12, 96, 12, 106, -6, 0, ST),                                      // the far quay
    // steps out of the water, 0.25 each: Vera and Brick float 0.6 under the surface (Pix 0.4), and STEP is 0.35
    ...[-0.15, -0.4, -0.65, -0.9, -1.15].map((y, k) => span(-12, 95.3 - k * 0.7, 12, 96 - k * 0.7, -6, y, ST)),
    span(9, 101, 11.4, 101.4, 0, 2.6, ST), span(9, 104, 11.4, 104.4, 0, 2.6, ST), span(11.4, 101, 12, 104.4, 0, 2.6, ST),
    ...stairs(-3, 106, 3, 112, '+z', 7, 0, 2.4, ST, -6),
    span(-6, 112, 6, 122, -6, 2.4, ST),
    span(-6.6, 106, -6, 122, -6, 6, ST), span(6, 106, 6.6, 122, -6, 6, ST), span(-6.6, 122, 6.6, 122.6, -6, 8, ST),
    span(-3, 106, -2.4, 112, 0, 3, ST), span(2.4, 106, 3, 112, 0, 3, ST),
    post(-4.6, 121.2, 0.5, 2.4, 7, SODIUM), post(4.6, 121.2, 0.5, 2.4, 7, SODIUM),
  ];
  return {
    name: L('Ghost Trains', 'Поезда-призраки'),
    blurb: L('Ride the roofs, cut the power', 'Катайся на крышах, руби ток'),
    title: L('Ghost Trains', 'Поезда-призраки'),
    say: L('The trains are running with nobody on board. We ride them anyway.', 'Поезда ходят без пассажиров. Всё равно поедем.'),
    intro: L('Grand Junction was the heart of the old line. Now its ghost trains run again — lights in the windows, nobody inside — on current stolen from the city above. The ferry crosses the chasm, freight rushes through the island, and the express runs over a lake of live water. Somewhere there is a breaker.',
      'Большая развязка когда-то была сердцем старой линии. Теперь здесь снова ходят поезда-призраки — в окнах свет, внутри никого — на токе, украденном у города наверху. Паром переходит пропасть, товарняк проносится через остров, а экспресс бежит над озером воды под током. Где-то здесь есть рубильник.'),
    brief: [
      [L('NEW · GHOST TRAINS', 'НОВОЕ · ПОЕЗДА-ПРИЗРАКИ'), L('Ride on the roofs. The front of a moving train knocks you flying — stand back from the edge.', 'Катайся на крышах. Нос идущего поезда сшибает с ног — не стой у края платформы.'), true],
      [L('NEW · LIVE WATER', 'НОВОЕ · ВОДА ПОД ТОКОМ'), L('Sparking water hurts every second. A breaker cuts the power — and stops the trains that run on it.', 'Искрящая вода жжёт каждую секунду. Рубильник отключает ток — и останавливает поезда, что на нём ходят.'), true],
      [L('MISSION', 'МИССИЯ'), L('Expert: reach the portal without a hit.', 'Эксперт: доберись до портала без единого попадания.'), true],
    ],
    mission: { kind: 'nohit', text: L('reach the portal without a hit', 'дойти до портала без единого попадания') },
    lesson: L('a train is a bridge that moves. Board it at the stop, never in front of it.', 'поезд — это мост, который ездит. Садись на остановке и никогда не стой перед ним.'),
    story: {
      intro: [
        ['vera', L('Trains. Running. With nobody driving.', 'Поезда. Ходят. Без машиниста.')],
        ['magpie', L('I am NOT getting on a ghost train.', 'Я НЕ сяду в поезд-призрак.')],
        ['pix', L('You’re a bird. You fly next to it.', 'Ты птица. Лети рядом.')],
      ],
      at: [
        { p: [0, 0, 56], r: 4, lines: [['echo', L('The lake is live. The express draws its current through it.', 'Озеро под током. Экспресс тянет ток через него.')], ['brick', L('Brick does not swim in lightning.', 'Брик не плавает в молниях.')]] },
      ],
      on: {
        brk: [['vera', L('Power’s off! The water is safe — swim!', 'Ток отключён! Вода безопасна — плывём!')], ['pix', L('Did the train just… sigh?', 'Поезд что, сейчас… вздохнул?')]],
      },
      outro: [
        ['echo', L('Someone is running these lines on purpose. Someone who knows every switch.', 'Кто-то гоняет эти линии нарочно. Кто-то, кто знает каждую стрелку.')],
        ['magpie', L('More gold feathers! We’re close!', 'Ещё золотые перья! Мы близко!')],
      ],
    },
    def: {
      theme: 'metro', wind: 0.6,
      heroes: ['vera', 'pix', 'brick'],
      start: { p: [0, 0, 2], yaw: 0 },
      killY: -16,
      par: 200,
      blocks,
      surfaces: [water(-12, 60, 12, 96, -0.8, { live: { unless: 'brk' } })],
      movers: [
        { p: [0, -1.1, 17], s: [3.4, 2.2, 10], m: IR, path: [[0, -1.1, 17], [0, -1.1, 31]], speed: 5, wait: 3.5, train: { color: '#2b5a50' } },
        { p: [-13.5, 0.85, 50], s: [10, 2.1, 3], m: IR, path: [[-13.5, 0.85, 50], [13.5, 0.85, 50]], speed: 11, wait: 1.6, train: { color: '#5a3b2b' } },
        { p: [0, -1.1, 65], s: [3.2, 2.2, 10], m: IR, path: [[0, -1.1, 65], [0, -1.1, 79]], speed: 5, wait: 3.5, unless: 'brk', train: { color: '#2b3f5a' } },
      ],
      items: [
        shard(0, 0 + SH, -3),                     // behind the start
        shard(0, 1.3, 24),                        // over the ferry (ride it)
        shard(-7, 0 + SH, 46),                    // island corner
        shard(10, -0.3 + SH, 50),                 // in the freight cutting
        shard(-7.5, 0 + SH, 58),                  // platform C
        shard(0, 1.4, 72),                        // over the express (ride it)
        shard(8, 0 + SH, 82),                     // on the breaker island
        shard(-8, 1.2 + SH, 74),                  // on the signal mast (Pix from the express)
        shard(-6, 0.3, 90),                       // over the water by the quay (jump while swimming)
        shard(10.2, 0 + SH, 102.7),               // behind the service hatch (Brick)
        shard(3, 2.4 + SH, 121),                  // behind the portal
        checkpoint(0, 0, 40, 'island'),
        checkpoint(0, 0, 56, 'hall'),
        checkpoint(-4, 0, 100, 'quay'),
        { type: 'switch', id: 'brk', p: [7, 0, 80] },
        { type: 'cracked', p: [9.3, 1.3, 102.7], s: [0.6, 2.6, 2.6], tag: 'hatch' },
        { type: 'portal', p: [0, 2.4, 118] },
        sign(-5, 0, 6, L('GRAND JUNCTION · mind the gap', 'БОЛЬШАЯ РАЗВЯЗКА · осторожно, зазор')),
        sign(5, 0, 44, L('FREIGHT LINE · look both ways', 'ТОВАРНАЯ ЛИНИЯ · смотри в обе стороны')),
        sign(5, 0, 78.5, L('BREAKER ⚡', 'РУБИЛЬНИК ⚡')),
      ],
      enemies: [
        { type: 'crawler', model: 'crab', p: [-5, 0, 40], range: 5 },
        { type: 'sentry', model: 'jelly', p: [-6, 3.2, 88], path: [[-8, 3.2, 88], [8, 3.2, 88]], speed: 1.3, range: 9, fov: 60 },
        { type: 'crawler', model: 'crab', p: [4, 0, 101], range: 5 },
      ],
      tips: [
        tip(0, 0, 8, 3, L('The ferry stops here: walk onto its roof and ride across. Stand back from the edge as it comes in!', 'Паром останавливается здесь: заходи на крышу и переезжай. Отойди от края, когда он подходит!')),
        tip(0, 0, 45, 2.5, L('Freight line! Wait for the train to rush past, then cross.', 'Товарная линия! Пропусти поезд, потом переходи.')),
        tip(0, 0, 58, 3, L('The lake is live. Ride the express to the island and cut the power at the breaker.', 'Озеро под током. Доедь на экспрессе до острова и выключи ток рубильником.')),
        tip(6, 0, 80, 2.5, L('Breaker: power off — the water is safe and the express stops. Then swim to the far quay.', 'Рубильник: ток выключен — вода безопасна, экспресс встаёт. Теперь плыви к дальнему причалу.')),
      ],
    },
    solve: [
      ['go', 'all', 'island'],
      ['go', 'all', 'hall'],
      ['go', 'all', [6, 0, 80]],
      ['hit', 'vera', 'brk'],
      ['go', 'all', 'quay'],
      ['pound', 'hatch'],
      ['go', 'all', 'portal'],
    ],
  };
}


// ---------- 27 · THE FLOODGATES ----------
// The pumping station: the team drops into the dry flood tower and raises its water in three stages, one valve per
// hero — Vera zaps the high valve node, Pix crawls the duct (open at the first stage) to the second valve, Brick
// pounds the rusted seal of the third. Each stage floats everyone higher; at the top the Conductor floods the turbine
// hall with live water: climb to the gantry before it reaches you. Jellyfish drones watch the tower: leave them be.
function floodgates() {
  const blocks = [
    // the start balcony over the dry tower
    span(-7.6, -6, 7.6, 4, 0, 9, ST),
    span(-8.2, -6.6, 8.2, -6, 0, 13, ST), span(-8.2, -6, -7.6, 4, 9, 13, ST), span(7.6, -6, 8.2, 4, 9, 13, ST),
    span(-7.6, 3.6, -2, 4, 9, 9.6, IR), span(2, 3.6, 7.6, 4, 9, 9.6, IR),                // a railing with a gap
    // the flood tower
    span(-7, 4, 7, 18, -2, 0, ST),
    ...wall('z', 4, 18, -7.3, 0.6, 0, 13, ST, [[8, 9.4, 6.0, 7.4]]), span(-8.2, 8, -7.6, 9.4, 6.0, 7.4, ST),   // the seal sits in the wall
    ...wall('z', 4, 18, 7.3, 0.6, 0, 13, ST, [[9, 10.2, 2.6, 3.7]]),
    span(-7, 6, -4.4, 11, 0, 5.9, ST),                                      // Brick's ledge with the rusted seal
    span(-4.4, 7.6, -3.8, 9.4, 0, 5.45, ST),                                // a step up to it
    post(5.2, 15.8, 1.2, 0, 4, IR),                                         // the valve node's pillar
    span(-1.5, 17.4, 1.5, 18, 0, 9.05, ST),                                 // a shelf under the exit (Brick)
    // Pix's duct to the second valve
    ...duct(7.6, 9, 11, 10.2, 2.6, 'x', ST), span(7.6, 9, 11, 10.2, 0, 2.6, ST),
    span(11, 7, 14, 12.2, 0, 2.6, ST),
    span(14, 6.4, 14.6, 12.8, 0, 6.5, ST), span(10.6, 6.4, 14, 7, 0, 6.5, ST), span(10.6, 12.2, 14, 12.8, 0, 6.5, ST),
    span(10.6, 7, 11, 8.6, 2.6, 6.5, ST), span(10.6, 10.6, 11, 12.2, 2.6, 6.5, ST),
    // the exit and the turbine hall
    span(-7.6, 18, 7.6, 24, 0, 9.6, ST),
    span(-8.2, 18, -7.6, 24, 9.6, 13.4, ST), span(7.6, 18, 8.2, 24, 9.6, 13.4, ST),
    span(-10, 24, 10, 54, 0, 9.6, ST),
    span(-10.6, 24, -10, 63, 0, 16, ST), span(10, 24, 10.6, 63, 0, 16, ST), span(-10.6, 62.4, 10.6, 63, 0, 16, ST),
    span(-10, 23.4, -7.6, 24, 9.6, 16, ST), span(7.6, 23.4, 10, 24, 9.6, 16, ST),
    post(-5, 33, 3, 9.6, 11.2, IR), post(5, 39, 3, 9.6, 11.2, IR), post(-5, 45, 3, 9.6, 11.2, IR),     // turbines
    ...stairs(-3, 50, 3, 54, '+z', 7, 9.6, 12, IR, 0),
    span(-10, 54, 10, 62.4, 0, 12, ST),                                    // the gantry deck
    span(-3.6, 50, -3, 54, 9.6, 12.6, IR), span(3, 50, 3.6, 54, 9.6, 12.6, IR),
    post(-4, 61.6, 0.5, 12, 16, SODIUM), post(4, 61.6, 0.5, 12, 16, SODIUM),
  ];
  return {
    name: L('The Floodgates', 'Шлюзы'),
    blurb: L('Three valves, three heroes', 'Три вентиля, три героя'),
    title: L('The Floodgates', 'Шлюзы'),
    say: L('A dry flood tower. If we fill it, it lifts us. One valve each.', 'Сухая шлюзовая башня. Наполним её — она нас поднимет. По вентилю на каждого.'),
    intro: L('The gold-feather trail ends at the old pumping station, where the line climbs back up toward the city. Its flood tower is bone dry and the only way on is up — on the water. Three valves, three heroes. And something in the turbine hall above is listening.',
      'След из золотых перьев обрывается у старой насосной станции, где линия поднимается обратно к городу. Её шлюзовая башня сухая, а путь дальше один — наверх, на воде. Три вентиля, три героя. А в турбинном зале наверху кто-то прислушивается.'),
    brief: [
      [L('NEW · FLOOD STAGES', 'НОВОЕ · СТУПЕНИ ВОДЫ'), L('Each valve raises the tower’s water one stage: Vera’s node, Pix’s valve at the end of a duct, Brick’s rusted seal.', 'Каждый вентиль поднимает воду в башне на ступень: узел Веры, вентиль Пикс в конце лаза, ржавая заглушка Брика.'), true],
      [L('LIVE FLOOD', 'ЖИВОЙ ПОТОП'), L('At the top the water comes after you — and it is live. Bring everyone in, then run for the gantry.', 'Наверху вода пойдёт за вами — и она под током. Собери всех, потом бегите к мостику.'), true],
      [L('MISSION', 'МИССИЯ'), L('Pacifist: leave the jellyfish drones alone — stunning is fine.', 'Пацифист: не уничтожай дронов-медуз — оглушать можно.'), true],
    ],
    mission: { kind: 'pacifist', text: L('leave every drone in one piece', 'не уничтожить ни одного дрона') },
    lesson: L('a team is a set of keys. Each of you opens a different door.', 'команда — это связка ключей. Каждый из вас открывает свою дверь.'),
    story: {
      intro: [
        ['echo', L('The tower lifts by water. Three valves — and only one of each of you.', 'Башня поднимает водой. Три вентиля — и каждого из вас по одному.')],
        ['brick', L('Brick has one fist. Enough.', 'У Брика один кулак. Хватит.')],
        ['pix', L('You have two.', 'У тебя их два.')],
      ],
      on: {
        v1: [['vera', L('First stage! Pix — the duct is above the water now.', 'Первая ступень! Пикс — лаз теперь над водой.')]],
        v2: [['pix', L('Second valve’s open! Brick, your turn — the seal on the ledge!', 'Второй вентиль открыт! Брик, твоя очередь — заглушка на уступе!')]],
        v3: [['brick', L('Seal is gone. Water comes. Brick floats. Brick hates it.', 'Заглушки нет. Вода идёт. Брик плывёт. Брик в ярости.')]],
        flood: [['conductor', L('Tickets, please. …No tickets? Then you can swim.', 'Ваши билеты. …Нет билетов? Тогда плывите.')], ['vera', L('Live water! Up the gantry — there’s a breaker!', 'Вода под током! На мостик — там рубильник!')]],
        hall: [['vera', L('Power’s off! Swim across — the water is safe now.', 'Ток отключён! Плывите — вода теперь безопасна.')]],
      },
      outro: [
        ['conductor', L('You are persistent, little passengers. Come to the Roundhouse. The Last Train leaves at midnight.', 'Настойчивые вы пассажиры. Приходите в Депо. Последний поезд отходит в полночь.')],
        ['magpie', L('That voice has MY shiny. I can hear it jingling.', 'У этого голоса МОЯ блестяшка. Я слышу, как она звенит.')],
      ],
    },
    def: {
      theme: 'metro', wind: 0.5,
      heroes: ['vera', 'pix', 'brick'],
      start: { p: [0, 9, 2.4], yaw: 0 },
      annex: { p: [0, 9, -6], side: '+z', inside: true },                   // the gauge riddle on the balcony
      killY: -16,
      par: 170,
      blocks,
      surfaces: [
        water(-7, 4, 7, 18, -0.2, { tide: 'tower' }),
        water(-10, 24, 10, 54, 9.2, { tide: 'flood', live: { unless: 'hall' } }),
      ],
      tides: [
        { id: 'tower', low: -0.2, high: 9.0, rate: 1.0, steps: [{ y: 2.5, when: 'v1' }, { y: 5.5, when: ['v1', 'v2'] }, { y: 9.0, when: ['v1', 'v2', 'v3'] }] },
        { id: 'flood', low: 9.2, high: 10.4, when: 'flood', rate: 0.07, say: false },   // waist-deep: Brick wades out up the gantry stairs
      ],
      items: [
        shard(-6.5, 9 + SH, -5),                  // the balcony corner
        shard(6, 0 + SH, 5),                      // the tower floor
        shard(13, 2.6 + SH, 11.5),                // in Pix's valve room
        shard(-6.4, 5.9 + SH, 10.4),              // on Brick's ledge
        shard(0, 6.7, 11),                        // high in the tower (jump from the second stage)
        shard(5.2, 4 + SH, 15.8),                 // on the valve pillar
        shard(6.5, 9.6 + SH, 22),                 // the exit ledge
        shard(5, 11.2 + SH, 39),                  // on a turbine (Pix)
        shard(-9, 9.6 + SH, 52),                  // hall corner
        shard(3, 12 + SH, 61),                  // behind the portal
        checkpoint(0, 0, 8, 'tower'),
        checkpoint(0, 9.6, 21, 'exit'),
        { type: 'node', id: 'v1', p: [5.2, 4, 15.8] },
        { type: 'switch', id: 'v2', p: [12.6, 2.6, 9.6] },
        { type: 'cracked', id: 'v3', p: [-7.3, 6.0, 8.7], s: [0.6, 1.4, 1.4], tag: 'seal' },
        // the flood starts at the foot of the gantry stairs, so the hero in front always makes it up; the breaker up there
        // kills the power and the others swim across (heroes move one at a time, and a team that regroups at 'exit'
        // behind a live, full hall could never get through)
        { type: 'trigger', id: 'flood', p: [0, 9.6, 47.5], r: 4.5 },
        { type: 'switch', id: 'hall', p: [-6, 12, 57] },
        checkpoint(6, 12, 56, 'gantry'),
        { type: 'portal', p: [0, 12, 58] },
        sign(6, 9, 2.2, L('FLOOD TOWER · three valves', 'ШЛЮЗОВАЯ БАШНЯ · три вентиля')),
        sign(-5.5, 9.6, 26, L('TURBINE HALL · keep clear of the water', 'ТУРБИННЫЙ ЗАЛ · держитесь подальше от воды')),
        sign(-8, 12, 55.5, L('HALL BREAKER ⚡', 'РУБИЛЬНИК ЗАЛА ⚡')),
      ],
      enemies: [
        { type: 'sentry', model: 'jelly', p: [-4, 11.8, 9], path: [[-4, 11.8, 7], [4, 11.8, 15]], speed: 1.0, range: 10, fov: 70 },
        { type: 'sentry', model: 'jelly', p: [4, 11.8, 7], path: [[4, 11.8, 7], [-4, 11.8, 15]], speed: 0.9, range: 10, fov: 70 },
        { type: 'sentry', model: 'jelly', p: [0, 13.9, 40], path: [[-7, 13.9, 40], [7, 13.9, 40]], speed: 1.4, range: 9, fov: 60 },
      ],
      tips: [
        tip(0, 0, 8, 4, L('A dry flood tower. Vera: zap the valve node on the pillar — the water rises one stage.', 'Сухая шлюзовая башня. Вера: ударь разрядом по узлу-вентилю на колонне — вода поднимется на ступень.')),
        tip(6, 2.5, 9.6, 3, L('Pix: the duct opens just above the first stage. The second valve is at its end.', 'Пикс: лаз открывается прямо над первой ступенью. В его конце — второй вентиль.')),
        tip(-5.8, 5.9, 8.7, 3, L('The rusted seal of the third valve is in the wall here. Brick: jump and pound next to it.', 'Ржавая заглушка третьего вентиля — в стене тут. Брик: прыжок — и удар рядом с ней.')),
        tip(0, 9.6, 26, 3.5, L('The hall floods with live water when you reach the gantry stairs. Run up and throw the breaker — then the others can swim across.', 'Когда дойдёшь до лестницы на мостик, зал зальёт вода под током. Беги наверх и опусти рубильник — тогда остальные переплывут.')),
        tip(-6, 12, 57, 2.5, L('Hall breaker: power off — the flooded hall is safe to swim.', 'Рубильник зала: ток выключен — по затопленному залу можно плыть.')),
      ],
    },
    solve: [
      ['go', 'all', 'tower'],
      ['deny', 'pix', 'exit'], ['deny', 'vera', 'exit'],
      ['zap', 'v1'],
      ['go', 'pix', [12.5, 2.6, 9.4]],
      ['hit', 'pix', 'v2'],
      ['go', 'brick', [-5.8, 5.9, 10.3]],
      ['pound', 'seal'],
      ['go', 'all', 'exit'],
      ['set', 'flood'],
      ['hit', 'vera', 'hall'],
      ['go', 'all', 'portal'],
    ],
  };
}


// ---------- 28 · THE LAST TRAIN (boss) ----------
// The Roundhouse: a square hall round a turntable where the Conductor circles in its locomotive shell.
// 1 · Brick on the heavy plate, Pix on the light one → zap ×3. 2 · it floods the hall (everyone swims): Vera lights
// the three signal lamps → zap ×3. 3 · the water drains and armoured crabs swarm: Brick pounds them → zap ×3.
function lastTrain() {
  const blocks = [
    span(-4, -4, 4, 18, -6, 0, ST),                                         // the approach tunnel
    span(-4.6, -4.6, 4.6, -4, -6, 6, ST), span(-4.6, -4, -4, 18, 0, 6, ST), ...wall('z', -4, 18, 4.3, 0.6, 0, 6, ST, [[2.5, 9.5, 0, 6]]),
    ...[2, 8, 14].map((z) => span(-4, z - 0.3, 4, z + 0.3, 5.4, 6, IR)),   // tunnel ribs
    span(4.6, 1, 14.2, 11, -6, 0, ST),                                      // the signal room (a puzzle)
    span(14.2, 0.4, 14.8, 11.6, -6, 6, ST), span(4.6, 0.4, 14.2, 1, 0, 6, ST), span(4.6, 11, 14.2, 11.6, 0, 6, ST),
    // the roundhouse
    span(-17, 18, 17, 52, -6, 0, ST),
    span(-17.6, 18, -17, 52.6, -6, 7, ST), span(17, 18, 17.6, 52.6, -6, 7, ST),
    span(-17, 17.4, -4.6, 18, 0, 7, ST), span(4.6, 17.4, 17, 18, 0, 7, ST),
    span(-17, 52, -3, 52.6, 0, 7, ST), span(3, 52, 17, 52.6, 0, 7, ST),
    post(0, 35, 8, 0, 0.3, IR),                                             // the turntable
    ...[-1, 1].map((sd) => span(-16.5, 35 + sd * 0.8 - 0.06, -4, 35 + sd * 0.8 + 0.06, 0, 0.03, TEAL)),
    ...[-1, 1].map((sd) => span(4, 35 + sd * 0.8 - 0.06, 16.5, 35 + sd * 0.8 + 0.06, 0, 0.03, TEAL)),
    post(-7, 26, 1.6, 0, 2.6, ST), post(7, 26, 1.6, 0, 2.6, ST), post(-7, 44, 1.6, 0, 2.6, ST), post(7, 44, 1.6, 0, 2.6, ST),   // cover
    post(-14, 24, 1, 0, 3.2, IR), post(14, 24, 1, 0, 3.2, IR), post(0, 49.5, 1, 0, 3.2, IR),      // the signal lamps
    // the portal bay
    span(-3, 52, 3, 62, -6, 0, ST), span(-3.6, 52.6, -3, 62, 0, 6, ST), span(3, 52.6, 3.6, 62, 0, 6, ST), span(-3.6, 62, 3.6, 62.6, -6, 7, ST),
    post(-2.4, 61.4, 0.5, 0, 5, SODIUM), post(2.4, 61.4, 0.5, 0, 5, SODIUM),
  ];
  return {
    name: L('The Last Train', 'Последний поезд'),
    blurb: L('The Conductor’s roundhouse', 'Депо Диспетчера'),
    title: L('The Last Train', 'Последний поезд'),
    say: L('There it is — the Conductor. And the gold shard is its headlamp.', 'Вот он — Диспетчер. А золотой осколок у него вместо фары.'),
    intro: L('Under the old turntable of the Roundhouse waits the Conductor: the metro’s control mind, sealed in a locomotive shell, with the Magpie’s gold shard burning in its headlamp. It has been running the ghost trains on stolen light for a month, getting ready for the Last Train — the one that leaves at midnight for “the end of the line”. It does not take passengers without tickets.',
      'Под старым поворотным кругом Депо ждёт Диспетчер — управляющий разум метро, запертый в корпусе локомотива. В его фаре горит золотой осколок Сороки. Целый месяц он гонял поезда-призраки на украденном свете и готовил Последний поезд — тот, что в полночь уходит «до конечной». Безбилетников он не возит.'),
    brief: [
      [L('PHASE 1', 'ФАЗА 1'), L('Brick on the heavy plate (west), Pix on the light one (east): its shield drops — zap it three times.', 'Брик на тяжёлую плиту (запад), Пикс на лёгкую (восток): щит падает — трижды ударь разрядом.'), true],
      [L('PHASE 2', 'ФАЗА 2'), L('It floods the hall — everyone swims. Vera lights the three signal lamps, then zap it three times.', 'Он затапливает зал — все плывут. Вера зажигает три сигнальных фонаря, потом трижды бьёт разрядом.'), true],
      [L('PHASE 3', 'ФАЗА 3'), L('The water drains and armoured crabs swarm out: Brick pounds them, then zap it.', 'Вода уходит, и выползают бронированные крабы: Брик их разбивает, потом разряд.'), true],
      [L('MISSION', 'МИССИЯ'), L('Win in under 4:30.', 'Победи быстрее чем за 4:30.'), true],
    ],
    mission: { kind: 'time', t: 270, text: L('win in under 4:30', 'победить быстрее чем за 4:30') },
    lesson: L('every machine follows its schedule. Learn the timetable and you know where it will be.', 'любая машина живёт по расписанию. Выучи расписание — и будешь знать, где она окажется.'),
    story: {
      intro: [
        ['conductor', L('Tickets, please. All aboard the Last Train.', 'Ваши билеты. Посадка на Последний поезд.')],
        ['vera', L('Give the Magpie its shard back.', 'Верни Сороке её осколок.')],
        ['conductor', L('Its shard? This is a lamp, little passenger. The lamp that lights the way to the end of the line.', 'Её осколок? Это фонарь, юный пассажир. Фонарь, что освещает путь до конечной.')],
        ['magpie', L('It’s a SHINY and it’s MINE!', 'Это БЛЕСТЯШКА, и она МОЯ!')],
      ],
      on: {
        'conductor:start': [['echo', L('The plates feed its shield — Brick, Pix!', 'Плиты питают его щит — Брик, Пикс!')]],
        'conductor:1': [['conductor', L('Flood the hall!', 'Затопить зал!')], ['vera', L('The signal lamps — I’ll light them!', 'Сигнальные фонари — беру на себя!')]],
        'conductor:2': [['conductor', L('Crabs! Clear the line!', 'Крабы! Очистить путь!')], ['brick', L('Brick clears lines.', 'Брик очищает пути.')]],
        conductor: [
          ['conductor', L('End of the line… The gold shard is not a lamp. It is a key — to the Observatory in the Glass Desert. The Astronomer asked for it… and for your city’s light.', 'Конечная… Золотой осколок — не фонарь. Это ключ — от Обсерватории в Стеклянной пустыне. Его попросил Астроном… и свет вашего города в придачу.')],
          ['echo', L('Who is the Astronomer?', 'Кто такой Астроном?')],
          ['conductor', L('East. Past the end of the line.', 'На востоке. За конечной.')],
        ],
      },
      outro: [
        ['magpie', L('My shiny! …It’s warm. It has never been warm before.', 'Моя блестяшка! …Она тёплая. Она никогда не была тёплой.')],
        ['vera', L('Then it wants to go somewhere. Let’s find out where.', 'Значит, она хочет куда-то. Давайте узнаем куда.')],
        ['pix', L('East. Desert. Sand in my fur. Great.', 'Восток. Пустыня. Песок в шерсти. Отлично.')],
      ],
    },
    def: {
      theme: 'metro', wind: 0.4,
      heroes: ['vera', 'pix', 'brick'],
      start: { p: [0, 0, 0], yaw: 0 },
      annex: { p: [14.2, 0, 6], side: '-x', inside: true },
      killY: -16,
      par: 270,
      blocks,
      surfaces: [water(-17, 18, 17, 52, -0.6, { tide: 'rh' })],
      tides: [{ id: 'rh', low: -0.6, high: 0.9, when: 'conductor:1', unless: 'conductor:2', rate: 0.5 }],
      items: [
        shard(0, 0 + SH, -3),                     // the tunnel's end
        shard(-3, 0 + SH, 10),                    // in the tunnel
        shard(-16, 0 + SH, 19.5), shard(16, 0 + SH, 19.5), shard(-16, 0 + SH, 50.5), shard(16, 0 + SH, 50.5),   // the corners
        shard(7, 2.6 + SH, 44),                   // on a cover pillar (Pix)
        shard(0, 1.5, 35),                        // the turntable — after the fight
        shard(-2, 0 + SH, 58), shard(2, 0 + SH, 58),
        checkpoint(0, 0, 14, 'gate'),
        checkpoint(-13, 0, 21, 'arena'),
        { type: 'plate', id: 'cp1', p: [-11, 0, 35], heavy: true },
        { type: 'plate', id: 'cp2', p: [11, 0, 35] },
        { type: 'node', id: 'cn1', p: [-14, 3.2, 24], time: 12 },
        { type: 'node', id: 'cn2', p: [14, 3.2, 24], time: 12 },
        { type: 'node', id: 'cn3', p: [0, 3.2, 49.5], time: 12 },
        { type: 'crate', p: [-9, 0.7, 30], tag: 'c1' }, { type: 'crate', p: [9, 0.7, 41], tag: 'c2' },
        { type: 'portal', p: [0, 0, 57.5], when: 'conductor' },
        sign(2.6, 0, 16, L('ROUNDHOUSE · staff only', 'ДЕПО · только для персонала')),
      ],
      enemies: [
        { type: 'boss', kind: 'architect', model: 'conductor', id: 'conductor', name: L('The Conductor', 'Диспетчер'), p: [0, 5.4, 35], floor: 0, wake: 17, reach: 30, phases: [
          { need: 'plates', ids: ['cp1', 'cp2'], window: 7, hits: 3, attacks: ['volley', 'sweep'] },
          { need: 'nodes', ids: ['cn1', 'cn2', 'cn3'], window: 6, hits: 3, attacks: ['volley', 'ring'], rate: 1.1 },
          { need: 'minions', minions: 3, window: 6, hits: 3, attacks: ['volley', 'ring', 'sweep', 'rain'], rate: 1.25 },
        ] },
      ],
      tips: [
        tip(0, 0, 15, 3, L('The Roundhouse. Brick: the heavy plate (west). Pix: the light one (east). Crates make cover — and they float.', 'Депо. Брик — тяжёлая плита (запад). Пикс — лёгкая (восток). Ящики — укрытие, и они плавают.')),
        tip(-13, 0, 24, 3, L('Signal lamps: Vera lights all three — they stay lit for 12 s.', 'Сигнальные фонари: Вера зажигает все три — они горят 12 с.')),
      ],
      powers: [{ kind: 'blaster', p: [-15, 1, 22] }, { kind: 'arc', p: [15, 1, 22] }, { kind: 'ammo', p: [15, 1, 48] }, { kind: 'shield', p: [-15, 1, 48] }],
    },
    solve: [
      ['go', 'all', 'gate'],
      ['go', 'all', 'arena'],
      ['go', 'brick', 'cp1'], ['go', 'pix', 'cp2'],
      ['set', 'conductor:1', 30],
      ['zap', 'cn1'], ['zap', 'cn2'], ['zap', 'cn3'],
      ['set', 'conductor:2', 20],
      ['expire', 'cn1'], ['expire', 'cn2'], ['expire', 'cn3'],
      ['set', 'conductor', 20],
      ['go', 'all', 'portal'],
    ],
  };
}

// =====================================================================================================
// CHAPTER 7 · THE GLASS DESERT (29–32, theme 'dunes') — east, past the end of the line: glass sand under a white sun.
// New: quicksand (Vera and Pix wade, Brick sinks and crosses on floating crates), sandstorms that shove anyone in the
// open (shelter behind walls), sun mirrors that bend a burning sunbeam onto sun locks, glass scarabs and sun kites.
// =====================================================================================================

// ---------- 29 · THE GLASS DESERT ----------
// The end of the line opens onto the desert. A quicksand river, 5 m wide: Vera and Pix wade; Brick sinks — he crosses
// on the three crates floating in it, his stepping stones (the river is far beyond his jump without them).
// Then the storm road: a causeway over the dune pit with ruined walls on the windward side — when the warning comes,
// get into their lee. At the end, the sun temple: a lever turns the sun mirror, the beam lights the sun lock and the
// door opens; the beam then burns across the plaza — go round its far end, or let Brick walk through.
function glassDesert() {
  const D = 0;                                                              // the deck height past the river
  const blocks = [
    span(-8, -4, 8, 10, -6, 0, ST),                                         // the end-of-the-line mesa
    span(-8.6, -4.6, 8.6, -4, -6, 3, ST),                                   // the tunnel mouth behind the start
    span(-3, -4.6, 3, -4, 0, 2.6, RK, '#3a2f24'),
    span(-8, 10, 8, 15, -6, -2.4, RK),                                      // the quicksand river's bed
    span(-8, 15, 8, 24, -6, D, ST),                                         // the far bank
    // steps up out of the sand for the waders (Vera floats 0.9 under its top, Pix 0.7), clear of the crates' lane
    ...[[-8, 1.2], [4, 8]].flatMap(([x0, x1]) => [span(x0, 13.8, x1, 14.4, -6, -0.6, ST), span(x0, 14.4, x1, 15, -6, -0.3, ST)]),
    span(8, 15, 8.6, 24, D, D + 1.2, ST),                                   // a parapet on the lee side
    // the storm road over the dune pit, walls on the windward side (the wind blows towards +x)
    span(-1.6, 24, 1.6, 46, -6, D, ST),
    span(-2.4, 25, -1.6, 29.5, D, 3.2, ST), span(-2.4, 32.5, -1.6, 37, D, 3.2, ST), span(-2.4, 40, -1.6, 44.5, D, 3.2, ST),
    post(-2, 31, 0.6, D, D + 0.5, ST), post(-2, 38.5, 0.6, D, D + 0.5, ST), // low stumps in the gaps: shelter for Pix alone
    // the temple plaza
    span(-10, 46, 10, 66, -6, D, ST),
    span(10, 46, 10.6, 66, D, D + 1.2, ST),                                 // its lee parapet
    span(9.6, 53.6, 10, 58.4, D + 1.2, 4, ST),                              // the stone that stops the beam
    post(-6, 56, 0.4, D, D + 0.2, IR),                                      // the sun lock's stand
    span(-7.4, 55.3, -6.8, 56.7, D, D + 2.4, ST),                           // the stele behind it ends the beam (go round)
    post(-4.5, 51.5, 1.2, D, 2.2, ST),                                      // a broken column
    post(-4, 61, 1, D, 1.4, ST), post(4.5, 49, 1, D, 1, ST),
    // the temple front, its door and the hall
    span(-10, 66, -1.6, 66.6, D, 5.6, ST), span(1.6, 66, 10, 66.6, D, 5.6, ST), span(-1.6, 66, 1.6, 66.6, D + 3.5, 5.6, ST),
    span(-6, 66.6, 6, 80, -6, D, ST),
    span(-6.6, 66.6, -6, 80.6, D, 5.6, ST), span(6, 66.6, 6.6, 80.6, D, 5.6, ST), span(-6, 80, 6, 80.6, D, 5.6, ST),
    post(-4.2, 79.2, 0.6, D, 5, SUN), post(4.2, 79.2, 0.6, D, 5, SUN),
  ];
  return {
    chapter: L('Chapter 7 · The Glass Desert', 'Глава 7 · Стеклянная пустыня'),
    name: L('The Glass Desert', 'Стеклянная пустыня'),
    blurb: L('Wade, shelter, shine', 'Брод, укрытие, луч'),
    title: L('The Glass Desert', 'Стеклянная пустыня'),
    say: L('East, past the end of the line. A whole desert made of glass.', 'На восток, за конец линии. Целая пустыня из стекла.'),
    intro: L('The gold shard grows warmer the further east it goes. Past the end of the old line the tunnels open onto a desert of glass sand under a white sun: quicksand rivers, sudden sandstorms and an old sun temple that opens only to light. On the horizon stand half-buried domes — an observatory.',
      'Чем дальше на восток, тем теплее золотой осколок. За концом старой линии туннели выходят в пустыню из стеклянного песка под белым солнцем: реки зыбучего песка, внезапные бури и старый храм солнца, который открывается только свету. На горизонте — полузасыпанные купола обсерватории.'),
    brief: [
      [L('NEW · QUICKSAND', 'НОВОЕ · ЗЫБУЧИЙ ПЕСОК'), L('Vera and Pix wade through it. Brick sinks — he crosses on crates, which float on sand.', 'Вера и Пикс переходят его вброд. Брик тонет — он переправляется на ящиках: они держатся на песке.'), true],
      [L('NEW · SANDSTORM', 'НОВОЕ · ПЕСЧАНАЯ БУРЯ'), L('Gusts shove everyone in the open — Pix the most, Brick barely. When the warning comes, get behind a wall.', 'Порывы толкают всех на открытом месте — Пикс сильнее всех, Брика почти нет. Когда приходит предупреждение, прячься за стену.'), true],
      [L('NEW · SUN MIRRORS', 'НОВОЕ · СОЛНЕЧНЫЕ ЗЕРКАЛА'), L('A lever turns a mirror and bends the sunbeam onto a sun lock. The beam burns Vera and Pix; Brick walks through it.', 'Рычаг поворачивает зеркало и направляет луч на солнечный замок. Луч обжигает Веру и Пикс, а Брик проходит сквозь него.'), true],
      [L('MISSION', 'МИССИЯ'), L('Hard: nobody falls.', 'Сложно: никто не падает.'), true],
    ],
    mission: { kind: 'nofall', text: L('nobody falls', 'никто не падает') },
    lesson: L('sand moves and stone stays: cross on what floats, wait where the walls are.', 'песок движется, камень стоит: переправляйся на том, что держится, пережидай у стен.'),
    story: {
      intro: [
        ['pix', L('Sand. In. My. Fur. I said this would happen.', 'Песок. В. Шерсти. Я же говорила.')],
        ['echo', L('The shard pulls east — towards those domes on the horizon.', 'Осколок тянет на восток — к тем куполам на горизонте.')],
        ['brick', L('Sand is like water. But worse. Brick sinks in both.', 'Песок — как вода. Только хуже. Брик тонет и там, и там.')],
      ],
      at: [
        { p: [3, 0, 8.5], r: 3, lines: [['brick', L('Boxes float on sand. Brick walks on boxes. Brick is a genius.', 'Ящики держатся на песке. Брик ходит по ящикам. Брик — гений.')]] },
        { p: [0, D, 22], r: 4, lines: [['vera', L('The wind is rising. When it howls, get behind the walls!', 'Ветер крепчает. Как завоет — все за стены!')]] },
      ],
      on: {
        lock: [['echo', L('The sun lock is lit. The temple still remembers the sun.', 'Солнечный замок горит. Храм всё ещё помнит солнце.')]],
      },
      outro: [
        ['astronomer', L('Visitors. And you have brought my key. How very thoughtful.', 'Гости. И вы принесли мой ключ. Как любезно.')],
        ['vera', L('Your key? That shard belongs to the Magpie.', 'Твой ключ? Этот осколок принадлежит Сороке.')],
        ['astronomer', L('Everything that shines belongs to the sky, little robot. Come and see my garden.', 'Всё, что сияет, принадлежит небу, маленький робот. Приходите в мой сад.')],
      ],
    },
    def: {
      theme: 'dunes', wind: 0.6,
      heroes: ['vera', 'pix', 'brick'],
      start: { p: [0, 0, 0], yaw: 0 },
      annex: { p: [-8, 0, 3], side: '-x' },                                // the sail puzzle off the mesa
      killY: -12,
      par: 150,
      blocks,
      surfaces: [water(-8, 10, 8, 15, -0.3, { sand: true })],
      sandstorm: { when: 'storm', first: 3, every: [7, 10], last: 4, push: 2.4, dir: Math.PI / 2, wind: 8 },
      mirrors: {
        y: D + 0.8,                                                         // knee-high: it burns Pix too; jump over it
        sun: { p: [8, D + 0.8, 47.5], dir: [0, 1] },
        list: [{ id: 'm1', p: [8, D, 56] }],
        targets: [{ id: 'lock', p: [-6, D + 0.8, 56], face: Math.PI / 2 }],
      },
      items: [
        shard(-6, 0 + SH, 6),                     // the mesa corner
        shard(-3, 0.3, 12.5),                     // over the quicksand (Vera and Pix wade)
        shard(6, D + SH, 20),                     // the far bank
        shard(0, D + SH, 31),                     // in the first gap of the storm road
        shard(0, D + SH, 38.5),                   // in the second gap
        shard(-2, 3.2 + SH, 34.75),               // on top of the middle wall (Pix)
        shard(9, D + SH, 51),                     // beyond the sunbeam (jump it, or Brick)
        shard(-8.5, D + SH, 63),                  // the plaza's far corner
        shard(4, D + SH, 77),                     // in the temple
        shard(-3, D + SH, 78.5),                  // behind the portal
        checkpoint(0, D, 18, 'dunes'),
        checkpoint(0, D, 49, 'temple'),
        { type: 'crate', p: [3, -0.7, 10.9], tag: 'stone1' }, { type: 'crate', p: [2.2, -0.7, 12.5], tag: 'stone2' }, { type: 'crate', p: [3, -0.7, 14.1], tag: 'stone3' },
        { type: 'trigger', id: 'storm', p: [0, D, 24], r: 4 },
        { type: 'switch', id: 'm1', p: [6.4, D, 57.6] },
        { type: 'door', p: [0, D + 1.75, 66.3], s: [3.2, 3.5, 0.6], when: 'lock', tag: 'sundoor' },
        { type: 'portal', p: [0, D, 74] },
        sign(5, 0, 2, L('THE GLASS DESERT · end of the line', 'СТЕКЛЯННАЯ ПУСТЫНЯ · конец линии')),
        sign(-5, D, 22.5, L('STORM ROAD · keep to the walls', 'ДОРОГА БУРЬ · держись стен')),
        sign(-3, D, 64.5, L('TEMPLE OF THE SUN', 'ХРАМ СОЛНЦА')),
      ],
      enemies: [
        { type: 'crawler', model: 'scarab', p: [-5, D, 19], range: 5 },
        { type: 'sentry', model: 'kite', p: [0, 4.4, 52], path: [[-6, 4.4, 52], [6, 4.4, 52]], speed: 1.2, range: 9, fov: 60 },
        { type: 'crawler', model: 'scarab', p: [5, D, 62], range: 5 },
      ],
      tips: [
        tip(3, 0, 7.5, 3, L('Quicksand! Vera and Pix wade through it. Brick sinks — but crates float on sand: walk him across on them.', 'Зыбучий песок! Вера и Пикс переходят его вброд. Брик тонет — но ящики держатся на песке: переведи его по ним.')),
        tip(0, D, 21.5, 3, L('Storm road: when the sandstorm warning comes, stand right behind a wall. Pix is blown the furthest — but she is small enough to hide behind the low stumps.', 'Дорога бурь: когда придёт предупреждение о буре, встань вплотную за стену. Пикс сносит дальше всех — зато она такая маленькая, что прячется даже за низкими пнями.')),
        tip(5, D, 56.5, 3, L('The mirror’s lever turns the sunbeam onto the sun lock and the temple opens. The beam burns — jump it, go round its end, or let Brick through.', 'Рычаг зеркала поворачивает луч на солнечный замок — и храм открывается. Луч обжигает: перепрыгни его, обойди с конца или пропусти Брика.')),
      ],
    },
    solve: [
      ['go', 'vera', 'dunes'], ['go', 'pix', 'dunes'],
      ['go', 'brick', 'dunes'],
      ['go', 'all', 'temple'],
      ['hit', 'vera', 'm1'],
      ['set', 'lock'],
      ['go', 'all', 'portal'],
    ],
  };
}

// ---------- 30 · THE MIRROR GARDEN ----------
// The Astronomer's heliostat field. A sunbeam runs the whole length of a narrow causeway (it burns Vera and Pix all
// the way along): Brick pushes the crate into it at the mouth, and everyone crosses in its shadow. The first lock
// needs that same beam — so Brick walks back through it and pushes the crate clear, and a lever turns the garden's
// first mirror onto lock A (the gate). In the inner garden a second sun feeds a chain: a lever turns one mirror onto
// the last, and the last turns only for a zap at the node on its tall plinth — Vera's job — onto lock B (the portal).
function mirrorGarden() {
  const Y = 0.8;                                                            // the beams' height: knee-high, jump them
  const blocks = [
    span(-8, -4, 8, 11, -6, 0, ST),                                         // the terrace at the end of the dune road
    span(-8.6, -4.6, 8.6, -4, -6, 3, ST),
    span(-0.8, 11, 0.8, 34, -6, 0, ST),                                     // the narrow causeway (1.6 m) over the dunes
    // the outer garden
    span(-12, 34, 12, 60, -6, 0, ST),
    span(10.2, 39.2, 10.8, 40.8, 0, 2.4, ST),                               // the stele that ends lock A's beam
    post(9.5, 40, 0.4, 0, 0.2, IR),                                         // lock A's stand
    post(-8, 48, 1.2, 0, 1.1, ST), post(7, 52, 1, 0, 1.2, ST),              // low broken columns (nothing to climb the walls from)
    // the gate walls: 6 m high and 3 m past the floor's edges, so nobody climbs over or jumps round their ends
    span(-15, 60, -1.6, 60.6, -6, 6, ST), span(1.6, 60, 15, 60.6, -6, 6, ST), span(-1.6, 60, 1.6, 60.6, 3.5, 6, ST),
    // the inner garden
    span(-12, 60.6, 12, 84, -6, 0, ST),
    span(10.2, 65.2, 10.8, 66.8, 0, 2.4, ST), post(9.5, 66, 0.4, 0, 0.2, IR),  // lock B's stele and stand
    post(-6, 63, 1.4, 0, 3.6, SUN),                                         // the tall plinth of the last mirror's node
    post(-9, 78, 1, 0, 1.6, ST),                                            // a low pedestal (a shard on top)
    span(-15, 84, -1.6, 84.6, -6, 6, ST), span(1.6, 84, 15, 84.6, -6, 6, ST), span(-1.6, 84, 1.6, 84.6, 3.5, 6, ST),
    // the hall of the portal
    span(-5, 84.6, 5, 96, -6, 0, ST),
    span(-5.6, 84.6, -5, 96.6, 0, 4.5, ST), span(5, 84.6, 5.6, 96.6, 0, 4.5, ST), span(-5, 96, 5, 96.6, 0, 4.5, ST),
  ];
  return {
    name: L('The Mirror Garden', 'Сад зеркал'),
    blurb: L('Bend the sun twice', 'Дважды поверни солнце'),
    title: L('The Mirror Garden', 'Сад зеркал'),
    say: L('His garden. Every mirror here answers to the sun.', 'Его сад. Каждое зеркало здесь служит солнцу.'),
    intro: L('Past the temple lies the Astronomer’s garden: a field of mirrors that catch the white sun and pass it from one to the next. Two sun locks guard the way to the observatory, and the beams that feed them burn anything that is not made of stone.',
      'За храмом начинается сад Астронома: поле зеркал, которые ловят белое солнце и передают его друг другу. Дорогу к обсерватории стерегут два солнечных замка, а лучи, что их питают, обжигают всё, что не сделано из камня.'),
    brief: [
      [L('BEAMS', 'ЛУЧИ'), L('A sunbeam burns Vera and Pix; Brick walks through it. A crate in its way blocks it — and a beam can be jumped.', 'Луч обжигает Веру и Пикс, а Брик проходит сквозь него. Ящик на пути луча перекрывает его, а через луч можно перепрыгнуть.'), true],
      [L('NEW · MIRROR CHAINS', 'НОВОЕ · ЦЕПОЧКИ ЗЕРКАЛ'), L('Levers turn mirrors by 90°. The last mirror has no lever — zap the node on its plinth.', 'Рычаги поворачивают зеркала на 90°. У последнего зеркала рычага нет — ударь током по узлу на его постаменте.'), true],
      [L('MISSION', 'МИССИЯ'), L('Hard: clear it in under 3:00.', 'Сложно: пройти быстрее чем за 3:00.'), true],
    ],
    mission: { kind: 'time', sec: 180, text: L('clear it in under 3:00', 'пройти быстрее чем за 3:00') },
    lesson: L('a beam is only dangerous until something stands in its way.', 'луч опасен, только пока у него на пути ничего нет.'),
    story: {
      intro: [
        ['astronomer', L('Welcome to my garden. Every mirror here answers to the sun — and to me.', 'Добро пожаловать в мой сад. Каждое зеркало здесь служит солнцу — и мне.')],
        ['vera', L('Then we will borrow the sun for a while.', 'Значит, мы ненадолго одолжим солнце.')],
        ['pix', L('Can we please not get burnt this time?', 'А можно в этот раз без ожогов?')],
      ],
      at: [
        { p: [3, 0, 7], r: 3, lines: [['brick', L('Sun is hot. Box is not. Box goes in front of sun.', 'Солнце горячее. Ящик — нет. Ящик ставим перед солнцем.')]] },
        { p: [-2, 0, 37], r: 3.5, lines: [['echo', L('The lock wants the same beam we just blocked.', 'Замку нужен тот самый луч, который мы перекрыли.')]] },
      ],
      on: {
        lockA: [['echo', L('Lock A is lit — the garden gate opens.', 'Замок А горит — ворота сада открываются.')]],
        lockB: [['astronomer', L('Clever little robot. The observatory is waiting — and so am I.', 'Умный маленький робот. Обсерватория ждёт — и я тоже.')]],
      },
      outro: [
        ['vera', L('The domes are right ahead.', 'Купола уже совсем рядом.')],
        ['echo', L('The shard is burning hot. He is close.', 'Осколок раскалён. Он близко.')],
      ],
    },
    def: {
      theme: 'dunes', wind: 0.5,
      heroes: ['vera', 'pix', 'brick'],
      start: { p: [0, 0, 0], yaw: 0 },
      annex: { p: [8, 0, 3], side: '+x' },                                 // the beam puzzle off the terrace
      killY: -12,
      par: 150,
      blocks,
      mirrors: {
        y: Y,
        sun: [{ p: [0, Y, 6.5], dir: [0, 1] }, { p: [-11, Y, 74], dir: [1, 0] }],
        list: [
          { id: 'm1', p: [0, 0, 40], start: -1 },                           // the causeway beam → west (dark) / east → lock A
          { id: 'm2', p: [0, 0, 74] },                                      // the second sun → north wall / south → m3
          { id: 'm3', p: [0, 0, 66] },                                      // → west (dark) / east → lock B — zap only
        ],
        targets: [{ id: 'lockA', p: [9.5, Y, 40], face: Math.PI / 2 }, { id: 'lockB', p: [9.5, Y, 66], face: Math.PI / 2 }],
      },
      items: [
        shard(-6, SH, 2),                         // the terrace corner
        shard(6, SH, 9.6),                        // by the crate
        shard(0, SH + 0.2, 22),                   // halfway along the causeway, in the crate's shadow
        shard(-10.5, SH, 35.5),                   // the outer garden's corner
        shard(10.5, SH, 57),
        shard(-9, 1.6 + SH, 78),                  // on the low pedestal
        shard(6, SH, 71),                         // the inner garden
        shard(-10.5, SH, 82.5),
        shard(3, SH, 93),                         // the hall of the portal
        shard(-3, SH, 93),
        checkpoint(-4, 0, 36, 'plaza'),
        checkpoint(-4, 0, 62.5, 'inner'),
        { type: 'crate', p: [3.2, 0.7, 8.3], tag: 'block' },
        { type: 'switch', id: 'm1', p: [3.4, 0, 43] },        // off the straight line from the causeway
        { type: 'switch', id: 'm2', p: [3.4, 0, 77] },
        { type: 'node', id: 'm3', p: [-6, 3.6, 63] },
        { type: 'door', p: [0, 1.75, 60.3], s: [3.2, 3.5, 0.6], when: 'lockA', tag: 'gateA' },
        { type: 'door', p: [0, 1.75, 84.3], s: [3.2, 3.5, 0.6], when: 'lockB', tag: 'gateB' },
        { type: 'portal', p: [0, 0, 91] },
        sign(5, 0, 1, L('THE MIRROR GARDEN', 'САД ЗЕРКАЛ')),
        sign(-4, 0, 61.5, L('THE LAST MIRROR · answers to lightning', 'ПОСЛЕДНЕЕ ЗЕРКАЛО · слушается молнии')),
      ],
      enemies: [
        { type: 'sentry', model: 'kite', p: [0, 4.2, 50], path: [[-8, 4.2, 50], [8, 4.2, 50]], speed: 1.2, range: 9, fov: 60 },
        { type: 'crawler', model: 'scarab', p: [5, 0, 80], range: 5 },
      ],
      tips: [
        tip(3, 0, 6.6, 3, L('The sunbeam runs the whole length of the narrow causeway and burns Vera and Pix. Brick: push the crate into the beam to block it, then cross.', 'Луч идёт вдоль всей узкой дамбы и обжигает Веру и Пикс. Брик: столкни ящик в луч, чтобы его перекрыть, — и переходите.')),
        tip(-2, 0, 37.5, 3, L('Lock A needs that same beam. When everyone is across, Brick walks back, pushes the crate clear and returns through the beam. Then pull the mirror’s lever.', 'Замку А нужен тот же луч. Когда все перейдут, Брик возвращается, отодвигает ящик и идёт обратно сквозь луч. Потом потяни рычаг зеркала.')),
        tip(-3, 0, 64.5, 3, L('A lever turns the garden mirror onto the last one. The last mirror turns only when Vera zaps the node on its tall plinth.', 'Рычаг поворачивает зеркало сада на последнее. Последнее зеркало поворачивается, только когда Вера ударит током по узлу на высоком постаменте.')),
      ],
    },
    solve: [
      ['deny', 'pix', [-6, 3.6, 63]], ['deny', 'vera', [-6, 3.6, 63]],    // nobody climbs the plinth: the node is for a zap
      ['deny', 'pix', 'inner'], ['deny', 'vera', 'inner'],                  // …or gets past gate A before lock A is lit
      ['push', 'block', [0, 8.3]],
      ['go', 'vera', 'plaza'], ['go', 'pix', 'plaza'], ['go', 'brick', 'plaza'],
      ['push', 'block', [3.2, 8.3]],
      ['go', 'brick', 'plaza'],
      ['hit', 'vera', 'm1'],
      ['set', 'lockA'],
      ['go', 'all', 'inner'],
      ['deny', 'pix', 'portal'], ['deny', 'vera', 'portal'],                // …or past gate B before lock B
      ['hit', 'vera', 'm2'],
      ['zap', 'm3'],
      ['set', 'lockB'],
      ['go', 'all', 'portal'],
    ],
  };
}

// Chapter 6, all released: level 25 on 17 December 2026, levels 26–28 on 18 December 2026. Each one passes validate.mjs
// and a scripted run in the browser (_dev/ch6/solve_test.py) that plays every mechanic for real and ends in the portal.
// Chapter 7: level 29 released on 18 December 2026, level 30 on 19 December 2026, each after the same two checks
// (validate.mjs with its deny steps, and the scripted browser run). Levels 31–32 join behind a ?ch7 gate while tested.
const CH7_PREVIEW = typeof location !== 'undefined' && /[?&]ch7(?:[=&]|$)/.test(location.search || '');
export const LEVELS67 = [
  drownedLine(),
  ghostTrains(),
  floodgates(),
  lastTrain(),
  glassDesert(),
  mirrorGarden(),
  ...(CH7_PREVIEW ? [] : []),   // levels 31–32 go here while they are tested
];
