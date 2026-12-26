import { MENU } from '../core/finale.js';
import { save } from '../ui/save.js';
import { MEAL } from '../core/hidden.js';
import { THREE, U, hook } from './shared.js';
import { get, picture } from '../core/net.js';

// Painted tiling surfaces. size = metres covered by one tile.
export const SIZE = { plate: 6, plate_b: 6, plate_dark: 6, guts: 5, deck: 3, deck_calm: 6, trim: 3, trim_long: 12, trim_brass: 6, trim_flesh: 6, gullet: 6, lung: 5, shell: 12, enamel: 6, enamel_b: 6, bone_plain: 6, bronze: 3, painted: 6, bone: 6.5, membrane: 5, crust: 4,
  stomach: 11, gut: 11, corroded: 6, hulk: 6, acid: 8, trim_wreck: 6, stone: 4, planks: 3, salvage: 10, frost: 6, frost_b: 6, ice: 5, snow: 6, trim_ice: 6, ice_tall: 7.5, chitin: 6, softflesh: 4, wire: 9, scales: 3 };
const FALL = { plate: '#7a3a1c', plate_b: '#7a3a1c', plate_dark: '#1d2326', guts: '#17191b', deck: '#4a3a2c', deck_calm: '#775a47', trim: '#8a4a22', trim_long: '#744a33', trim_brass: '#5a4a3b', trim_flesh: '#432d2b', gullet: '#5e3228', lung: '#501919', shell: '#70472f', enamel: '#ae9776', enamel_b: '#ac9573', bone_plain: '#af9876', bronze: '#7a5a2c', painted: '#8a4220', bone: '#b7a98a', membrane: '#3a1216', crust: '#26351a',
  stomach: '#454029', corroded: '#514c45', acid: '#8d6c29', trim_wreck: '#4b4037', stone: '#6b6151', planks: '#6a5644', salvage: '#6a5c4c', frost: '#3b404a', frost_b: '#39424f', ice: '#26485e', snow: '#8a9cb4', trim_ice: '#614e4e', ice_tall: '#26485e', chitin: '#3a1a22', softflesh: '#d6b49a', wire: '#3a4a50', scales: '#a4501e' };
// Whole pictures on 'salvage', to draw once each: [u0, v0, u1, v1, width, height in metres].
export const SALVAGE = { see: [.00098, .50195, .49902, .99805, 10, 5], stay: [.50098, .50195, .99902, .99805, 10, 5], clock: [.00098, .00195, .24902, .49805, 3.4, 3.4], tram: [.25098, .16895, .74902, .49805, 9, 3], name: [.25098, .00195, .49902, .16504, 3.6, 1.2] };
// Cut-outs on 'swallowed', drawn the same way: what the titan ate, seen against the light, windows open.
// The floating ones (piano, horse, angel, buoy, boat, lamp) end at the bottom in their waterline.
export const SWALLOWED = { bus: [.00391, .54492, .72168, .99219, 10.5, 3.27], car: [.72949, .77832, .99609, .99219, 4.6, 1.85], van: [.72949, .52344, .97754, .7666, 4.4, 2.16], piano: [.00391, .1875, .21143, .50977, 1.7, 1.32], horse: [.21924, .1875, .41016, .50977, 1.9, 1.6], angel: [.41797, .1875, .59961, .50977, 1.9, 1.69], buoy: [.60742, .1875, .75732, .50977, 2.2, 2.36], boat: [.76514, .37109, .99609, .50977, 4.2, 1.26], lamp: [.76514, .10156, .89062, .35547, 2.17, 2.2], anchor: [.89844, .11133, .99609, .35547, 2.08, 2.6] };
// Two names for one painting.
const SAME = { gut: 'stomach', hulk: 'corroded' };
// Surfaces that light up by themselves, and how much.
const GLOW = { guts: 3.2, crust: 2.2, lung: 3.2, ice: .7, ice_tall: .7, acid: .6, softflesh: .9 };
// What each level draws, its bosses included (measured, not guessed). It only sets the
// order in which things load; whatever gets drawn asks for itself, listed or not.
const BASE = 'bone bronze deck deck_calm plate plate_dark trim trim_long';
const PLAN = {
  itch: [`${BASE} crust enamel guts painted plate_b shell`, 'sky/sky_storm sky/cloud_1 sky/cloud_2 sky/cloud_3 sky/cloud_4 sky/titan tex/decals'],
  rash: [`${BASE} crust gullet guts membrane painted plate_b shell trim_brass`, 'sky/sky_storm tex/decals'],
  fever: [`${BASE} guts lung membrane`, 'sky/sky_above sky/city'],
  chills: [`${BASE} enamel enamel_b frost frost_b gullet guts ice ice_tall painted plate_b shell snow trim_ice`, 'sky/sky_aurora sky/titan ending/eye'],
  nausea: [`${BASE} acid bone_plain chitin corroded crust enamel enamel_b painted planks salvage softflesh stomach stone swallowed trim_wreck`, 'sky/sky_gut'],
  sepsis: [`${BASE} bone_plain enamel enamel_b gullet guts membrane painted trim_flesh`, 'sky/sky_fever sky/sky_dawn sky/below ending/eye'],
  shock: [`${BASE} bone_plain enamel enamel_b guts membrane painted plate_b shell`, 'sky/sky_dawn sky/sky_storm sky/cloud_1 sky/cloud_2 sky/cloud_3 sky/cloud_4 sky/last_city sky/plain_far sky/plain_near tex/decals'],
  five: [`${BASE} bone_plain guts painted scales wire`, 'sky/sky_tower sky/brittle sky/brittle_near sky/cloud_1 sky/cloud_2 sky/cloud_4 sky/sky_dawn'],
  ending: ['', 'ending/stand ending/plain ending/storm ending/gaze ending/morning ending/claw ending/far ending/fall ending/skull ending/dust_a ending/dust_b ending/hound'],
  dawn: ['', 'ending/morning ending/claw ending/far ending/hound'],   // the title, once he has fallen (view/ending.js)
  menu: ['', 'sky/sky_tower sky/cloud_2 menu/tower menu/stand menu/sea menu/fin menu/dock'],   // and what lies to the right of it (view/pages.js): fetched once the morning is there
};
if (MEAL) PLAN.bite = [`${BASE} bone_plain enamel painted scales softflesh`, 'sky/meal_sea'];   // or everybody would fetch it in the background
const HOME = { hand: 'itch', tenant: 'nausea', hands: 'chills' };   // the test arenas
PLAN.shock[1] += ' ' + PLAN.ending[1];   // it ends in the ending: what's there already stays there
const plan = level => (PLAN[HOME[level] || level] || [BASE, '']).map(s => s.split(' ').filter(Boolean));

// ---- loading ------------------------------------------------------------------
// Every painting also exists at half size (art/*/half, a quarter of the bytes). The title
// waits only for the halves of its own picture (`pending`). After that all files come in
// the background, in the order in which you climb, and are kept as they are: small.
// Only the level that's open is unpacked: off the main thread, already the right way up,
// then one at a time onto the graphics card, and the unpacked copy is thrown away. What
// another level used is let go. A half stands in where the full one hasn't arrived, and a
// surface that is drawn before it's there asks for itself, so nothing can be forgotten.
// A tablet has a fraction of the memory: there the half is all we show. An iPad with a
// keyboard reports a mouse, so its touch points count as well. ?small tries it anywhere.
const ask = new URLSearchParams(globalThis.location?.search || ''), first = ask.get('level') || 'itch', MANUAL = ask.has('manual');
const SMALL = ask.has('small') || !!globalThis.matchMedia?.('(pointer: coarse)').matches || (navigator.maxTouchPoints > 1 && /Mac|iP/.test(navigator.platform));
// He's down and nobody has begun again: then the title is the morning after (the same question as in ui.js).
const FALLEN = !ask.has('level') && save.done && (MENU || !save.climb);
const half = url => url.replace(/^(art\/(?:tex|sky|ending|menu|sprites)\/)/, '$1half/'), best = url => (SMALL && !url.startsWith('art/sprites/') ? half(url) : url);
const FIRST = new Set(FALLEN ? plan('dawn')[1].map(k => `art/${k}.webp`) : ['sprites/rig', ...plan(first)[1], ...plan(first)[0].filter(k => k !== 'guts' && k !== 'membrane').map(k => 'tex/' + k)].map(k => `art/${k}.webp`));
const jobs = new Map(), early = new Map(), waiting = new Set(), files = new Map(), kept = new Set(); let line = [], open = 0, up = false;
export const pending = [];
const rest = ms => new Promise(ok => setTimeout(ok, ms));

// The file, asked for once and kept.
function file(url) {
  if (!files.has(url)) files.set(url, get(url, 'blob').then(b => { kept.add(url); return b; }, () => { files.delete(url); return null; }));
  return files.get(url);
}
// Can this browser unpack a picture upside down, the way the graphics card wants it?
const HOW = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
const flips = (async () => {
  try {
    const c = document.createElement('canvas'); c.width = 1; c.height = 2; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#f00'; g.fillRect(0, 0, 1, 1); g.fillStyle = '#00f'; g.fillRect(0, 1, 1, 1);
    g.drawImage(await createImageBitmap(await new Promise(ok => c.toBlob(ok)), HOW), 0, 0); return g.getImageData(0, 0, 1, 1).data[2] > 200;
  } catch { return false; }
})();
async function unpack(url) {
  const b = await file(url); if (!b) return null;
  if (await flips) try { return await createImageBitmap(b, HOW); } catch { /* the old way, then */ }
  const i = await picture(url); await i?.decode?.().catch(() => {}); return i;
}

// The way to the graphics card is narrow: a few megabytes a frame cost nothing, anything
// more and the game stands still until it's through. So pictures queue up, and a large one
// goes over in strips, into a second texture that takes the first one's place when it's
// whole. Two megabytes every other frame while someone plays or looks at the title, five in
// every frame behind a level card.
let card = null, turn = Promise.resolve(), spent = 0, unpacked = 0;
const hurry = () => card.since > 0, frame = () => new Promise(ok => { const t = setTimeout(ok, 60); requestAnimationFrame(() => { clearTimeout(t); setTimeout(ok); }); });
async function room(mb) {
  if (MANUAL || !card) return;
  if (spent && spent + mb > (hurry() ? 5 : 2)) { await frame(); if (!hurry()) await frame(); spent = 0; }
  spent += mb;
}
const BIT = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
async function put(job, img, n, still = () => true) {
  const t = job.t, w = img.width, h = img.height, mb = w * h / 262144, map = !!globalThis.ImageBitmap && img instanceof ImageBitmap;
  if (!card || !map || mb <= 1 || MANUAL) {
    await room(mb); if (!still()) return false;
    job.own = true; t.dispose(); job.own = false; job.n = n; t.image = img; t.flipY = !map; t.needsUpdate = true; if (card) card.r.initTexture(t);
    return true;
  }
  const { r } = card, gl = r.getContext(), S = r.state, P = r.properties, u = t.clone(), rows = Math.max(64, Math.floor(262144 * (hurry() ? 2 : 1) / w));
  u.source = new THREE.Source(img); u.source.dataReady = false; u.flipY = false; u.needsUpdate = true; r.initTexture(u);   // room for it, nothing in it yet
  const at = P.get(u).__webglTexture, bind = () => { S.activeTexture(gl.TEXTURE0); S.bindTexture(gl.TEXTURE_2D, at); };
  for (let y = 0; y < h; y += rows) {
    const k = Math.min(rows, h - y); await room(w * k / 262144); const strip = await createImageBitmap(img, 0, y, w, k, BIT);
    if (!still() || card?.r !== r) { strip.close(); u.dispose(); return false; }
    bind(); S.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); S.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); S.pixelStorei(gl.UNPACK_ALIGNMENT, 4); S.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, gl.RGBA, gl.UNSIGNED_BYTE, strip); S.unbindTexture(); strip.close();
  }
  bind(); gl.generateMipmap(gl.TEXTURE_2D); S.unbindTexture();
  // Trade places: what three knows about the one now belongs to the other.
  if (!P.get(t).__webglInit) r.initTexture(t);
  const a = P.get(t), b = P.get(u); for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = a[k]; a[k] = b[k]; b[k] = x; }
  const src = t.source, v = t.version; t.source = u.source; t.version = u.version; t.flipY = false; u.source = src; u.version = v; u.dispose(); job.n = n; img.close();
  return true;
}
// n: 1 the half, 2 the best there is. A job let go meanwhile ignores what still arrives.
function bring(job, n) {
  const life = job.life, still = () => life === job.life && n > job.n;
  return (job.on[n] ||= (async () => {
    await file(n === 1 ? half(job.url) : best(job.url)); while (unpacked > 5) await rest(10);   // no more than a few lie unpacked at a time
    if (!still()) return job.n > 0;
    unpacked++; const img = await unpack(n === 1 ? half(job.url) : best(job.url));
    if (img) { await (turn = turn.then(() => still() && put(job, img, n, still)).catch(e => console.warn('art', job.url, e.message))); if (job.n !== n) img.close?.(); }
    unpacked--; if (life !== job.life) return false;
    if (!img && n === 2 && !job.n) { console.warn('missing art', job.url); job.n = 2; }
    if (job.n && waiting.delete(job)) next();
    return !!img;
  })());
}
// Wanted now: by the title, by the level that's opening, or because it's being drawn.
function want(job) {
  job.wanted = true; if (job.n === 2) return Promise.resolve();
  if (!job.n) waiting.add(job);
  if (kept.has(best(job.url)) || best(job.url) === half(job.url)) return bring(job, 2);
  line = [job.url, ...line.filter(u => u !== job.url)];
  return (job.n ? Promise.resolve(true) : bring(job, 1)).then(ok => { next(); return ok || bring(job, 2); });
}
// Four files at a time, once the title is up, and never in the way of one that's waited for.
function next() {
  while (up && !waiting.size && open < 4 && line.length) {
    const url = line.shift(), go = () => { const job = jobs.get(url); if (job?.wanted && job.n < 2) bring(job, 2); };
    if (kept.has(best(url))) { go(); continue; }
    open++; file(best(url)).then(go).finally(() => { open--; next(); });
  }
}
const urls = ks => ks.flatMap(q => ['', '_n', '_r', ...(GLOW[q] || q.startsWith('trim') ? ['_e'] : [])].map(e => `art/tex/${q}${e}.webp`)).filter(u => jobs.has(u));
const blurred = () => { for (const j of jobs.values()) if (j.wanted && j.n < 2) return true; return false; };

// One texture for each file, whoever asks.
export function tex(url, { srgb = true, repeat = true, fall } = {}) {
  if (jobs.has(url)) return jobs.get(url).t;
  const t = new THREE.Texture();
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = fall || 'rgba(0,0,0,0)'; g.fillRect(0, 0, 4, 4); t.image = c; t.needsUpdate = true;
  const job = { url, t, blank: c, n: 0, on: {}, life: 0, wanted: false, own: false }; jobs.set(url, job); JOB.set(t, job);
  // It's on the graphics card now. If that was only the plain colour: ask. If not: done with the unpacked copy.
  t.onUpdate = () => { if (!job.n) want(job); else if (t.image !== c) t.image.close?.(); };
  t.addEventListener('dispose', () => { if (!job.own && job.n) blank(job); });   // someone else threw it out: start over when it's drawn again
  if (early.has(url)) { t.image = early.get(url); t.flipY = !(globalThis.ImageBitmap && t.image instanceof ImageBitmap); t.needsUpdate = true; job.n = 1; early.delete(url); want(job); } else if (FIRST.has(url)) pending.push(want(job));
  return t;
}
// Is a painting there, at least its half? (Its image says nothing: that's let go of once it's on the graphics card.)
// Whoever asks wants it: nothing that isn't drawn yet would come by itself.
const JOB = new WeakMap();   // not in userData: three copies that, and can't copy this
export const there = t => { const j = JOB.get(t); if (j && !j.n) want(j); return !j || j.n > 0; };
function blank(job) { job.life++; job.n = 0; job.on = {}; job.wanted = false; waiting.delete(job); job.t.image = job.blank; job.t.flipY = true; job.t.needsUpdate = true; }
function letGo(job) { if (!job.n && !job.wanted) return; job.own = true; job.t.dispose(); job.own = false; blank(job); }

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
    for (const u of FIRST) if (!jobs.has(u)) pending.push(unpack(half(u)).then(i => { if (!i) return; if (jobs.has(u)) i.close?.(); else early.set(u, i); }));   // the sky, clouds and banners of the first picture
    line = [...new Set([first, ...Object.keys(PLAN)].flatMap(l => { const [ks, more] = plan(l); return [...urls(ks), ...more.map(k => `art/${k}.webp`)]; }).concat([...jobs.keys()]))];
    setTimeout(() => Promise.all(pending).then(() => { up = true; next(); }));
    // Lamps, windows, seams: pure light. Vertex colour carries the hue and power.
    this.m.glow = hook(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    this.m.dark = surface(new THREE.MeshStandardMaterial({ color: '#0d1114', roughness: .7, metalness: .4, vertexColors: true }), false);
  }
  get(k) { return this.m[k] || this.m.plate; }
  // A level opens (view.warm calls this first). Its files jump the queue and are unpacked;
  // what only other levels use is let go.
  hold(r, level, dawn) {
    if (!card) r.domElement.addEventListener('webglcontextrestored', () => { for (const j of jobs.values()) letGo(j); });   // a tablet can come back from sleep with an empty graphics card
    const [ks, more] = plan(level), pics = l => l.map(k => `art/${k}.webp`), mine = new Set([...(dawn ? pics([...plan('dawn')[1], ...plan('menu')[1]]) : []), ...urls(ks), ...pics(more)]);   // in the morning first what he sees, then what lies to the right of it, then the level
    card = { r, since: 0, fresh: true };
    for (const [url, job] of jobs) if (!mine.has(url) && /^art\/(tex\/(?!decals)|sky\/sky_|ending\/|menu\/)/.test(url)) letGo(job);
    line = [...mine, ...line.filter(u => !mine.has(u))];
    for (const u of mine) if (jobs.has(u)) want(jobs.get(u));
    next();
  }
  // What the next level needs, fetched and unpacked while this one still runs, and nothing let go for it.
  ahead(level) { const [ks, more] = plan(level); for (const u of [...urls(ks), ...more.map(k => `art/${k}.webp`)]) if (jobs.has(u)) want(jobs.get(u)); else file(best(u)); }
  // True from the moment a level opens until everything it has drawn is really there, and
  // for up to a second and a half more if that gets the full paintings in before you see it.
  get opening() {
    if (!card?.fresh) return false; card.since ||= performance.now();
    if (waiting.size || (performance.now() - card.since < 1500 && blurred())) return true;
    card.fresh = false; card.since = 0; return false;
  }
  // The same as a promise. sharp: however long the full paintings take (for pictures).
  async opened(sharp) { while (this.opening || (sharp && blurred())) await rest(30); }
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
