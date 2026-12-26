/** Trystero wrapper (WebRTC, Nostr signalling). Needs https or localhost. */
export const makeCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
export async function connect(code, { turn = [] } = {}) {
  const { joinRoom, selfId } = await import('trystero');
  const room = joinRoom({ appId: 'sitestrike-v1', turnConfig: turn }, code);
  const [send, receive] = room.makeAction('m');
  const t = { id: selfId, onMessage: null, onJoin: null, onLeave: null, send: (m, to) => send(m, to), ping: (id) => room.ping(id), leave: () => room.leave() };
  receive((m, id) => t.onMessage?.(m, id));
  room.onPeerJoin((id) => t.onJoin?.(id));
  room.onPeerLeave((id) => t.onLeave?.(id));
  return t;
}
