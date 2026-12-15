// VERAQIS Play — NEON RIFT: the Hideout and the joint-missions menu (hideout.js).
// HIDEOUT: a small floating island the player builds up (build.js does the building; the base is saved in this
// browser — hideoutData() / saveHideoutData() in build.js for a cloud save). withBuild(Game) adds two buttons to the
// level menu — the Hideout and Joint missions — and runs both through the normal level flow (run → play(api)) with
// their own brief and result screens; level progress (stars, unlocks) is never touched by them.
import { Game, h, sfx, starsEl, veraSays, reducedMotion } from '../core.js';
import { tr } from './i18n.js';
import { hub, loreFound, hideoutData } from './build.js';
import { JOINT, jointByKey, jointLevel, jointProgress } from './joint.js';
import { MATS, MAT_IDS } from './buildcore.js';
import { mats as bankMats } from './economy.js';

const T = (en, ru) => ({ en, ru });
const B = (p, s, m) => ({ p, s, m });

export const HIDEOUT = {
  name: T('The Hideout', 'Убежище'),
  blurb: T('Your own island above the clouds — build it up', 'Твой остров над облаками — отстрой его'),
  title: T('The Hideout', 'Убежище'),
  label: T('Hideout', 'Убежище'),
  say: T('Our own island. Bring back what you salvage in the levels and build whatever you like — the bench has missions for two.', 'Наш собственный остров. Приноси то, что добываешь на уровнях, и строй что хочешь — на верстаке есть миссии для двоих.'),
  brief: [
    [T('BUILD', 'СТРОЙКА'), T('B (or ⚒ on a phone) opens build mode: pick a part and a material, aim, place. Parts need support — from the ground or from each other.', 'B (или ⚒ на телефоне) — режим стройки: выбери деталь и материал, наведи, поставь. Деталям нужна опора — земля или другие детали.'), true],
    [T('MATERIALS', 'МАТЕРИАЛЫ'), T('Scrap, crystal, timber, ice and cable come from the levels: drones, breakables, salvage caches.', 'Лом, кристаллы, брёвна, лёд и кабель добываются на уровнях: дроны, разрушаемое, тайники со снабжением.')],
    [T('TOGETHER', 'ВМЕСТЕ'), T('2P (C): the second player builds too — \' build mode, Right Shift place, / take down, ; turn, ] part, [ material.', '2P (C): второй игрок тоже строит — \' режим стройки, правый Shift ставит, / разбирает, ; поворот, ] деталь, [ материал.')],
  ],
  def: {
    theme: 'sky', heroes: ['vera', 'pix', 'brick'], start: { p: [0, 0, 6], yaw: Math.PI }, killY: -30, par: 9999, wind: 2.2,
    blocks: [
      B([0, -2, 0], [40, 4, 36], 'grass'), B([0, -6.5, 0], [32, 5, 28], 'rock'), B([0, -10, 0], [20, 4, 16], 'rock'),
      B([12, -1.5, -11], [16, 5, 14], 'grass'), B([-14, -1, -12], [8, 6, 8], 'rock'),
      B([0, -1.5, 30], [16, 7, 12], 'grass'), B([0, -6, 30], [10, 4, 8], 'rock'),
      B([-30, 5, 12], [4, 3, 4], 'rock'), B([28, 8, -20], [5, 3, 5], 'rock'), B([24, -2, 34], [3, 2, 3], 'rock'),
    ],
    build: {
      kind: 'hideout', label: T('Hideout', 'Убежище'),
      area: { origin: [0, 0, 0], bounds: { min: [-10, 0, -9], max: [9, 14, 17] } },
      starter: [
        { part: 'floor', cell: [-1, 0, -1] }, { part: 'floor', cell: [0, 0, -1] }, { part: 'floor', cell: [1, 0, -1] },
        { part: 'floor', cell: [-1, 0, -2] }, { part: 'floor', cell: [1, 0, -2] },
        { part: 'bench', cell: [0, 0, -2], rot: 0 },
        { part: 'light', cell: [-1, 0, -1] }, { part: 'light', cell: [1, 0, -1] },
        { part: 'pedestal', cell: [-1, 0, -2] }, { part: 'plant', cell: [1, 0, -2] },
        { part: 'sign', cell: [0, 0, -3], rot: 0 },
        { part: 'wall', cell: [-1, 0, -2], rot: 2 }, { part: 'wall', cell: [1, 0, -2], rot: 2 }, { part: 'window', cell: [-1, 0, -2], rot: 3 }, { part: 'window', cell: [1, 0, -2], rot: 1 },
      ],
    },
  },
};

// the stylesheet for the menu buttons, the inventory's materials and the game (CSP: a link to our own file)
if (typeof document !== 'undefined' && !document.querySelector('link[data-nrb]')) {
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.href = new URL('./build.css', import.meta.url).href; link.dataset.nrb = '1';
  document.head.append(link);
}
const isMine = (i) => i === 'hideout' || (typeof i === 'string' && i.startsWith('joint:'));
const txt = (t) => (t && typeof t === 'object' ? tr(t) : t || '');

export function withBuild(Base) {
  return class BuildGame extends Base {
    constructor(root, cfg) {
      super(root, cfg);
      hub.game = this;
      // the other modules expect a number for the level index: the Hideout is 100, the missions 101…
      const play0 = this.cfg.play;
      this.cfg.play = (api) => {
        if (isMine(api.index)) { api.key = api.index; api.index = api.key === 'hideout' ? 100 : 101 + Math.max(0, JOINT.findIndex((m) => 'joint:' + m.id === api.key)); }
        return play0(api);
      };
    }
    levelOf(i) {
      if (i === 'hideout') return HIDEOUT;
      if (typeof i === 'string' && i.startsWith('joint:')) { const m = jointByKey(i); return m ? jointLevel(m) : HIDEOUT; }
      return super.levelOf(i);
    }
    labelOf(i) {
      if (i === 'hideout') return tr(HIDEOUT.label);
      if (typeof i === 'string' && i.startsWith('joint:')) return tr(T('Joint mission', 'Совместная миссия'));
      return super.labelOf(i);
    }
    menu() {
      super.menu();
      if (this.mode !== 'menu' || this.ecoScreen) return;
      try {
        const have = bankMats();
        const n = MAT_IDS.reduce((a, m) => a + (have[m] || 0), 0);
        const done = Object.values(jointProgress()).filter((p) => p && p.done).length;
        const bar = h('div', { class: 'nrb-menubar' },
          h('button', { class: 'g-btn nrb-menu-btn nrb-menu-btn--hideout', type: 'button', onclick: () => { sfx.click(); this.brief('hideout'); } },
            h('span', { class: 'nrb-menu-ic', 'aria-hidden': 'true' }, '🏗'), h('span', null, h('b', null, tr(HIDEOUT.name)), h('small', null, tr(T(`materials: ${n}`, `материалов: ${n}`))))),
          h('button', { class: 'g-btn nrb-menu-btn nrb-menu-btn--joint', type: 'button', onclick: () => { sfx.click(); this.openJoint(); } },
            h('span', { class: 'nrb-menu-ic', 'aria-hidden': 'true' }, '🤝'), h('span', null, h('b', null, tr(T('Joint missions', 'Совместные миссии'))), h('small', null, tr(T(`for two · ${done}/${JOINT.length} done`, `для двоих · выполнено ${done}/${JOINT.length}`))))));
        const at = this.view.querySelector('.nr-eco-bar') || this.view.querySelector('.lv-head');
        if (at) at.after(bar); else this.view.prepend(bar);
      } catch (err) { console.warn('Neon Rift: build menu', err); }
    }
    openJoint() {
      this.reset('menu');
      this.ecoScreen = null;
      const back = h('button', { class: 'g-btn g-btn--ghost', type: 'button', onclick: () => { sfx.click(); this.menu(); } }, tr(T('← All levels', '← Все уровни')));
      this.view.append(h('div', { class: 'lv-head' }, h('div', null, h('p', { class: 'g-kicker' }, 'Neon Rift'), h('h2', null, tr(T('Joint missions', 'Совместные миссии')))), h('div', { class: 'lv-head-r' }, back)));
      this.view.append(h('p', { class: 'g-dim nrb-joint-note' }, tr(T('Missions built for two: on a keyboard 2P turns on by itself (P2: arrows, Enter, Right Shift; \' for build mode), on a phone switch heroes. Every mission is about building together.',
        'Миссии для двоих: на клавиатуре 2P включается само (P2: стрелки, Enter, правый Shift; \' — режим стройки), на телефоне переключай героев. Каждая миссия — про совместную стройку.'))));
      const grid = h('div', { class: 'lv-grid' });
      const prog = jointProgress();
      JOINT.forEach((m, k) => {
        const p = prog[m.id] || {};
        grid.append(h('button', { class: 'lv lv--joint' + (p.stars === 3 ? ' lv--perfect' : ''), type: 'button', onclick: () => { sfx.click(); this.brief('joint:' + m.id); } },
          h('span', { class: 'lv-num' }, tr(T(`MISSION ${String(k + 1).padStart(2, '0')} · 2P`, `МИССИЯ ${String(k + 1).padStart(2, '0')} · 2P`))),
          h('span', { class: 'lv-name' }, tr(m.name)),
          h('span', { class: 'lv-blurb' }, tr(m.blurb)),
          h('span', { class: 'lv-foot' }, starsEl(p.stars || 0), p.done ? null : h('span', { class: 'lv-best' }, tr(T('first win: ◆ +1', 'первая победа: ◆ +1'))))));
      });
      this.view.append(grid);
      grid.querySelector('.lv')?.focus({ preventScroll: true });
    }
    brief(i) {
      if (!isMine(i)) { super.brief(i); return; }
      Game.prototype.brief.call(this, i);
      try {
        const at = this.view.querySelector('.brief-wrap .brief');
        if (i === 'hideout') {
          const d = hideoutData();
          const n = d && d.layout && Array.isArray(d.layout.parts) ? d.layout.parts.length : 0;
          const have = bankMats();
          const line = h('ul', { class: 'nr-brief-eco' },
            h('li', null, h('span', { class: 'tag' }, '⚒'), h('span', null, tr(T(`Parts standing: ${n} · lore notes found: ${loreFound().length}`, `Деталей построено: ${n} · найдено записок: ${loreFound().length}`)))),
            h('li', null, h('span', { class: 'tag' }, tr(T('BANK', 'КОПИЛКА'))), h('span', null, MAT_IDS.map((m) => `${MATS[m].icon} ${have[m] || 0}`).join('  '))));
          if (at) at.after(line);
        } else {
          const m = jointByKey(i);
          const p = jointProgress()[m.id] || {};
          const line = h('ul', { class: 'nr-brief-eco' }, h('li', { class: p.done ? 'done' : '' }, h('span', { class: 'tag tag--gem' }, '◆'), h('span', null, p.done ? tr(T(`Best: ${p.stars} ★`, `Лучший результат: ${p.stars} ★`)) : tr(T('First win: a diamond, coins and materials', 'Первая победа: алмаз, монеты и материалы')))));
          if (at) at.after(line);
          const back = h('button', { class: 'g-btn g-btn--ghost', type: 'button', onclick: () => { sfx.click(); this.openJoint(); } }, tr(T('← Joint missions', '← Совместные миссии')));
          this.view.querySelector('.brief-wrap .g-actions')?.append(back);
        }
      } catch (err) { console.warn('Neon Rift: build brief', err); }
    }
    result(i, r) {
      if (!isMine(i)) { super.result(i, r); return; }
      this.reset('result');
      const lv = this.levelOf(i);
      const won = !!r.won;
      const buttons = [];
      buttons.push(h('button', { class: 'g-btn g-btn--primary g-btn--big', type: 'button', onclick: () => { sfx.click(); this.run(i); } }, won ? tr(T('↻ Again', '↻ Ещё раз')) : tr(T('↻ Try again', '↻ Попробовать снова'))));
      if (i !== 'hideout') buttons.push(h('button', { class: 'g-btn', type: 'button', onclick: () => { sfx.click(); this.openJoint(); } }, tr(T('Joint missions', 'Совместные миссии'))));
      buttons.push(h('button', { class: 'g-btn', type: 'button', onclick: () => { sfx.click(); this.brief('hideout'); } }, tr(HIDEOUT.name)));
      buttons.push(h('button', { class: 'g-btn g-btn--ghost', type: 'button', onclick: () => this.menu() }, tr(T('All levels', 'Все уровни'))));
      const stats = h('dl', { class: 'res-stats' });
      for (const [k, v] of r.stats || []) stats.append(h('div', null, h('dt', null, k), h('dd', null, v)));
      const score = h('div', { class: 'score' }, String(r.score || 0));
      const lesson = r.lesson || lv.lesson;
      this.view.append(h('div', { class: 'result' + (won ? ' result--won' : ' result--lost') },
        h('p', { class: 'g-kicker' }, `${this.labelOf(i)} · ${txt(lv.name)}`),
        h('h2', null, r.title || (won ? tr(T('Mission complete', 'Миссия выполнена')) : tr(T('Mission failed', 'Миссия провалена')))),
        won ? starsEl(r.stars || 0, 3, true) : null,
        veraSays(r.say || '', won ? 'happy' : 'sad'),
        score, stats,
        lesson ? h('div', { class: 'lesson' }, h('strong', null, tr(T('What this was: ', 'Что это было: '))), txt(lesson)) : null,
        h('div', { class: 'g-actions' }, ...buttons)));
      if (won && !reducedMotion()) for (let s = 0; s < (r.stars || 0); s++) window.setTimeout(() => sfx.tone(784 + s * 196, 0.12, 'triangle', 0.06), 200 + s * 180);
      buttons[0].focus({ preventScroll: true });
      this.say(`${r.title || ''}. ${r.say || ''}`);
    }
  };
}
