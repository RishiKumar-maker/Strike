import { connect, makeCode } from '../../net/net.js';
import { hostNet, mirrorSim } from '../../net/netsim.js';
import { createSim } from '../sim.js';
import { defuseRules } from '../rounds.js';
import { createDeathmatch } from './deathmatch.js';
import { TURN } from '../../config.js';

/** ?room=CODE[&host=1]: lobby, then online Deathmatch or Defuse with bots filling empty slots. */
export function createOnline({ scene, camera, data, collider }) {
  const q = new URLSearchParams(location.search), host = q.has('host');
  let name = q.get('name');                                   // remembered, so a reconnect gets the same slot
  try { name ||= localStorage.getItem('sitestrike.name'); } catch { /* storage blocked */ }
  name ||= `Player ${Math.floor(Math.random() * 900) + 100}`;
  try { localStorage.setItem('sitestrike.name', name); } catch { /* storage blocked */ }
  const el = (tag, css, parent, text = '') => { const n = document.createElement(tag); n.style.cssText = css; n.textContent = text; parent.append(n); return n; };
  const panel = el('div', 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);max-height:90%;overflow:auto;z-index:20;background:#1a1f2b;color:#fff;padding:16px;border-radius:10px;font:15px sans-serif;text-align:center;min-width:260px', document.body);
  panel.id = 'lobby';
  const button = (text, act, parent = panel) => el('button', 'margin:4px;padding:8px 12px', parent, text).addEventListener('click', act);
  const say = (text) => { panel.hidden = false; panel.textContent = ''; el('div', '', panel, text); };
  const home = (text) => { say(text); button('Back to menu', () => location.assign(location.pathname)); };

  let t = null, net = null, view = null, hostId = null, ready = false, setup = { mode: 'Deathmatch', difficulty: 'Normal', team: 5 };
  const people = new Map();                                   // host: peer → {name, squad, ready}
  let list = [], lastUpdate = 0, last = { moveX: 0, moveY: 0, yaw: 0, pitch: 0, buttons: 0 };

  function sync() {
    list = [[t.id, name, 0, true], ...[...people].map(([id, p]) => [id, p.name, p.squad, p.ready])];
    t.send(['lobby', list, setup]);
    draw();
  }
  function draw() {
    if (view) return;
    const code = q.get('room'), link = `${location.origin}${location.pathname}?room=${code}`;
    say(`Room ${code} · ${setup.mode} · ${setup.difficulty} bots`);
    for (const [id, who, squad, ok] of list) {
      const row = el('div', 'margin:4px', panel, `${who}${id === t.id ? ' (you)' : ''}${setup.mode === 'Defuse' ? ` · Team ${squad ? 'B' : 'A'}` : ''}${ok ? ' · ready' : ''} `);
      if (host && id !== t.id) {
        button('Team', () => { people.get(id).squad ^= 1; sync(); }, row);
        button('Kick', () => { t.send(['kick'], id); people.delete(id); sync(); }, row);
      }
    }
    const cycle = (key, label, opts) => button(`${label}: ${setup[key]}`, () => { setup[key] = opts[(opts.indexOf(setup[key]) + 1) % opts.length]; sync(); });
    if (host) {
      cycle('mode', 'Mode', ['Deathmatch', 'Defuse']); cycle('difficulty', 'Bots', ['Easy', 'Normal', 'Hard', 'Expert']); cycle('team', 'Team size', [1, 2, 3, 4, 5]);
      el('div', '', panel); button('Start', start);
    } else button(ready ? 'Not ready' : 'Ready', () => { ready = !ready; t.send(['ready', ready], hostId); draw(); });
    button('Share link', () => (navigator.share ? navigator.share({ url: link }) : navigator.clipboard?.writeText(link))?.catch?.(() => {}));
    el('div', 'font-size:12px;opacity:.7', panel, link);
  }
  function play(sim, mode, difficulty) {
    view = createDeathmatch({ scene, camera, data, collider, difficulty, rules: mode === 'Defuse', sim });
    panel.hidden = true;
  }
  function start() {
    const rules = setup.mode === 'Defuse' ? defuseRules({}) : null;
    const sim = createSim({ map: data, collider, difficulty: setup.difficulty, rules, bots: rules ? setup.team * 2 - 1 : 7, seed: Date.now() % 100000 });
    sim.me.name = name;
    net = hostNet(sim, t, setup.mode);
    play(net, setup.mode, setup.difficulty);
    for (const [peer, p] of people) net.join(peer, p.name, p.squad);
  }

  async function join() {
    say(host ? 'Creating room…' : 'Looking for the host…');
    try { t = await connect(q.get('room'), { turn: TURN }); } catch (e) { home(`Could not connect: ${e.message}. Online play needs https.`); return; }
    t.onJoin = (peer) => { if (host) { people.set(peer, { name: 'Joining…', squad: (people.size + 1) % 2, ready: false }); sync(); } };
    t.onLeave = (peer) => {
      if (host) { people.delete(peer); net?.leave(peer); sync(); } else if (peer === hostId) { view = null; net = null; home('The host left.'); }
    };
    t.onMessage = (m, peer) => {
      if (!Array.isArray(m)) return;
      if (host) {
        const p = people.get(peer);
        if (!p) return;
        if (m[0] === 'hello') { p.name = String(m[1]).slice(0, 16); sync(); net?.join(peer, p.name, p.squad); }
        else if (m[0] === 'ready') { p.ready = !!m[1]; sync(); }
        else net?.receive(m, peer);
      } else if (m[0] === 'lobby' && (!hostId || peer === hostId)) {
        if (!hostId) { hostId = peer; t.send(['hello', name], peer); }
        [, list, setup] = m;
        draw();
      } else if (peer !== hostId) return;
      else if (m[0] === 'go') { net = mirrorSim({ map: data, collider, t, host: hostId, info: { ...m[1], mode: m[1].mode === 'Defuse' ? 'defuse' : 'dm' } }); play(net, m[1].mode, setup.difficulty); }
      else if (m[0] === 'kick' || m[0] === 'full') { view = null; net = null; t.leave(); home(m[0] === 'kick' ? 'The host removed you.' : 'The match is full.'); }
      else net?.receive(m);
    };
    if (host) sync();
    window.addEventListener('pagehide', () => t.leave());
  }
  if (q.get('room')) join();
  else {
    say('Join a game');
    const input = el('input', 'padding:8px;margin:6px;text-transform:uppercase', panel);
    input.placeholder = 'Room code';
    button('Join', () => { const code = input.value.trim().toUpperCase(); if (code) location.assign(`?room=${code}`); });
    button('Host instead', () => location.assign(`?room=${makeCode()}&host=1`));
  }

  setInterval(() => {                                          // keep the match running while paused or hidden
    const now = performance.now(), gap = (now - lastUpdate) / 1000;
    if (!view || gap < 0.15) return;
    lastUpdate = now;
    for (let i = 0; i < Math.min(60, Math.round(gap * 60)); i++) view.sim.step(1 / 60, { ...last, moveX: 0, moveY: 0, buttons: 0 });
  }, 50);

  return {
    update(cmd, dt) {
      lastUpdate = performance.now(); last = cmd;
      if (view) view.update(cmd, dt);
      else { camera.position.set(0, 25, 30); camera.rotation.set(-0.7, 0, 0); }
    },
  };
}
