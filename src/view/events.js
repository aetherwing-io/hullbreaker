// Any view module can react to a sim event: when('kill', (view, e, run, fx, cam, near) => ...).
export const EVENTS = {};
export const when = (type, fn) => { (EVENTS[type] ||= []).push(fn); };
