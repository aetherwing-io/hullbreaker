export const $ = (s, r = document) => r.querySelector(s);
export const el = (cls, html = '', tag = 'div') => { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return e; };
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Restart a CSS animation that hangs off a class.
export const kick = (e, cls) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); };
export const clock = s => { const t = Math.floor(s * 10) / 10, m = Math.floor(t / 60); return `${m}:${(t - m * 60).toFixed(1).padStart(4, '0')}`; };
export const commas = n => Math.round(n).toLocaleString('en-US');
