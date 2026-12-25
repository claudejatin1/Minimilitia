// Gun picker inside the pause menu: changes the loadout for the next respawn.
import { h, clear } from './dom.js';
import { S, save } from '../core/settings.js';
import { WEAPONS, WEAPON_LIST } from '@shared/combat/weapons.js';

const SLOTS = { primary: 'First gun', secondary: 'Second gun', pistol: 'Pistol' };

export function gunPicker(root, app, slot = 'primary') {
  const L = S.loadout, iconOf = (id, att) => app.hud.icon(id, att, L.skin);
  const choose = (id) => {
    const other = { primary: 'secondary', secondary: 'primary' }[slot];
    if (other && L[other] === id) L[other] = L[slot];
    L[slot] = id; save();
    app.game.conn.send({ t: 'loadout', l: L });
    app.sound.play('swap', { vol: 0.5 });
    const top = list.scrollTop; gunPicker(root, app, slot); root.querySelector('.wl').scrollTop = top;
  };
  const tabs = h('div.lt', null, Object.keys(SLOTS).map((s) => h('button' + (s === slot ? '.on' : ''), { onclick: () => gunPicker(root, app, s) },
    h('small', null, SLOTS[s]), h('img', { src: iconOf(L[s], L.att[L[s]]), alt: '' }), h('b', null, WEAPONS[L[s]].name))));
  const list = h('div.wl', null, WEAPON_LIST.filter((w) => !w.splash && (slot === 'pistol') === (w.slot === 'pistol')).map((w) =>
    h('button.wi' + (w.id === L[slot] ? '.on' : ''), { onclick: () => choose(w.id) }, h('img', { src: iconOf(w.id), alt: '' }), h('span', null, w.name))));
  clear(root).append(h('p.gpnote', null, 'You get these guns the next time you respawn.'), h('div.gprow', null, tabs, list));
}
