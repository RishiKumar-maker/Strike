/** Timed samples {x,y,z,yaw,...}; at(time) interpolates. Used for remote players and host lag compensation. */
export function createTrack(keep = 1) {
  const list = [];
  return {
    push(time, s) { list.push({ ...s, time }); while (list.length > 2 && list[1].time < time - keep) list.shift(); },
    clear() { list.length = 0; },
    at(time) {
      if (!list.length) return null;
      let i = list.length - 1;
      while (i > 0 && list[i - 1].time >= time) i--;
      const b = list[i], a = list[i - 1] || b, k = b.time > a.time ? Math.max(0, Math.min(1, (time - a.time) / (b.time - a.time))) : 1;
      const lerp = (p) => a[p] + (b[p] - a[p]) * k;
      return { ...b, x: lerp('x'), y: lerp('y'), z: lerp('z'), yaw: a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) * k };
    },
  };
}
