import { THREE, U, hook } from './shared.js';

// Painted tiling surfaces. size = metres covered by one tile.
export const SIZE = { plate: 6, plate_b: 6, plate_dark: 6, guts: 5, deck: 3, deck_calm: 6, trim: 3, trim_long: 12, trim_brass: 6, trim_flesh: 6, gullet: 6, lung: 5, shell: 12, enamel: 6, enamel_b: 6, bone_plain: 6, bronze: 3, painted: 6, bone: 6.5, membrane: 5, crust: 4 };
const FALL = { plate: '#7a3a1c', plate_b: '#7a3a1c', plate_dark: '#1d2326', guts: '#17191b', deck: '#4a3a2c', deck_calm: '#775a47', trim: '#8a4a22', trim_long: '#744a33', trim_brass: '#5a4a3b', trim_flesh: '#432d2b', gullet: '#5e3228', lung: '#501919', shell: '#70472f', enamel: '#ae9776', enamel_b: '#ac9573', bone_plain: '#af9876', bronze: '#7a5a2c', painted: '#8a4220', bone: '#b7a98a', membrane: '#3a1216', crust: '#26351a' };
const loader = new THREE.TextureLoader();
export const pending = [];

export function tex(url, { srgb = true, repeat = true, fall } = {}) {
  const t = new THREE.Texture();
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (fall) { const c = document.createElement('canvas'); c.width = c.height = 4; const g = c.getContext('2d'); g.fillStyle = fall; g.fillRect(0, 0, 4, 4); t.image = c; t.needsUpdate = true; }
  pending.push(new Promise(done => {
    const img = new Image();
    img.onload = () => { t.image = img; t.dispose(); t.needsUpdate = true; done(true); };
    img.onerror = () => { console.warn('missing art', url); t.missing = true; done(false); };
    img.src = url;
  }));
  return t;
}

export class Materials {
  constructor() {
    this.m = {};
    for (const k in SIZE) {
      const base = `art/tex/${k}`;
      const o = {
        map: tex(`${base}.webp`, { fall: FALL[k] }), normalMap: tex(`${base}_n.webp`, { srgb: false, fall: '#8080ff' }),
        roughnessMap: tex(`${base}_r.webp`, { srgb: false, fall: '#a040ff' }),
        vertexColors: true, roughness: 1, metalness: 1, normalScale: new THREE.Vector2(1.15, 1.15),
      };
      if (['guts', 'crust', 'lung'].includes(k) || k.startsWith('trim')) { o.emissiveMap = tex(`${base}_e.webp`, { fall: '#000000' }); o.emissive = new THREE.Color(k === 'crust' ? 2.2 : 3.2, k === 'crust' ? 2.2 : 3.2, k === 'crust' ? 2.2 : 3.2); }
      this.m[k] = surface(new THREE.MeshStandardMaterial(o));
    }
    // Lamps, windows, seams: pure light. Vertex colour carries the hue and power.
    this.m.glow = hook(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
    this.m.dark = surface(new THREE.MeshStandardMaterial({ color: '#0d1114', roughness: .7, metalness: .4, vertexColors: true }), false);
  }
  get(k) { return this.m[k] || this.m.plate; }
  // Every surface is loaded, but the graphics card only holds what this level, its
  // enemies and its boss use. The rest is let go and comes back when it's drawn.
  hold(r, level) {
    const need = new Set(['plate', 'plate_dark', 'bronze', 'bone', 'crust', 'membrane', 'guts', ...({ itch: ['plate_b', 'deck', 'trim', 'shell', 'painted'], rash: ['painted'], fever: ['deck'] }[level] || [])]);
    for (const [k, m] of Object.entries(this.m)) for (const q of ['map', 'normalMap', 'roughnessMap', 'emissiveMap']) if (m[q]?.image) need.has(k) ? r.initTexture(m[q]) : m[q].dispose();
  }
}

// Our maps are packed R rough, G metal, B cavity. Rain gives tops a wet sheen,
// and edges facing the sky pick up a cool rim so shapes separate from the dark.
export function surface(mat, packed = true) {
  const extra = s => {
    if (packed) {
      s.fragmentShader = s.fragmentShader
        .replace('#include <roughnessmap_fragment>', 'vec3 pk = texture2D(roughnessMap, vRoughnessMapUv).rgb; float roughnessFactor = clamp(pk.r, .16, 1.);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = pk.g * .72; diffuseColor.rgb *= mix(.42, 1.08, pk.b);');
    }
    s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', `
        { vec3 wn = inverseTransformDirection(normal, viewMatrix); float up = clamp(wn.y, 0., 1.);
          roughnessFactor = mix(roughnessFactor, roughnessFactor * .45, uWet * up); diffuseColor.rgb *= 1. - .25 * uWet * up; }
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
