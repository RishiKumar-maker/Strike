import { GAME_TITLE } from '../config.js';
import { BUILD } from '../build.js';
import { STATE, onState } from '../core/appstate.js';
import { device } from '../core/device.js';
import { settingsScreens } from './settings.js';

/** Setup choices, kept in memory for now (persistence arrives in P1.4+). */
import { makeCode } from '../net/net.js';
export const spSetup = { mode: 'Defuse', map: 'Main map', teamSize: '5v5', difficulty: 'Normal', rounds: '7', side: 'Random' };
export const hostSetup = { ...spSetup, maxPlayers: '10', botsFill: 'On' };

const OPT = {
  mode: ['Defuse', 'Deathmatch'], map: ['Main map'], teamSize: ['1v1', '2v2', '3v3', '4v4', '5v5'],
  difficulty: ['Easy', 'Normal', 'Hard', 'Expert'], rounds: ['5', '7', '8', '13'], side: ['T', 'CT', 'Random'],
  maxPlayers: ['2', '4', '6', '8', '10'], botsFill: ['On', 'Off'],
};
const LABEL = { mode: 'Mode', map: 'Map', teamSize: 'Team size', difficulty: 'Bot difficulty', rounds: 'Rounds to win',
  side: 'Your side', maxPlayers: 'Max players', botsFill: 'Bots fill slots' };

const btn = (label, o = {}) => ({ t: 'btn', label, ...o });
const choices = (obj, keys) => keys.map((key) => ({ t: 'choice', label: LABEL[key], opts: OPT[key], get: () => obj[key], set: (v) => { obj[key] = v; } }));
const text = (s) => ({ t: 'txt', text: s });

export function initMenu({ engine = '' } = {}) {
  const SCREENS = {
    main: () => ({ title: GAME_TITLE, items: [
      btn('Single Player', { go: 'sp' }), btn('Multiplayer', { go: 'mp' }),
      btn('Practice Range', { run: () => location.assign('?range') }),
      btn('Settings', { go: 'settings' }), btn('About', { go: 'about' })] }),
    sp: () => ({ title: 'Single Player', back: 'main', items: [
      ...choices(spSetup, ['mode', 'map', 'teamSize', 'difficulty', 'rounds', 'side']),
      btn('Start', { primary: true, run: (b, toast) => (spSetup.mode === 'Deathmatch' ? location.assign(`?dm=${spSetup.difficulty}&map=main`) : location.assign(`?defuse=${spSetup.difficulty}&map=main&side=${spSetup.side.toLowerCase()}&rounds=${spSetup.rounds}&team=${spSetup.teamSize[0]}`)) })] }),
    mp: () => ({ title: 'Multiplayer', back: 'main', items: [btn('Host game', { go: 'host' }), btn('Join game', { go: 'join' })] }),
    host: () => ({ title: 'Host game', back: 'mp', items: [
      ...choices(hostSetup, ['maxPlayers', 'botsFill', 'mode', 'map', 'teamSize', 'difficulty', 'rounds', 'side']),
      btn('Create room', { primary: true, run: () => location.assign(`?room=${makeCode()}&host=1`) })] }),
    join: () => ({ title: 'Join game', back: 'mp', items: [
      { t: 'input', label: 'Room code' }, btn('Join', { primary: true, run: (b, toast) => { const code = (document.querySelector('#menu input')?.value || '').trim().toUpperCase(); if (code) location.assign(`?room=${code}`); else toast('Type a room code first'); } })] }),
    ...settingsScreens(),
    about: () => ({ title: 'About', back: 'main', items: [
      text(`${GAME_TITLE} · build ${BUILD}`), text(`A browser FPS prototype${engine ? ' · ' + engine : ''}`),
      text('Character: Soldier by madtrollstudio. Map kit: Low Poly FPS Lite. Weapons: FPS pack.'),
      text('Asset licences and credits are to be completed before release.')] }),
  };

  const root = document.createElement('div');
  root.id = 'menu';
  root.hidden = true;
  const panel = document.createElement('div');
  panel.className = 'panel';
  root.appendChild(panel);
  document.body.appendChild(root);
  const toastEl = document.createElement('div');
  toastEl.id = 'toast';
  document.body.appendChild(toastEl);

  let current = 'main', toastT = 0, navActive = device.primaryInput !== 'touch';
  const lastFocus = {};
  const el = (tag, cls, parent, txt) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt !== undefined) e.textContent = txt;
    if (parent) parent.appendChild(e);
    return e;
  };
  const toast = (msg) => {
    toastEl.textContent = msg; toastEl.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 2200);
  };
  const navs = () => [...panel.querySelectorAll('[data-nav]')];
  function focusIdx(i) {
    const n = navs(); if (!n.length) return;
    const e = n[((i % n.length) + n.length) % n.length];
    e.focus(); if (e.scrollIntoView) e.scrollIntoView({ block: 'nearest' });
  }
  function move(d) {
    navActive = true;
    const n = navs(), i = n.indexOf(document.activeElement);
    focusIdx(i < 0 ? (d > 0 ? 0 : -1) : i + d);
  }
  /** Open a screen; remember which item opened it (Safari does not focus buttons on click, so use the source element). */
  function go(id, src) { lastFocus[current] = Math.max(0, navs().indexOf(src || document.activeElement)); show(id, 0); }
  function back() { const s = SCREENS[current](); if (s.back) show(s.back, lastFocus[s.back] || 0); }

  function render(it) {
    if (it.t === 'txt') return el('p', 'txt', null, it.text);
    if (it.t === 'btn') {
      const b = el('button', 'btn' + (it.primary ? ' primary' : ''), null, it.label);
      b.type = 'button'; b.dataset.nav = '1'; b.dataset.label = it.label;
      b.addEventListener('click', () => {
        if (it.go) go(it.go, b); else if (it.back) back(); else if (it.run) it.run(b, toast); else if (it.soon) toast(it.soon);
      });
      return b;
    }
    if (it.t === 'input') {
      const row = el('div', 'row'); el('span', 'lbl', row, it.label);
      const inp = el('input', 'code', row); inp.dataset.nav = '1';
      inp.maxLength = 4; inp.placeholder = 'ABCD'; inp.autocomplete = 'off'; inp.spellcheck = false;
      inp.setAttribute('autocapitalize', 'characters');
      inp.addEventListener('input', () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z]/g, ''); });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const p = panel.querySelector('.btn.primary'); if (p) p.click(); } });
      return row;
    }
    if (it.t === 'slider') {
      const row = el('div', 'row'); el('span', 'lbl', row, it.label);
      const inp = el('input', 'range', row); inp.type = 'range'; inp.dataset.nav = '1';
      inp.min = it.min; inp.max = it.max; inp.step = it.step; inp.value = it.get();
      const val = el('span', 'val', row, it.fmt(it.get()));
      inp.addEventListener('input', () => { it.set(Number(inp.value)); val.textContent = it.fmt(it.get()); });
      inp._adjust = (d) => { if (d > 0) inp.stepUp(); else inp.stepDown(); inp.dispatchEvent(new Event('input', { bubbles: true })); };
      return row;
    }
    // choice row: ◀ value ▶ (click arrows or value, keys Left/Right/Enter, gamepad D-pad/A)
    const row = el('div', 'row', null); row.tabIndex = 0; row.dataset.nav = '1';
    el('span', 'lbl', row, it.label);
    const fmt = (v) => (it.fmt ? it.fmt(v) : String(v));
    const prev = el('button', 'arrow', row, '◀'), val = el('span', 'val', row, fmt(it.get())), next = el('button', 'arrow', row, '▶');
    prev.type = next.type = 'button'; prev.tabIndex = next.tabIndex = -1;
    const set = (d) => {
      const i = it.opts.indexOf(it.get());
      it.set(it.opts[(i + d + it.opts.length) % it.opts.length]);
      val.textContent = fmt(it.get());
    };
    row._adjust = set; row._activate = () => set(1);
    prev.addEventListener('click', () => { set(-1); row.focus(); });
    next.addEventListener('click', () => { set(1); row.focus(); });
    val.addEventListener('click', () => { set(1); row.focus(); });
    row.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { set(-1); e.preventDefault(); }
      else if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') { set(1); e.preventDefault(); }
    });
    return row;
  }

  function show(id, idx = 0) {
    current = id;
    const s = SCREENS[id]();
    panel.textContent = '';
    el('h1', null, panel, s.title).dataset.title = s.title;
    for (const it of s.items) panel.appendChild(render(it));
    if (s.back) panel.appendChild(render(btn('Back', { back: true })));
    panel.scrollTop = 0;
    if (navActive) focusIdx(idx);
  }

  document.addEventListener('keydown', (e) => {
    if (root.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { move(e.key === 'ArrowDown' ? 1 : -1); e.preventDefault(); }
    else if (e.key === 'Escape' || (e.key === 'Backspace' && e.target.tagName !== 'INPUT')) { navActive = true; back(); e.preventDefault(); }
  });

  // Gamepad: D-pad / left stick move + adjust (with key-repeat), A = activate, B = back.
  const pad = { dir: '', next: 0, rep: false, a: false, b: false };
  function pollPad(now) {
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (const g of list) if (g) { gp = g; break; }
    if (!gp) return;
    const pr = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    const dir = (pr(12) || ay < -0.6) ? 'u' : (pr(13) || ay > 0.6) ? 'd' : (pr(14) || ax < -0.6) ? 'l' : (pr(15) || ax > 0.6) ? 'r' : '';
    if (dir !== pad.dir) { pad.dir = dir; pad.next = now; pad.rep = false; }
    if (dir && now >= pad.next) {
      pad.next = now + (pad.rep ? 120 : 350); pad.rep = true; navActive = true;
      if (dir === 'u') move(-1); else if (dir === 'd') move(1);
      else { const f = document.activeElement; if (f && f._adjust) f._adjust(dir === 'r' ? 1 : -1); }
    }
    const a = pr(0), b = pr(1);
    if (a && !pad.a) { navActive = true; const f = document.activeElement; if (f && f._activate) f._activate(); else if (f && f.click && root.contains(f)) f.click(); else focusIdx(0); }
    if (b && !pad.b) { navActive = true; back(); }
    pad.a = a; pad.b = b;
  }

  onState((next) => { root.hidden = next !== STATE.MENU; if (!root.hidden) show('main'); });
  return { update(now) { if (!root.hidden) pollPad(now); }, toast };
}
