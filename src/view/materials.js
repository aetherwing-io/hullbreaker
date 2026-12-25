import { THREE, U, hook } from './shared.js';
import { picture } from '../core/net.js';

// Painted tiling surfaces. size = metres covered by one tile.
export const SIZE = { plate: 6, plate_b: 6, plate_dark: 6, guts: 5, deck: 3, deck_calm: 6, trim: 3, trim_long: 12, trim_brass: 6, trim_flesh: 6, gullet: 6, lung: 5, shell: 12, enamel: 6, enamel_b: 6, bone_plain: 6, bronze: 3, painted: 6, bone: 6.5, membrane: 5, crust: 4,
  stomach: 8, gut: 8, corroded: 6, hulk: 6, acid: 8, trim_wreck: 6, stone: 4, planks: 3, salvage: 10, frost: 6, ice: 5, snow: 6, trim_ice: 6, ice_tall: 7.5, chitin: 6, softflesh: 4 };
const FALL = { plate: '#7a3a1c', plate_b: '#7a3a1c', plate_dark: '#1d2326', guts: '#17191b', deck: '#4a3a2c', deck_calm: '#775a47', trim: '#8a4a22', trim_long: '#744a33', trim_brass: '#5a4a3b', trim_flesh: '#432d2b', gullet: '#5e3228', lung: '#501919', shell: '#70472f', enamel: '#ae9776', enamel_b: '#ac9573', bone_plain: '#af9876', bronze: '#7a5a2c', painted: '#8a4220', bone: '#b7a98a', membrane: '#3a1216', crust: '#26351a',
  stomach: '#454029', corroded: '#514c45', acid: '#8d6c29', trim_wreck: '#4b4037', stone: '#6b6151', planks: '#6a5644', salvage: '#6a5c4c', frost: '#535b67', ice: '#26485e', snow: '#8a9cb4', trim_ice: '#614e4e', ice_tall: '#26485e', chitin: '#3a1a22', softflesh: '#d6b49a' };
// Whole pictures on 'salvage', to draw once each: [u0, v0, u1, v1, width, height in metres].
export const SALVAGE = { see: [.00098, .50195, .49902, .99805, 10, 5], stay: [.50098, .50195, .99902, .99805, 10, 5], clock: [.00098, .00195, .24902, .49805, 3.4, 3.4], tram: [.25098, .16895, .74902, .49805, 9, 3], name: [.25098, .00195, .49902, .16504, 3.6, 1.2] };
// Cut-outs on 'swallowed', drawn the same way: what the titan ate, seen against the light, windows open.
export const SWALLOWED = { lighthouse: [.00391, .00391, .33008, .99609, 11.18, 34.0], bus: [.33789, .79004, .99609, .99609, 10.5, 3.29], car: [.33789, .64746, .67334, .78223, 4.6, 1.85], van: [.68115, .62793, .99609, .78223, 4.4, 2.16], angel: [.33789, .41016, .44824, .62012, 1.37, 2.6], piano: [.45605, .41016, .62891, .62012, 1.23, 1.5], horse: [.63672, .41016, .81396, .62012, 1.94, 2.3], lamp: [.33789, .01172, .48633, .40234, 1.75, 4.6], bell: [.49414, .16016, .71777, .40234, 2.22, 2.4], boat: [.49414, .06152, .7251, .15234, 4.2, 1.65], buoy: [.73291, .21289, .83887, .40234, 1.79, 3.2], anchor: [.84668, .21533, .99609, .40234, 2.24, 2.8] };
// Two names for one painting.
const SAME = { gut: 'stomach', hulk: 'corroded' };
// Surfaces that light up by themselves, and how much.
const GLOW = { guts: 3.2, crust: 2.2, lung: 3.2, ice: .7, ice_tall: .7, acid: .6, softflesh: .9 };
// Surfaces that belong to one level. They load right after the first screen, so
// nobody waits for a level they haven't reached.
const ONLY = { nausea: ['stomach', 'corroded', 'acid', 'trim_wreck', 'stone', 'planks', 'salvage', 'swallowed', 'chitin', 'softflesh'], chills: ['frost', 'ice', 'ice_tall', 'snow', 'trim_ice'] };
ONLY.tenant = ONLY.nausea;
// A tablet has a fraction of the memory: there every painting comes at half size,
// a quarter of the memory. (Same test as the sound; ?small tries it anywhere.)
const SMALL = !!globalThis.matchMedia?.('(pointer: coarse)').matches || /[?&]small\b/.test(globalThis.location?.search || '');
const here = new URLSearchParams(globalThis.location?.search || '').get('level');
const LATE = new Set(Object.entries(ONLY).flatMap(([, ks]) => ks).filter(k => !ONLY[here]?.includes(k)));
const loader = new THREE.TextureLoader();
export const pending = [];

export function tex(url, { srgb = true, repeat = true, fall, late = false } = {}) {
  const t = new THREE.Texture();
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (fall) { const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = fall; g.fillRect(0, 0, 4, 4); t.image = c; t.needsUpdate = true; }
  const load = async () => {
    const img = await picture(SMALL ? url.replace(/^(art\/(tex|sky)\/)/, '$1half/') : url);
    if (img) { t.image = img; t.dispose(); t.needsUpdate = true; } else { console.warn('missing art', url); t.missing = true; }
    return !!img;
  };
  if (late) setTimeout(() => Promise.all(pending).then(load)); else pending.push(load());
  return t;
}

export class Materials {
  constructor() {
    this.m = {};
    for (const k in SIZE) {
      if (SAME[k]) continue;
      const base = `art/tex/${k}`, late = LATE.has(k), glow = GLOW[k] || (k.startsWith('trim') ? 3.2 : 0);
      const o = {
        map: tex(`${base}.webp`, { fall: FALL[k], late }), normalMap: tex(`${base}_n.webp`, { srgb: false, fall: '#8080ff', late }),
        roughnessMap: tex(`${base}_r.webp`, { srgb: false, fall: '#a040ff', late }),
        vertexColors: true, roughness: 1, metalness: 1, normalScale: new THREE.Vector2(1.15, 1.15),
      };
      if (glow) { o.emissiveMap = tex(`${base}_e.webp`, { fall: '#000000', late }); o.emissive = new THREE.Color(glow, glow, glow); }
      if (k === 'ice_tall') for (const q of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) o[q].repeat.set(3, 1);   // 2.5 m around, 7.5 m up
      this.m[k] = surface(new THREE.MeshStandardMaterial(o));
    }
    this.m.swallowed = surface(new THREE.MeshStandardMaterial({ map: tex('art/tex/swallowed.webp', { repeat: false, fall: 'rgba(0,0,0,0)', late: LATE.has('swallowed') }), alphaTest: .5, side: THREE.DoubleSide, roughness: .9, metalness: 0, vertexColors: true }), false);
    for (const k in SAME) this.m[k] = this.m[SAME[k]];
    // Lamps, windows, seams: pure light. Vertex colour carries the hue and power.
    this.m.glow = hook(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    this.m.dark = surface(new THREE.MeshStandardMaterial({ color: '#0d1114', roughness: .7, metalness: .4, vertexColors: true }), false);
  }
  get(k) { return this.m[k] || this.m.plate; }
  // Every surface is loaded, but the graphics card only holds what this level, its
  // enemies and its boss use. The rest is let go and comes back when it's drawn.
  hold(r, level) {
    const need = new Set(['plate', 'plate_dark', 'bronze', 'bone', 'crust', 'membrane', 'guts', ...({ itch: ['plate_b', 'deck', 'trim', 'shell', 'painted'], rash: ['painted'], fever: ['deck'], ...ONLY }[level] || [])]);
    for (const [k, m] of Object.entries(this.m)) for (const q of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) if (m[q]?.image) need.has(SAME[k] || k) ? r.initTexture(m[q]) : m[q].dispose();
  }
}

// Our maps are packed R rough, G metal, B cavity. Rain gives tops a wet sheen,
// and edges facing the sky pick up a cool rim so shapes separate from the dark.
// Winter costs nothing to paint: RIME.value (0 none, 1 deep) lays frost on every
// surface at once, on whatever faces up, then on edges and joints. A level sets it.
export const RIME = { value: 0 };
export function surface(mat, packed = true) {
  const extra = s => {
    s.uniforms.uRime = RIME; s.fragmentShader = 'uniform float uRime;\n' + s.fragmentShader;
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
  extra.key = packed ? 'packed' : 'plain';
  return hook(mat, extra);
}
