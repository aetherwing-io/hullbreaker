import { THREE, U, hook } from './shared.js';
import { picture, bitmap } from '../core/net.js';

// Painted tiling surfaces. size = metres covered by one tile.
export const SIZE = { plate: 6, plate_b: 6, plate_dark: 6, guts: 5, deck: 3, deck_calm: 6, trim: 3, trim_long: 12, trim_brass: 6, trim_flesh: 6, gullet: 6, lung: 5, shell: 12, enamel: 6, enamel_b: 6, bone_plain: 6, bronze: 3, painted: 6, bone: 6.5, membrane: 5, crust: 4,
  stomach: 11, gut: 11, corroded: 6, hulk: 6, acid: 8, trim_wreck: 6, stone: 4, planks: 3, salvage: 10, frost: 6, frost_b: 6, ice: 5, snow: 6, trim_ice: 6, ice_tall: 7.5, chitin: 6, softflesh: 4 };
const FALL = { plate: '#7a3a1c', plate_b: '#7a3a1c', plate_dark: '#1d2326', guts: '#17191b', deck: '#4a3a2c', deck_calm: '#775a47', trim: '#8a4a22', trim_long: '#744a33', trim_brass: '#5a4a3b', trim_flesh: '#432d2b', gullet: '#5e3228', lung: '#501919', shell: '#70472f', enamel: '#ae9776', enamel_b: '#ac9573', bone_plain: '#af9876', bronze: '#7a5a2c', painted: '#8a4220', bone: '#b7a98a', membrane: '#3a1216', crust: '#26351a',
  stomach: '#454029', corroded: '#514c45', acid: '#8d6c29', trim_wreck: '#4b4037', stone: '#6b6151', planks: '#6a5644', salvage: '#6a5c4c', frost: '#3b404a', frost_b: '#39424f', ice: '#26485e', snow: '#8a9cb4', trim_ice: '#614e4e', ice_tall: '#26485e', chitin: '#3a1a22', softflesh: '#d6b49a' };
// Whole pictures on 'salvage', to draw once each: [u0, v0, u1, v1, width, height in metres].
export const SALVAGE = { see: [.00098, .50195, .49902, .99805, 10, 5], stay: [.50098, .50195, .99902, .99805, 10, 5], clock: [.00098, .00195, .24902, .49805, 3.4, 3.4], tram: [.25098, .16895, .74902, .49805, 9, 3], name: [.25098, .00195, .49902, .16504, 3.6, 1.2] };
// Cut-outs on 'swallowed', drawn the same way: what the titan ate, seen against the light, windows open.
// The floating ones (piano, horse, angel, buoy, boat, lamp) end at the bottom in their waterline.
export const SWALLOWED = { bus: [.00391, .68652, .49219, .99219, 10.5, 3.29], car: [.5, .7959, .74414, .99219, 4.6, 1.85], van: [.75195, .75293, .99609, .99219, 4.4, 2.16], piano: [.00391, .27051, .26172, .6709, 1.7, 1.32], horse: [.26953, .27051, .50684, .6709, 1.9, 1.6], angel: [.51465, .27051, .74023, .6709, 1.9, 1.69], buoy: [.74805, .27051, .93408, .6709, 2.2, 2.37], boat: [.00391, .04395, .35547, .25488, 4.2, 1.26], lamp: [.36328, .00781, .48535, .25488, 2.17, 2.2], anchor: [.49316, .00781, .5918, .25488, 2.08, 2.6] };
// Two names for one painting.
const SAME = { gut: 'stomach', hulk: 'corroded' };
// Surfaces that light up by themselves, and how much.
const GLOW = { guts: 3.2, crust: 2.2, lung: 3.2, ice: .7, ice_tall: .7, acid: .6, softflesh: .9 };
// What each level draws, its bosses included (measured, not guessed). It only sets the
// order in which things load; whatever gets drawn asks for itself, listed or not.
const BASE = 'bone bronze deck deck_calm plate plate_dark trim trim_long';
const PLAN = {
  itch: [`${BASE} crust guts painted plate_b shell`, 'sky/sky_storm sky/cloud_1 sky/cloud_2 sky/cloud_3 sky/cloud_4 ending/stop ending/banner_a ending/banner_b tex/decals'],
  rash: [`${BASE} crust gullet guts membrane painted plate_b shell trim_brass`, 'sky/sky_storm tex/decals'],
  nausea: [`${BASE} acid bone_plain chitin corroded crust enamel enamel_b painted planks salvage softflesh stomach stone swallowed trim_wreck`, 'sky/sky_haze'],
  fever: [`${BASE} guts lung membrane`, 'sky/sky_above sky/city'],
  chills: [`${BASE} frost frost_b guts ice ice_tall painted plate_b shell snow trim_ice`, 'sky/sky_aurora'],
  sepsis: [`${BASE} bone_plain enamel enamel_b guts membrane painted trim_flesh`, 'sky/sky_fever sky/sky_dawn ending/eye'],
  ending: ['', 'ending/stand ending/brow ending/sit ending/rig_sit ending/vista'],
};
const HOME = { hand: 'itch', tenant: 'nausea', hands: 'chills' };   // the test arenas
const plan = level => (PLAN[HOME[level] || level] || [BASE, '']).map(s => s.split(' ').filter(Boolean));

// ---- loading ------------------------------------------------------------------
// Every painting also exists at half size (art/*/half, a quarter of the bytes). The half
// comes first and is good enough to play with; the full one slips in behind it. The title
// waits only for the halves of its own picture (`pending`). A surface that is drawn
// before it's there asks for itself, so nothing can be forgotten. All the rest comes in
// the background, in the order in which you climb.
// A tablet has a fraction of the memory: there the half is all we show, and what a level
// leaves behind is let go. (Same test as the sound; ?small tries it anywhere.)
const SMALL = !!globalThis.matchMedia?.('(pointer: coarse)').matches || /[?&]small\b/.test(globalThis.location?.search || '');
const half = url => url.replace(/^(art\/(?:tex|sky|ending|sprites)\/)/, '$1half/'), best = url => (SMALL && !url.startsWith('art/sprites/') ? half(url) : url);
const here = new URLSearchParams(globalThis.location?.search || '').get('level') || 'itch';
const FIRST = new Set(['sprites/rig', ...plan(here)[1], ...plan(here)[0].filter(k => k !== 'guts' && k !== 'membrane').map(k => 'tex/' + k)].map(k => `art/${k}.webp`));
const jobs = new Map(), early = new Map(), waiting = new Set(), stored = new Set(); let line = [], open = 0, turn = Promise.resolve();
export const pending = [];

// n: 1 the half, 2 the best there is. A job let go meanwhile ignores what still arrives.
function bring(job, n) {
  const life = job.life;
  return (job.on[n] ||= (async () => {
    const img = await ((n === 1 && early.get(job.url)) || bitmap(n === 1 ? half(job.url) : best(job.url))); early.delete(job.url);
    await img?.decode?.().catch(() => {});
    if (img && n > job.n && job.n) await (turn = turn.then(() => new Promise(ok => setTimeout(ok, 70))));   // one at a time: a picture on its way to the graphics card costs a moment
    if (life !== job.life) return false;
    if (img && n > job.n) { job.n = n; job.t.image = img; job.t.dispose(); job.t.needsUpdate = true; }
    if (!img && n === 2 && !job.n) { console.warn('missing art', job.url); job.n = 2; }
    if (job.n && waiting.delete(job)) next();
    return !!img;
  })());
}
// Wanted now: by the title, or because it's being drawn.
function want(job) {
  job.wanted = true; if (job.n) return Promise.resolve();
  waiting.add(job);
  if (best(job.url) === half(job.url)) return bring(job, 2);
  line = [job.url, ...line.filter(u => u !== job.url)];
  return bring(job, 1).then(ok => { next(); return ok || bring(job, 2); });
}
// Four at a time, once the title is up, and never in the way of something that's waited for.
let up = false;
function next() {
  while (up && !waiting.size && open < 4 && line.length) {
    const url = line.shift(), job = jobs.get(url), show = job && (!SMALL || job.wanted); if (job?.n === 2 || (!show && stored.has(url))) continue;
    open++; stored.add(url); (show ? bring(job, 2) : picture(best(url))).finally(() => { open--; next(); });
  }
}
const files = ks => ks.flatMap(q => ['', '_n', '_r', ...(GLOW[q] || q.startsWith('trim') ? ['_e'] : [])].map(e => `art/tex/${q}${e}.webp`)).filter(u => jobs.has(u));

export function tex(url, { srgb = true, repeat = true, fall } = {}) {
  const t = new THREE.Texture();
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = fall || 'rgba(0,0,0,0)'; g.fillRect(0, 0, 4, 4); t.image = c; t.needsUpdate = true;
  const was = jobs.get(url), job = { url, t, blank: c, n: 0, on: {}, life: 0, wanted: false }; jobs.set(url, job);
  if (was?.n) { job.n = was.n; job.wanted = true; t.image = was.t.image; if (was.n < 2) { line.unshift(url); next(); } }   // a second banner, a boss fought again: already here
  t.onUpdate = () => { if (!job.n) want(job); };   // it has just been drawn, and it's only a plain colour
  if (FIRST.has(url) && !job.n) pending.push(want(job));
  return t;
}
function letGo(job) { job.life++; job.n = 0; job.on = {}; job.wanted = false; waiting.delete(job); job.t.image = job.blank; job.t.dispose(); job.t.needsUpdate = true; }

export class Materials {
  constructor() {
    this.m = {};
    for (const k in SIZE) {
      if (SAME[k]) continue;
      const base = `art/tex/${k}`, glow = GLOW[k] || (k.startsWith('trim') ? 3.2 : 0);
      const o = {
        map: tex(`${base}.webp`, { fall: FALL[k] }), normalMap: tex(`${base}_n.webp`, { srgb: false, fall: '#8080ff' }),
        roughnessMap: tex(`${base}_r.webp`, { srgb: false, fall: '#a040ff' }),
        vertexColors: true, roughness: 1, metalness: 1, normalScale: new THREE.Vector2(1.15, 1.15),
      };
      if (glow) { o.emissiveMap = tex(`${base}_e.webp`, { fall: '#000000' }); o.emissive = new THREE.Color(glow, glow, glow); }
      if (k === 'ice_tall') for (const q of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) o[q].repeat.set(3, 1);   // 2.5 m around, 7.5 m up
      const m = new THREE.MeshStandardMaterial(o); m.userData.drift = k === 'stomach'; this.m[k] = surface(m);
    }
    this.m.swallowed = surface(new THREE.MeshStandardMaterial({ map: tex('art/tex/swallowed.webp', { repeat: false, fall: 'rgba(0,0,0,0)' }), alphaTest: .5, side: THREE.DoubleSide, roughness: .9, metalness: 0, vertexColors: true }), false);
    for (const k in SAME) this.m[k] = this.m[SAME[k]];
    for (const u of FIRST) if (!jobs.has(u)) { const p = bitmap(half(u)); early.set(u, p); pending.push(p); }   // the sky, clouds and banners of the first picture
    line = [...new Set([here, ...Object.keys(PLAN)].flatMap(l => { const [ks, more] = plan(l); return [...files(ks), ...more.map(k => `art/${k}.webp`)]; }).concat([...jobs.keys()]))];
    setTimeout(() => Promise.all(pending).then(() => { up = true; next(); }));
    // Lamps, windows, seams: pure light. Vertex colour carries the hue and power.
    this.m.glow = hook(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    this.m.dark = surface(new THREE.MeshStandardMaterial({ color: '#0d1114', roughness: .7, metalness: .4, vertexColors: true }), false);
  }
  get(k) { return this.m[k] || this.m.plate; }
  // A level opens (view.warm calls this first). Its files jump the queue, and the graphics
  // card only holds what it uses; the rest is let go and comes back when it's drawn.
  hold(r, level) {
    const [ks, more] = plan(level), need = new Set(files(ks)), mine = new Set([...need, ...more.map(k => `art/${k}.webp`)]); this.fresh = true;
    line = [...[...mine].filter(u => jobs.get(u)?.n !== 2), ...line.filter(u => !mine.has(u))];
    for (const [url, job] of jobs) if (need.has(url)) r.initTexture(job.t); else if (/^art\/(tex\/(?!decals)|sky\/sky_|ending\/)/.test(url) && !mine.has(url)) SMALL ? letGo(job) : job.t.dispose();
    next();
  }
  // True from the moment a level opens until everything it has drawn is really there.
  get opening() { return !!this.fresh && (waiting.size > 0 || (this.fresh = false)); }
  // The same as a promise. sharp: wait for the full-size paintings too (for pictures).
  async opened(sharp) { while (this.opening || (sharp && [...jobs.values()].some(j => j.wanted && j.n < 2))) await new Promise(r => setTimeout(r, 30)); }
}

// Our maps are packed R rough, G metal, B cavity. Rain gives tops a wet sheen,
// and edges facing the sky pick up a cool rim so shapes separate from the dark.
// Winter costs nothing to paint: RIME.value (0 none, 1 deep) lays frost on every
// surface at once, on whatever faces up, then on edges and joints. A level sets it.
export const RIME = { value: 0 };
export function surface(mat, packed = true) {
  const extra = s => {
    s.uniforms.uRime = RIME; s.fragmentShader = 'uniform float uRime;\n' + s.fragmentShader;
    // Big living walls: slow patches of light and dark, so no two stretches look alike.
    if (mat.userData.drift) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n{ vec3 q = vWorld * .11; float d = sin(q.x * 1.3 + sin(q.y * 1.7 + q.z)) * sin(q.y * 1.1 + sin(q.x * .9 - q.z * 1.4) * 1.3); diffuseColor.rgb *= 1. + .34 * d; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 1., .74), .5 + .5 * sin(q.x * .7 - q.y * 1.9)); }');
    if (packed) {
      s.fragmentShader = s.fragmentShader
        .replace('#include <roughnessmap_fragment>', 'vec3 pk = texture2D(roughnessMap, vRoughnessMapUv).rgb; float roughnessFactor = clamp(pk.r, .16, 1.);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = pk.g * .72; diffuseColor.rgb *= mix(.42, 1.08, pk.b);');
    }
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', `
        { vec3 wn = inverseTransformDirection(normal, viewMatrix); float up = clamp(wn.y, 0., 1.);
          roughnessFactor = mix(roughnessFactor, roughnessFactor * .45, uWet * up); diffuseColor.rgb *= 1. - .25 * uWet * up;
          if (uRime > 0.) {
            vec3 q = vWorld * .9 + vWorld.yzx * .37; float n = sin(q.x) * sin(q.y * 1.3 + 1.) * sin(q.z * 1.1 + 2.) + .5 * sin(q.x * 2.7 + q.z) * sin(q.y * 3.1 + q.x);
            float lie = wn.y * 1.15 + n * .16 + (dot(diffuseColor.rgb, vec3(.33)) - .12) * .9, f = smoothstep(1.02 - uRime * .95, 1.32 - uRime * .8, lie);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .43, .56) * (.9 + .25 * n), f * .94); roughnessFactor = mix(roughnessFactor, .82, f); metalnessFactor *= 1. - f;
          } }
        #include <lights_physical_fragment>`)
      .replace('#include <opaque_fragment>', `
        { vec3 wn = inverseTransformDirection(normal, viewMatrix); float fr = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 4.);
          outgoingLight += uRim * fr * (1. - .8 * clamp(wn.y, 0., 1.)) * .16 * (.3 + diffuseColor.r * 3.); outgoingLight += diffuseColor.rgb * uFever * vec3(.5, .07, .02) * .7; }
        #include <opaque_fragment>`);
    // hook() already replaced opaque_fragment once; keep the air step last.
    const air = 'gl_FragColor.rgb = air(gl_FragColor.rgb, vWorld, length(vWorld - cameraPosition));';
    if (!s.fragmentShader.includes(air)) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + air);
  };
  extra.key = (packed ? 'packed' : 'plain') + (mat.userData.drift ? 'drift' : '');
  return hook(mat, extra);
}
