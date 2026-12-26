// Runs in the page, for tools/lies.mjs. Looks at the finished picture, not at the plans: every pixel's depth gives its place
// in the level, and whatever has a top on the line RIG walks on, wide enough for his feet and with air above it, looks like floor.
// Then the simulation is asked if it is. So nothing gets by that moves in a shader, or that nobody thought of listing.
window.LIES = (() => {
  const T = HB.THREE, V = HB.view, R = V.r, inv = new T.Matrix4(), W = 640, H = 360, far = new Float32Array(W * H * 4), rgb = new Uint8Array(W * H * 4);
  const o = { depthBuffer: false, generateMipmaps: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter }, tD = new T.WebGLRenderTarget(W, H, { ...o, type: T.FloatType }), tC = new T.WebGLRenderTarget(W, H, o);
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), stage = new T.Scene(), eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; stage.add(quad);
  const deep = new T.ShaderMaterial({ uniforms: { d: { value: null } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 v; uniform sampler2D d; void main(){ gl_FragColor = vec4(texture2D(d, v).r, 0., 0., 1.); }', depthTest: false, depthWrite: false });
  // Him, and all that hangs on him: his scarf is drawn beside him, not in him. And no creatures.
  const own = o => { const l = []; for (const v of Object.values(o || {})) { if (v?.isObject3D) l.push(v); else if (v && !v.isObject3D && v.mesh?.isObject3D) l.push(v.mesh); else if (Array.isArray(v)) for (const q of v) if (q?.isObject3D) l.push(q); else if (q?.mesh?.isObject3D) l.push(q.mesh); } return l; };
  const bare = f => { const was = []; for (const x of [...own(V.rig), V.foes?.group].filter(Boolean)) { was.push([x, x.visible]); x.visible = false; } const front = V.post.front; V.post.front = null; f(); V.post.front = front; for (const [x, v] of was) x.visible = v; };
  // The picture as it is now, and where every pixel of it lies.
  function look() { const cam = V.cam.c; bare(() => V.post.render(V.scene, cam)); const P = V.post, r0 = R.getRenderTarget();
    deep.uniforms.d.value = P.main.depthTexture; quad.material = deep; R.setRenderTarget(tD); R.render(stage, eye); R.readRenderTargetPixels(tD, 0, 0, W, H, far);
    quad.material = P.final; R.setRenderTarget(tC); R.render(stage, eye); R.readRenderTargetPixels(tC, 0, 0, W, H, rgb); R.setRenderTarget(r0); cam.updateMatrixWorld(); inv.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); }
  // How far behind the walk line, and in front of it, a thing still looks as if it were on it. Nobody sees four metres of depth.
  const BACK = -4, FORE = 1.7, lum = i => (rgb[i * 4] * .3 + rgb[i * 4 + 1] * .59 + rgb[i * 4 + 2] * .11) / 255;
  // Is there something that carries, there? A floor within reach of his feet, the top of a block, or the inside of one.
  // A plate that has just given way under him (f.off) is on its way down: he saw it go.
  function holds(run, x, y, dx = .3, up = .45, dn = .45) { const K = run.T; for (const f of K.floors) { if (!f.live) { if (f.off !== undefined && x > f.x0 - 1 && x < f.x1 + 1 && y < K.height(f, x) + 1 && y > K.height(f, x) - 6) return true; continue; } const a = f.x0 + f.px - dx, b = f.x1 + f.px + dx; if (x < a || x > b) continue; const h = K.height(f, x); if (h > y - dn && h < y + up) return true; }
    for (const g of K.rungs) if (x > g.x0 - .6 && x < g.x1 + .6 && y > g.y0 - .5 && y < g.y1 + 1) return true;   // a ladder
    for (const b of K.bars) if (x > b.x0 - dx && x < b.x1 + dx && Math.abs(b.y - y) < .7) return true;
    for (const f of K.floors) { if (!f.live || x < f.x0 + f.px || x > f.x1 + f.px) continue; const h = K.height(f, x); if (h > y && h < y + 1.75) return true; }   // tight under a floor: no room for him
    for (const b of K.blocks) { if (!b.live) continue; if (x > b.x0 + b.px - dx && x < b.x1 + b.px + dx && y > b.y0 + b.py - .5 && y < b.y1 + b.py + up) return true; } return false; }
  // Tops in the picture as it is. Returns runs of false floor: where, how long, how bright its edge is and what's behind it.
  function scan(o = {}) { look(); const run = HB.run, P = run.path, all = P.spans, cam = V.cam.c.position, S = [], m = inv.elements; all.forEach((s, k) => { const e = all[k + 1]?.x ?? P.length; if (e > V.cam.x - 46 && s.x < V.cam.x + 46) S.push({ s, a: k ? s.x : -99, b: k < all.length - 1 ? e : e + 99 }); });
    // For every pixel: how far from the eye, and the spot on the line (x, how far off it) it belongs to. NaN: nothing near the line.
    const Z = new Float32Array(W * H), X = new Float32Array(W * H).fill(NaN), Y = new Float32Array(W * H), D = new Float32Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const n = j * W + i, z0 = far[((H - 1 - j) * W + i) * 4]; if (z0 >= .99999) { Z[n] = 1e3; continue; } const x = (i + .5) / W * 2 - 1, y = 1 - (j + .5) / H * 2, z = z0 * 2 - 1, w = m[3] * x + m[7] * y + m[11] * z + m[15], wx = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w, wy = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, wz = (m[2] * x + m[6] * y + m[10] * z + m[14]) / w;
      Z[n] = Math.hypot(wx - cam.x, wy - cam.y, wz - cam.z); let best = 9; for (const { s, a, b } of S) { const p = wx - s.px, q = wz - s.pz, e = s.x + p * s.c - q * s.s, d = p * s.s + q * s.c; if (e < a || e > b || d < BACK || d > FORE) continue; if (Math.abs(d) < best) { best = Math.abs(d); X[n] = e; Y[n] = wy; D[n] = d; } } }
    // Where the sight line through a pixel crosses the walk line: that's where RIG would be, in front of that very thing.
    const cross = (n, x, y, d) => { const s = P.span(x), dc = (cam.x - s.px) * s.s + (cam.z - s.pz) * s.c, ec = (cam.x - s.px) * s.c - (cam.z - s.pz) * s.s + s.x, k = d / (d - dc); return [x + (ec - x) * k, y + (cam.y - y) * k]; };
    const tops = Array.from({ length: W }, () => []); for (let i = 0; i < W; i++) for (let j = 3; j < H; j++) { const n = j * W + i, u = n - W; if (!(X[n] === X[n])) continue; const gone = X[u] !== X[u]; if (!(Z[u] - Z[n] > 1.3 || gone && Z[u] > Z[n])) continue; let free = true; for (let k = 2; k < 22 && j - k >= 0; k++) if (Z[n - k * W] < Z[n] + .9 && X[n - k * W] === X[n - k * W]) { free = false; break; } if (free) tops[i].push({ i, j, x: X[n], y: Y[n], d: D[n], n }); }
    // A floor flush with the wall behind it has no jump at its back. There it's the front edge that tells: upright below, flat above.
    for (let i = 0; i < W; i++) for (let j = H - 5; j > 5; j--) { const n = j * W + i, a = n - 3 * W, b = n + 3 * W; if (!(Math.abs(D[n]) < FORE) || X[a] !== X[a] || Math.abs(Y[a] - Y[n]) > .1 || D[n] - D[a] < .3 || !(X[b] !== X[b] || Z[b] - Z[n] > .5 || Y[n] - Y[b] > .1 && Math.abs(D[b] - D[n]) < .25)) continue;
      let free = true; for (let k = 4; k < 22 && j - k >= 0; k++) if (Z[n - k * W] < Z[n] - .4) { free = false; break; } if (free) tops[i].push({ i, j, x: X[n], y: Y[n], d: D[n], n, lip: true }); j -= 4; }
    for (const t of tops) t.sort((a, b) => !!a.lip - !!b.lip); for (const l of tops) for (let k = l.length - 1; k >= 0; k--) if (Math.abs(l[k].x - run.p.x) < 1.9 && l[k].y > run.p.y + .25 && l[k].y < run.p.y + 3.2 && Math.abs(l[k].d) < 1.2) l.splice(k, 1);   // he himself and his scarf are no floor
    const open = [], got = []; for (let i = 0; i < W; i++) for (const t of tops[i]) { let r = null; for (let k = open.length - 1; k >= 0 && k > open.length - 400; k--) { const q = open[k]; if (!q.p[0].lip === !t.lip && q.i < i && q.i >= i - 2 && Math.abs(q.j - t.j) <= 2 && Math.abs(q.x - t.x) < .5) { r = q; break; } } if (r) { r.i = i; r.j = t.j; r.x = t.x; r.p.push(t); } else { r = { i, j: t.j, x: t.x, p: [t] }; open.push(r); got.push(r); } }
    // What a top looks like: the colour of the ten rows of pixels under it, and how far its edge stands out from what's above and below.
    const px = (i, j) => { const k = ((H - 1 - Math.max(0, Math.min(H - 1, j))) * W + i) * 4; return [rgb[k] / 255, rgb[k + 1] / 255, rgb[k + 2] / 255]; }, L = c => c[0] * .3 + c[1] * .59 + c[2] * .11;
    const mid = a => a.sort((p, q) => p - q)[a.length >> 1], face = ts => { const f = []; for (let r = 0; r < 10; r++) for (let c = 0; c < 3; c++) f.push(mid(ts.map(t => px(t.i, t.j + r)[c]))); return f; };
    const edge = ts => { const up = mid(ts.map(t => L(px(t.i, t.j - 4)))), top = mid(ts.map(t => Math.max(...[-1, 0, 1, 2, 3].map(r => L(px(t.i, t.j + r)))))), low = mid(ts.map(t => L(px(t.i, t.j + 8)))); return { up, top, low }; };
    // Follow the thing down from its top until the depth jumps: how near the walk line does its front come, and how tall is it in the picture?
    const front = t => { let best = t.d, j = t.j; for (; j < H - 1 && j < t.j + 26; j++) { const n = j * W + t.i; if (X[n] !== X[n] || j > t.j && Math.abs(Z[n] - Z[n - W]) > .8) break; if (Math.abs(D[n]) < Math.abs(best)) best = D[n]; } return [best, j - t.j]; };
    // How far the thing's own colour is from what's behind it, just above.
    const clear = ts => { const c = [0, 1, 2].map(k => mid(ts.map(t => (px(t.i, t.j + 2)[k] + px(t.i, t.j + 4)[k] + px(t.i, t.j + 6)[k]) / 3)) - mid(ts.map(t => (px(t.i, t.j - 4)[k] + px(t.i, t.j - 7)[k]) / 2))); return Math.hypot(...c); };
    const body = ts => { const f = ts.map(front); return { near: mid(f.map(q => q[0])), tall: mid(f.map(q => q[1])), clear: clear(ts) }; };
    // SHOCK is one long road. What sticks out of the wall under it nobody can land on: the road lies over it.
    const roofed = (x, y) => !!run.level.road && run.T.floors.some(f => (f.live || f.off !== undefined) && x > f.x0 + f.px && x < f.x1 + f.px && run.T.height(f, x) > y + 1.75 && run.T.height(f, x) < y + 18);
    // Does it go on where a real floor stops? Then nobody doubts it.
    const joins = (x, y) => run.T.floors.some(f => f.live && [[f.x0 + f.px, f.x0], [f.x1 + f.px, f.x1]].some(([e, h]) => Math.abs(e - x) < 2.2 && Math.abs(run.T.height(f, h + f.px) - y) < 1.6));
    const out = []; let seen = 0;
    for (const r of got) { if (r.p.length < 16) continue; seen++; let bad = [], good = []; const real = () => { if (good.length > 15 && LIES.real.length < 2000) LIES.real.push({ lip: !!good[0].lip, f: face(good), ...edge(good), ...body(good) }); good = []; };
      const flush = () => { const n = bad.length; if (n > 15) { const a = bad[0], z = bad[n - 1], len = Math.abs(z.cx - a.cx), rise = Math.abs(z.cy - a.cy); if (len >= .9 && rise < len) out.push({ x0: Math.min(a.cx, z.cx), x1: Math.max(a.cx, z.cx), y: bad[n >> 1].cy, d: mid(bad.map(t => t.d)), len, f: face(bad), ...edge(bad), ...body(bad), joins: joins(a.cx, a.cy) + joins(z.cx, z.cy), roof: bad.filter(t => roofed(t.x, t.y) || roofed(t.cx, t.cy)).length / n, px: [a.i, a.j, bad[n >> 1].i, bad[n >> 1].j, z.i, z.j] }); } bad = []; };
      for (const t of r.p) { [t.cx, t.cy] = cross(t.n, t.x, t.y, t.d); if (holds(run, t.x, t.y) || holds(run, t.cx, t.cy) || run.T.solid(t.cx, t.cy + 1)) { flush(); good.push(t); } else { real(); bad.push(t); } } flush(); real(); }
    if (o.pic && out.length) { const c = LIES.cv ||= Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d'), I = g.createImageData(W, H); for (let j = 0; j < H; j++) I.data.set(rgb.subarray((H - 1 - j) * W * 4, (H - j) * W * 4), j * W * 4); for (let k = 3; k < I.data.length; k += 4) I.data[k] = 255; g.putImageData(I, 0, 0); return { seen, out, pic: c.toDataURL('image/jpeg', .85) }; }
    return { seen, out }; }
  return { scan, look, holds, real: [] };
})();
