/** Serializable game events ({type, ...}), rule A6. */
const subs = new Set();
export const on = (fn) => { subs.add(fn); return () => subs.delete(fn); };
export const emit = (e) => { for (const fn of subs) fn(e); };
