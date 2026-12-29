// Benchmark adapters. Every engine gets the same job, and each may use any of its public fast paths.
// Each adapter returns { frame(t), sync(), end() }.
const V = { three: '0.188.0', babylonjs: '9.40.0', playcanvas: '2.25.0', 'pixi.js': '8.24.0', phaser: '4.3.0' };
export const versions = { ...V, tachyon: '2.0.0' };
export let base = 'https://cdn.jsdelivr.net/npm/'; export const setBase = (b, f) => { base = b; url = f; };
let url = (p, f) => `${base}${p}@${V[p]}/${f}`;
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = () => no(new Error('Could not load ' + src)); document.head.append(s); });
const cache = {}, once = (k, f) => cache[k] ||= f();
const lib = {
  three: () => once('t', () => import(url('three', 'build/three.module.js'))),
  threeGPU: () => once('tg', () => import(url('three', 'build/three.webgpu.js'))),
  babylon: () => once('b', async () => { await script(url('babylonjs', 'babylon.js')); return window.BABYLON; }),
  playcanvas: () => once('pc', () => import(url('playcanvas', 'build/playcanvas.min.mjs'))),
  pixi: () => once('px', async () => { await script(url('pixi.js', 'dist/pixi.min.js')); return window.PIXI; }),
  phaser: () => once('ph', async () => { await script(url('phaser', 'dist/phaser.min.js')); return window.Phaser; }),
  tachyon: () => once('ty', () => import(new URL('./tachyon/dist/tachyon.min.js', import.meta.url))),
  old: () => once('ty0', () => import(new URL('./src/tachyon.js', import.meta.url))),
};
export const setTachyon = u => { lib.tachyon = () => once('ty', () => import(u)); };

// ---- the shared job ----
export const TESTS = {
  still: { n: 10000, name: 'Big still world', what: '{n} separate objects, moving camera' },
  moving: { n: 10000, name: 'Everything moves', what: '{n} separate objects, each moved and turned every frame' },
  crowd: { n: 100000, name: 'Huge crowd', what: '{n} instanced copies, all moving every frame' },
  sprites: { n: 50000, name: '2D sprites', what: '{n} tinted, see-through sprites, all moving and turning' },
};
const COLORS = Array.from({ length: 16 }, (_, k) => [.25 + .7 * Math.abs(Math.sin(k * 1.7)), .25 + .7 * Math.abs(Math.sin(k * 2.3 + 1)), .25 + .7 * Math.abs(Math.sin(k * 3.1 + 2))]);
const hex = c => c.reduce((a, v) => a * 256 + Math.round(v * 255), 0);
const layout = n => { const s = Math.ceil(Math.cbrt(n)), p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = (i % s - s / 2) * 2; p[i * 3 + 1] = ((i / s | 0) % s - s / 2) * 2; p[i * 3 + 2] = ((i / s / s | 0) - s / 2) * 2; } return { p, r: s * 2.4 }; };
const eye = (t, r) => [Math.sin(t * .3) * r, r * .3, Math.cos(t * .3) * r];
const FAR = 2000, SUN = [.5, .8, .3], W = 640, H = 360;
let dot; const disc = () => dot ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill(); g.fillStyle = '#999'; g.fillRect(30, 4, 4, 28); return c; })();
const S2 = i => [(i * 97.3) % W, (i * 57.7) % H]; // sprite homes
const glSync = gl => { const px = new Uint8Array(4); return async () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
const gpuSync = d => () => d.queue.onSubmittedWorkDone();
// yaw + translation written straight into a column-major matrix: the cheapest way to feed a matrix-based engine
const yaw = (m, o, x, y, z, a) => { const c = Math.cos(a), s = Math.sin(a); m[o] = c; m[o + 2] = -s; m[o + 5] = 1; m[o + 8] = s; m[o + 10] = c; m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1; };
const roll = (m, o, x, y, a, k) => { const c = Math.cos(a) * k, s = Math.sin(a) * k; m[o] = c; m[o + 1] = s; m[o + 4] = -s; m[o + 5] = c; m[o + 10] = 1; m[o + 12] = x; m[o + 13] = y; m[o + 15] = 1; };

// ---- Tachyon 0.1, for the before and after ----
async function old(cv, test, n) {
  const T = await lib.old(), e = await T.create(cv, { capacity: test === 'sprites' ? 16 : n, shadows: false, post: false, sky: false }), sync = gpuSync(e.device), end = () => e.destroy();
  if (test === 'sprites') {
    const L = e.sprites(n, disc()); for (let i = 0; i < n; i++) L.add(...S2(i), 12, 12, [...COLORS[i % 16], .8]);
    return { sync, end, frame(t) { const f = L.xf; for (let i = 0, k = 0; i < n; i++, k += 4) { const h = i * 97.3 % W, v = i * 57.7 % H; f[k] = h + Math.sin(t + i) * 20; f[k + 1] = v + Math.cos(t + i) * 20; f[k + 2] = t + i; } L.dirty = true; e.frame(); } };
  }
  const { p, r } = layout(n), G = test === 'crowd' ? [T.shapes.box()] : [T.shapes.box(), T.shapes.sphere(16, 12), T.shapes.cone(16)], ms = G.map(g => e.mesh(g)), mt = COLORS.map(color => e.material({ color, rough: .5 }));
  for (let i = 0; i < n; i++) e.add(ms[i % ms.length], mt[i % 16], p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
  e.camera.fov = 60; e.camera.far = FAR; e.light.dir = SUN; e.light.color = [1, 1, 1];
  return { sync, end, frame(t) {
    e.camera.eye = eye(t, r);
    if (test === 'moving') for (let i = 0; i < n; i++) { e.move(i, p[i * 3], p[i * 3 + 1] + Math.sin(t + i) * .5, p[i * 3 + 2]); e.turnY(i, t + i); }
    if (test === 'crowd') { const f = e.xf; for (let i = 0, k = 0; i < n; i++, k += 8) { const a = t + i; f[k + 1] = p[i * 3 + 1] + Math.sin(a) * .5; f[k + 5] = a - Math.floor(a * .15915494) * 6.283185307; f[k + 7] = 2; } // the GPU turns the angle into a rotation
      e.touch(0, n - 1); }
    e.frame();
  } };
}

// ---- Tachyon ----
// many = the engine's own way to move lots of things: a plain JavaScript function that it runs on the graphics chip
const tachyon = (gpu, many) => async (cv, test, n) => {
  const T = await lib.tachyon(), flat = test === 'sprites', app = globalThis.__app = await T.create(cv, { backend: gpu ? 'webgpu' : 'webgl', pixels: true, start: false, quality: 'high', msaa: 1, shadows: false, post: false, capacity: flat ? 16 : n, ...(flat ? {} : { sky: '#b3bfd9' }) }), sync = () => app.renderer.done(), end = () => app.destroy();
  if (flat) {
    app.sprites(n, disc(), (o, i) => { [o.x, o.y] = S2(i); o.w = o.h = 12; [o.r, o.g, o.b] = COLORS[i % 16]; o.alpha = .8; }).update((o, t) => { o.x = o.home.x + Math.sin(t + o.i) * 20; o.y = o.home.y + Math.cos(t + o.i) * 20; o.angle = t + o.i; });
    return { sync, end, frame() { app.frame(.02); } };
  }
  const { p, r } = layout(n), G = [app.mesh(T.shapes.box()), app.mesh(T.shapes.sphere(16, 12)), app.mesh(T.shapes.cone(16))], rgb = COLORS.map(c => `rgb(${c.map(v => Math.round(v * 255))})`), all = [];
  if (test === 'crowd') app.many(G[0], n, (o, i) => { o.x = p[i * 3]; o.y = p[i * 3 + 1]; o.z = p[i * 3 + 2]; o.color = rgb[i % 16]; }, { rough: .5 }).update((o, t) => { o.y = o.home.y + Math.sin(t + o.i) * .5; o.turnY = t + o.i; });
  else if (many && test === 'moving') G.forEach((g, k) => app.many(g, Math.ceil((n - k) / 3), (o, j) => { const i = j * 3 + k; o.x = p[i * 3]; o.y = p[i * 3 + 1]; o.z = p[i * 3 + 2]; o.color = rgb[i % 16]; o.id = i; }, { rough: .5 }).update((o, t) => { o.y = o.home.y + Math.sin(t + o.id) * .5; o.turnY = t + o.id; }));
  else for (let i = 0; i < n; i++) all.push(app.add(G[i % 3], { x: p[i * 3], y: p[i * 3 + 1], z: p[i * 3 + 2], color: rgb[i % 16], rough: .5 }));
  app.camera.fov = 60; app.camera.far = FAR; app.sun.direction = SUN;
  return { sync, end, frame(t) { app.camera.at(...eye(t, r)).look(0, 0, 0); if (test === 'moving' && !many) for (let i = 0; i < n; i++) { const o = all[i]; o.y = p[i * 3 + 1] + Math.sin(t + i) * .5; o.turnY = t + i; } app.frame(.02); } };
};

// ---- Three.js ----
const three = (gpu, batch) => async (cv, test, n) => {
  const T = await (gpu ? lib.threeGPU() : lib.three()); let R, sync;
  if (gpu) { R = new T.WebGPURenderer({ canvas: cv, antialias: false }); await R.init(); if (!R.backend.isWebGPUBackend) throw new Error('no WebGPU'); sync = gpuSync(R.backend.device); }
  else { R = new T.WebGLRenderer({ canvas: cv, antialias: false }); sync = glSync(R.getContext()); }
  R.setPixelRatio(1); R.setSize(cv.width, cv.height, false); const sc = new T.Scene(), end = () => { R.dispose(); if (!gpu) R.forceContextLoss(); };
  if (test === 'sprites') {
    const cam = new T.OrthographicCamera(0, W, 0, H, -1, 1), tex = new T.CanvasTexture(disc()); const m = new T.InstancedMesh(new T.PlaneGeometry(12, 12), new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: .8, depthTest: false, depthWrite: false, side: T.DoubleSide }), n);
    m.frustumCulled = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); const c = new T.Color(); for (let i = 0; i < n; i++) m.setColorAt(i, c.setRGB(...COLORS[i % 16])); sc.add(m); const f = m.instanceMatrix.array;
    return { sync, end, frame(t) { for (let i = 0; i < n; i++) roll(f, i * 16, i * 97.3 % W + Math.sin(t + i) * 20, i * 57.7 % H + Math.cos(t + i) * 20, t + i, 1); m.instanceMatrix.needsUpdate = true; R.render(sc, cam); } };
  }
  const { p, r } = layout(n), cam = new T.PerspectiveCamera(60, cv.width / cv.height, .1, FAR), sun = new T.DirectionalLight(0xffffff, 3); sun.position.set(...SUN); sc.add(sun, new T.HemisphereLight(0xaaccff, 0x444444, 1));
  let step = () => {};
  if (test === 'crowd') {
    const m = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial({ roughness: .5 }), n); m.frustumCulled = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const c = new T.Color(); for (let i = 0; i < n; i++) m.setColorAt(i, c.setRGB(...COLORS[i % 16])); sc.add(m); const f = m.instanceMatrix.array;
    step = t => { for (let i = 0; i < n; i++) yaw(f, i * 16, p[i * 3], p[i * 3 + 1] + Math.sin(t + i) * .5, p[i * 3 + 2], t + i); m.instanceMatrix.needsUpdate = true; };
  } else if (batch) { // BatchedMesh: one draw list, objects addressed by id
    const G = [new T.BoxGeometry(), new T.SphereGeometry(.5, 16, 12), new T.ConeGeometry(.5, 1, 16)], b = new T.BatchedMesh(n, G.reduce((a, g) => a + g.attributes.position.count, 0), G.reduce((a, g) => a + g.index.count, 0), new T.MeshStandardMaterial({ roughness: .5 }));
    b.sortObjects = false; b.perObjectFrustumCulled = false; b.frustumCulled = false; const g = G.map(x => b.addGeometry(x)), c = new T.Color(), M = new T.Matrix4(), f = M.elements;
    for (let i = 0; i < n; i++) { const id = b.addInstance(g[i % 3]); yaw(f, 0, p[i * 3], p[i * 3 + 1], p[i * 3 + 2], 0); b.setMatrixAt(id, M); b.setColorAt(id, c.setRGB(...COLORS[i % 16])); }
    if (gpu && test === 'still') { const B = new T.BundleGroup(); B.static = true; B.add(b); sc.add(B); } else sc.add(b);
    if (test === 'moving') step = t => { for (let i = 0; i < n; i++) { yaw(f, 0, p[i * 3], p[i * 3 + 1] + Math.sin(t + i) * .5, p[i * 3 + 2], t + i); b.setMatrixAt(i, M); } };
  } else {
    const G = [new T.BoxGeometry(), new T.SphereGeometry(.5, 16, 12), new T.ConeGeometry(.5, 1, 16)], M = COLORS.map(c => new T.MeshStandardMaterial({ color: new T.Color(...c), roughness: .5 }));
    const root = gpu && test === 'still' ? new T.BundleGroup() : new T.Group(), all = []; if (gpu && test === 'still') root.static = true;
    for (let i = 0; i < n; i++) { const m = new T.Mesh(G[i % 3], M[i % 16]); m.position.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); if (test === 'still') { m.updateMatrix(); m.matrixAutoUpdate = false; } all.push(m); root.add(m); }
    sc.add(root); if (test === 'still') { sc.updateMatrixWorld(true); root.traverse(o => { o.matrixWorldAutoUpdate = false; }); }
    else step = t => { for (let i = 0; i < n; i++) { const m = all[i]; m.position.y = p[i * 3 + 1] + Math.sin(t + i) * .5; m.rotation.y = t + i; } };
  }
  return { sync, end, frame(t) { cam.position.set(...eye(t, r)); cam.lookAt(0, 0, 0); step(t); R.render(sc, cam); } };
};

// ---- Babylon.js ----
const babylon = (gpu, batch) => async (cv, test, n) => {
  const B = await lib.babylon(); let E, sync;
  if (gpu) { E = new B.WebGPUEngine(cv, { antialias: false }); await E.initAsync(); sync = gpuSync(E._device); } else { E = new B.Engine(cv, false, { preserveDrawingBuffer: false }); sync = glSync(E._gl); }
  const sc = new B.Scene(E); sc.useRightHandedSystem = true; sc.skipPointerMovePicking = true; sc.autoClearDepthAndStencil = true; sc.detachControl(); const end = () => { sc.dispose(); E.dispose(); };
  const draw = () => { E.beginFrame(); sc.render(); E.endFrame(); };
  if (test === 'sprites') {
    const cam = new B.FreeCamera('c', new B.Vector3(0, 0, 10), sc); cam.setTarget(B.Vector3.Zero()); cam.mode = B.Camera.ORTHOGRAPHIC_CAMERA; cam.orthoLeft = -W / 2; cam.orthoRight = W / 2; cam.orthoTop = H / 2; cam.orthoBottom = -H / 2;
    const m = B.MeshBuilder.CreatePlane('p', { size: 12, sideOrientation: B.Mesh.DOUBLESIDE }, sc), mt = new B.StandardMaterial('m', sc); mt.disableLighting = true; mt.emissiveColor = B.Color3.White(); mt.diffuseTexture = new B.DynamicTexture('d', { width: 64, height: 64 }, sc); mt.diffuseTexture.getContext().drawImage(disc(), 0, 0); mt.diffuseTexture.update(); mt.diffuseTexture.hasAlpha = true; mt.useAlphaFromDiffuseTexture = true; mt.alpha = .8; mt.disableDepthWrite = true; m.material = mt; m.alwaysSelectAsActiveMesh = true;
    const f = new Float32Array(n * 16), c = new Float32Array(n * 4); for (let i = 0; i < n; i++) c.set([...COLORS[i % 16], 1], i * 4); m.thinInstanceSetBuffer('matrix', f, 16, false); m.thinInstanceSetBuffer('color', c, 4, true); await sc.whenReadyAsync(); mt.freeze();
    return { sync, end, frame(t) { for (let i = 0; i < n; i++) roll(f, i * 16, i * 97.3 % W + Math.sin(t + i) * 20 - W / 2, H / 2 - i * 57.7 % H - Math.cos(t + i) * 20, t + i, 1); m.thinInstanceBufferUpdated('matrix'); draw(); } };
  }
  const { p, r } = layout(n), cam = new B.FreeCamera('c', new B.Vector3(0, 0, r), sc), O = B.Vector3.Zero(); cam.fov = Math.PI / 3; cam.minZ = .1; cam.maxZ = FAR; cam.inputs.clear();
  const sun = new B.DirectionalLight('s', new B.Vector3(...SUN).scale(-1), sc); sun.intensity = 3; new B.HemisphericLight('h', B.Vector3.Up(), sc);
  const mat = c => { const m = new B.PBRMaterial('m', sc); m.metallic = 0; m.roughness = .5; m.albedoColor = new B.Color3(...c); return m; };
  let step = () => {}, mats = [], ready = () => {};
  if (test === 'crowd') {
    const m = B.MeshBuilder.CreateBox('b', {}, sc); m.material = mat([1, 1, 1]); mats.push(m.material); m.alwaysSelectAsActiveMesh = true; const f = new Float32Array(n * 16), c = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { c.set([...COLORS[i % 16], 1], i * 4); yaw(f, i * 16, p[i * 3], p[i * 3 + 1], p[i * 3 + 2], 0); } m.thinInstanceSetBuffer('matrix', f, 16, false); m.thinInstanceSetBuffer('color', c, 4, true);
    step = t => { for (let i = 0; i < n; i++) yaw(f, i * 16, p[i * 3], p[i * 3 + 1] + Math.sin(t + i) * .5, p[i * 3 + 2], t + i); m.thinInstanceBufferUpdated('matrix'); };
  } else { // createInstance: separate nodes that the engine batches by itself
    const mk = [() => B.MeshBuilder.CreateBox('b', {}, sc), () => B.MeshBuilder.CreateSphere('s', { segments: 6, diameter: 1 }, sc), () => B.MeshBuilder.CreateCylinder('c', { diameterTop: 0, diameterBottom: 1, height: 1, tessellation: 16 }, sc)], src = {}, all = [], M = COLORS.map(mat); mats = M;
    if (batch) { // thin instances: 48 batches, objects addressed by index
      const L = Array.from({ length: 48 }, () => []); for (let i = 0; i < n; i++) L[i % 48].push(i); const N = new B.Matrix(), f = N._m || N.m;
      const S = L.map((ids, k) => { const m = mk[k % 3](); m.material = M[k % 16]; m.alwaysSelectAsActiveMesh = true; const a = new Float32Array(ids.length * 16); ids.forEach((i, j) => yaw(a, j * 16, p[i * 3], p[i * 3 + 1], p[i * 3 + 2], 0)); m.thinInstanceSetBuffer('matrix', a, 16, test === 'still'); m.freezeWorldMatrix(); return [m, a, ids]; });
      if (test === 'moving') step = t => { for (const [m, a, ids] of S) { for (let j = 0; j < ids.length; j++) { const i = ids[j]; yaw(a, j * 16, p[i * 3], p[i * 3 + 1] + Math.sin(t + i) * .5, p[i * 3 + 2], t + i); } m.thinInstanceBufferUpdated('matrix'); } };
    } else
    for (let i = 0; i < n; i++) { const g = i % 3, k = g + '_' + i % 16; let m; if (!src[k]) { m = src[k] = mk[g](); m.material = M[i % 16]; } else m = src[k].createInstance('i'); m.position.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); m.isPickable = false; m.doNotSyncBoundingInfo = true; if (test === 'still') m.freezeWorldMatrix(); all.push(m); }
    if (test === 'still') ready = async () => { cam.position.set(...eye(0, r)); cam.setTarget(O); sc.render(); all.forEach(m => m.alwaysSelectAsActiveMesh = true); sc.freezeActiveMeshes(); if (gpu) { const h = new B.SnapshotRenderingHelper(sc); h.enableSnapshotRendering(); for (let k = 0; k < 30 && !h.isReady; k++) { draw(); await new Promise(r => setTimeout(r, 5)); } if (!E.snapshotRendering) throw new Error('snapshot mode off'); } };
    else if (!batch) step = t => { for (let i = 0; i < n; i++) { const m = all[i]; m.position.y = p[i * 3 + 1] + Math.sin(t + i) * .5; m.rotation.y = t + i; } };
  }
  await sc.whenReadyAsync(); mats.forEach(m => m.freeze()); await ready();
  return { sync, end, frame(t) { cam.position.set(...eye(t, r)); cam.setTarget(O); step(t); draw(); } };
};

// ---- PlayCanvas ----
const playcanvas = (gpu, batch) => async (cv, test, n) => {
  const P = await lib.playcanvas(), d = await P.createGraphicsDevice(cv, { deviceTypes: [gpu ? 'webgpu' : 'webgl2'], antialias: false }); if (gpu !== d.isWebGPU) throw new Error('no WebGPU');
  const o = new P.AppOptions(); o.graphicsDevice = d; o.componentSystems = [P.RenderComponentSystem, P.CameraComponentSystem, P.LightComponentSystem]; o.resourceHandlers = [];
  const app = new P.AppBase(cv); if (batch) o.batchManager = P.BatchManager; app.init(o); const bg = batch && app.batcher.addGroup('g', test === 'moving', 1e5); app.setCanvasFillMode(P.FILLMODE_NONE); d.maxPixelRatio = 1;
  const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; app.start(); window.requestAnimationFrame = raf; app.requestAnimationFrame = () => {}; // we drive the frames
  let now = performance.now(); const draw = () => app.tick(now += 16), sync = gpu ? gpuSync(d.wgpu) : glSync(d.gl), end = () => { app.destroy(); };
  const cam = new P.Entity(); app.root.addChild(cam); const vf = P.VertexFormat.getDefaultInstancingFormat(d);
  const inst = (mesh, mat) => { const e = new P.Entity(); e.addComponent('render', { meshInstances: [new P.MeshInstance(mesh, mat)], castShadows: false, receiveShadows: false }); app.root.addChild(e); const mi = e.render.meshInstances[0]; mi.cull = false; const f = new Float32Array(n * 16), vb = new P.VertexBuffer(d, vf, n, { usage: P.BUFFER_DYNAMIC, data: f.buffer }); mi.setInstancing(vb); return [f, vb]; };
  if (test === 'sprites') {
    cam.addComponent('camera', { projection: P.PROJECTION_ORTHOGRAPHIC, orthoHeight: H / 2, nearClip: .1, farClip: 20, clearColor: new P.Color(0, 0, 0) }); cam.setPosition(0, 0, 10);
    const tex = new P.Texture(d, { width: 64, height: 64, mipmaps: false }); tex.setSource(disc()); const m = new P.StandardMaterial(); m.useLighting = false; m.emissive = new P.Color(1, 1, 1); m.emissiveMap = tex; m.opacityMap = tex; m.opacityMapChannel = 'a'; m.opacity = .8; m.blendType = P.BLEND_NORMAL; m.depthWrite = false; m.cull = P.CULLFACE_NONE; m.update();
    const [f, vb] = inst(P.Mesh.fromGeometry(d, new P.PlaneGeometry({ halfExtents: new P.Vec2(6, 6), widthSegments: 1, lengthSegments: 1 })), m); // plane lies in xz, so spin it upright
    return { sync, end, frame(t) { for (let i = 0; i < n; i++) { const a = t + i, c = Math.cos(a), s = Math.sin(a), k = i * 16; f[k] = c; f[k + 1] = s; f[k + 6] = 1; f[k + 8] = s; f[k + 9] = -c; f[k + 12] = i * 97.3 % W + Math.sin(a) * 20 - W / 2; f[k + 13] = H / 2 - i * 57.7 % H - Math.cos(a) * 20; f[k + 15] = 1; } vb.setData(f.buffer); draw(); } };
  }
  const { p, r } = layout(n); cam.addComponent('camera', { fov: 60, nearClip: .1, farClip: FAR, clearColor: new P.Color(.7, .75, .85) });
  const sun = new P.Entity(); sun.addComponent('light', { type: 'directional', intensity: 1.5, castShadows: false }); sun.setEulerAngles(35, 40, 0); app.root.addChild(sun); app.scene.ambientLight = new P.Color(.4, .4, .4);
  const mat = c => { const m = new P.StandardMaterial(); m.diffuse = new P.Color(...c); m.useMetalness = true; m.metalness = 0; m.gloss = .5; m.update(); return m; }; let step = () => {};
  if (test === 'crowd') { const [f, vb] = inst(P.Mesh.fromGeometry(d, new P.BoxGeometry()), mat([.8, .7, .6])); step = t => { for (let i = 0; i < n; i++) yaw(f, i * 16, p[i * 3], p[i * 3 + 1] + Math.sin(t + i) * .5, p[i * 3 + 2], t + i); vb.setData(f.buffer); }; }
  else {
    const G = [new P.BoxGeometry(), new P.SphereGeometry({ radius: .5, latitudeBands: 12, longitudeBands: 16 }), new P.ConeGeometry({ baseRadius: .5, height: 1, capSegments: 16 })].map(g => P.Mesh.fromGeometry(d, g)), M = COLORS.map(mat), all = [];
    for (let i = 0; i < n; i++) { const e = new P.Entity(); e.addComponent('render', { meshInstances: [new P.MeshInstance(G[i % 3], M[i % 16])], castShadows: false, receiveShadows: false, ...(batch ? { batchGroupId: bg.id, isStatic: test === 'still' } : {}) }); e.setLocalPosition(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); app.root.addChild(e); all.push(e); }
    if (batch) { app.batcher.generate(); if (!app.batcher._batchList.length) throw new Error('nothing batched'); }
    if (test === 'moving') step = t => { for (let i = 0; i < n; i++) { const e = all[i]; e.setLocalPosition(p[i * 3], p[i * 3 + 1] + Math.sin(t + i) * .5, p[i * 3 + 2]); e.setLocalEulerAngles(0, (t + i) * 57.29578, 0); } };
  }
  return { sync, end, frame(t) { cam.setPosition(...eye(t, r)); cam.lookAt(0, 0, 0); step(t); draw(); } };
};

// ---- PixiJS (2D) ----
const pixi = gpu => async (cv, test, n) => {
  const X = await lib.pixi(), R = await X.autoDetectRenderer({ canvas: cv, width: W, height: H, preference: gpu ? 'webgpu' : 'webgl', antialias: false, resolution: 1 }); if (gpu !== (R.type === X.RendererType.WEBGPU)) throw new Error('no WebGPU');
  const tex = X.Texture.from(disc()), st = new X.Container(), pc = new X.ParticleContainer({ texture: tex, dynamicProperties: { position: true, rotation: true, vertex: false, color: false }, boundsArea: new X.Rectangle(0, 0, W, H) }), all = [];
  for (let i = 0; i < n; i++) { const q = new X.Particle({ texture: tex, anchorX: .5, anchorY: .5, scaleX: 12 / 64, scaleY: 12 / 64, tint: hex(COLORS[i % 16]), alpha: .8 }); all.push(q); } pc.addParticle(...all.slice(0, 0)); pc.particleChildren.push(...all.slice(0, 0)); for (const q of all) pc.particleChildren.push(q); pc.update(); st.addChild(pc);
  return { sync: gpu ? gpuSync(R.gpu.device) : glSync(R.gl), end: () => R.destroy(), frame(t) { for (let i = 0; i < n; i++) { const q = all[i]; q.x = i * 97.3 % W + Math.sin(t + i) * 20; q.y = i * 57.7 % H + Math.cos(t + i) * 20; q.rotation = t + i; } R.render(st); } };
};

// ---- Phaser (2D, WebGL) ----
const phaser = async (cv, test, n) => {
  const P = await lib.phaser(), all = []; let game, sc;
  await new Promise(ok => { game = new P.Game({ type: P.WEBGL, canvas: cv, width: W, height: H, banner: false, audio: { noAudio: true }, input: false, render: { antialias: false }, scene: { create() { sc = this; ok(); } } }); });
  await new Promise(ok => setTimeout(ok, 60)); game.loop.stop(); sc.textures.addCanvas('dot', disc());
  for (let i = 0; i < n; i++) { const q = sc.add.image(...S2(i), 'dot').setScale(12 / 64).setTint(hex(COLORS[i % 16])).setAlpha(.8); all.push(q); }
  let now = performance.now(); const sync = glSync(game.renderer.gl);
  return { sync, end: () => game.destroy(false), frame(t) { for (let i = 0; i < n; i++) { const q = all[i]; q.x = i * 97.3 % W + Math.sin(t + i) * 20; q.y = i * 57.7 % H + Math.cos(t + i) * 20; q.rotation = t + i; } game.step(now += 16, 16); } };
};


// ---- rivals with hand-written graphics-chip code: the motion lives in a custom shader ----
const part = (n, k, d) => Math.ceil((n - k) / d); // how many objects use shape k of d
const threeShader = gpu => async (cv, test, n) => {
  const T = await (gpu ? lib.threeGPU() : lib.three()); let R, sync; if (gpu) { R = new T.WebGPURenderer({ canvas: cv, antialias: false }); await R.init(); if (!R.backend.isWebGPUBackend) throw new Error('no WebGPU'); sync = gpuSync(R.backend.device); } else { R = new T.WebGLRenderer({ canvas: cv, antialias: false }); sync = glSync(R.getContext()); }
  R.setPixelRatio(1); R.setSize(cv.width, cv.height, false); const sc = new T.Scene(), end = () => { R.dispose(); if (!gpu) R.forceContextLoss(); }, flat = test === 'sprites', { p, r } = layout(n), still = test === 'still'; let cam, set = () => {};
  if (flat) cam = new T.OrthographicCamera(0, W, 0, H, -1, 1); else { cam = new T.PerspectiveCamera(60, cv.width / cv.height, .1, FAR); const sun = new T.DirectionalLight(0xffffff, 3); sun.position.set(...SUN); sc.add(sun, new T.HemisphereLight(0xaaccff, 0x444444, 1)); }
  const G = flat ? [new T.PlaneGeometry(12, 12)] : test === 'crowd' ? [new T.BoxGeometry()] : [new T.BoxGeometry(), new T.SphereGeometry(.5, 16, 12), new T.ConeGeometry(.5, 1, 16)], D = G.length, time = { value: 0 }, tex = flat && new T.CanvasTexture(disc());
  G.forEach((g, k) => { const m = part(n, k, D), home = new Float32Array(m * 3), col = new Float32Array(m * 3); for (let j = 0; j < m; j++) { const i = j * D + k; if (flat) home.set(S2(i), j * 3); else home.set(p.subarray(i * 3, i * 3 + 3), j * 3); col.set(COLORS[i % 16], j * 3); } let o;
    if (gpu) { const { uniform, instancedBufferAttribute, positionGeometry, normalGeometry, instanceIndex, vec3, sin, cos, varying, transformNormalToView } = T.TSL, u = uniform(0), a = u.add(instanceIndex.toFloat().mul(D).add(k)), H3 = instancedBufferAttribute(new T.InstancedBufferAttribute(home, 3)), C = instancedBufferAttribute(new T.InstancedBufferAttribute(col, 3)), c = cos(a), s = sin(a), P = positionGeometry, N = normalGeometry, ry = v => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))), old = set; set = t => { old(t); u.value = t; };
      const M = flat ? new T.MeshBasicNodeMaterial({ map: tex, transparent: true, opacity: .8, depthTest: false, depthWrite: false, side: T.DoubleSide }) : new T.MeshStandardNodeMaterial({ roughness: .5 }); if (flat) M.positionNode = vec3(P.x.mul(c).sub(P.y.mul(s)).add(H3.x).add(s.mul(20)), P.x.mul(s).add(P.y.mul(c)).add(H3.y).add(c.mul(20)), 0); else if (still) M.positionNode = P.add(H3); else { M.positionNode = ry(P).add(H3).add(vec3(0, s.mul(.5), 0)); M.normalNode = varying(transformNormalToView(ry(N))).normalize(); } M.colorNode = flat ? T.TSL.texture(tex).mul(T.TSL.vec4(C, 1)) : C; o = new T.Mesh(g, M); o.count = m; }
    else { const M = flat ? new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: .8, depthTest: false, depthWrite: false, side: T.DoubleSide }) : new T.MeshStandardMaterial({ roughness: .5 }); if (!still) M.onBeforeCompile = q => { q.uniforms.T = time; q.vertexShader = 'uniform float T;\n' + q.vertexShader.replace('void main() {', `void main() { float A = T + float(gl_InstanceID * ${D} + ${k}), cA = cos(A), sA = sin(A);`).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = vec3(objectNormal.x * cA + objectNormal.z * sA, objectNormal.y, objectNormal.z * cA - objectNormal.x * sA);').replace('#include <begin_vertex>', flat ? '#include <begin_vertex>\ntransformed = vec3(transformed.x * cA - transformed.y * sA + sA * 20.0, transformed.x * sA + transformed.y * cA + cA * 20.0, 0.0);' : '#include <begin_vertex>\ntransformed = vec3(transformed.x * cA + transformed.z * sA, transformed.y + sA * 0.5, transformed.z * cA - transformed.x * sA);'); };
      o = new T.InstancedMesh(g, M, m); const X = new T.Matrix4(); for (let j = 0; j < m; j++) o.setMatrixAt(j, X.makeTranslation(home[j * 3], home[j * 3 + 1], home[j * 3 + 2])); o.instanceColor = new T.InstancedBufferAttribute(col, 3); }
    o.frustumCulled = false; o.matrixAutoUpdate = false; sc.add(o); });
  sc.updateMatrixWorld(true); sc.matrixWorldAutoUpdate = false; return { sync, end, frame(t) { if (!flat) { cam.position.set(...eye(t, r)); cam.lookAt(0, 0, 0); } time.value = t; set(t); R.render(sc, cam); } };
};
const babylonShader = gpu => async (cv, test, n) => {
  const B = await lib.babylon(); let E, sync; if (gpu) { E = new B.WebGPUEngine(cv, { antialias: false }); await E.initAsync(); sync = gpuSync(E._device); } else { E = new B.Engine(cv, false, { preserveDrawingBuffer: false }); sync = glSync(E._gl); }
  const sc = new B.Scene(E), flat = test === 'sprites', still = test === 'still', { p, r } = layout(n), D = flat || test === 'crowd' ? 1 : 3; sc.useRightHandedSystem = true; sc.skipPointerMovePicking = true; sc.detachControl(); const end = () => { sc.dispose(); E.dispose(); }, draw = () => { E.beginFrame(); sc.render(); E.endFrame(); }; let now = 0;
  class Spin extends B.MaterialPluginBase {
    constructor(m, k) { super(m, 'Spin', 200, { SPIN: true }); this.k = k; this.registerForExtraEvents = true; this._enable(true); } getClassName() { return 'Spin'; } isCompatible() { return true; }
    getUniforms() { return { ubo: [{ name: 'spin', size: 4, type: 'vec4' }], vertex: 'uniform vec4 spin;' }; } hardBindForSubMesh(u) { u.updateFloat4('spin', now, D, this.k, 0); }
    getCustomCode(type, lang) { if (type !== 'vertex') return null; const w = lang === B.ShaderLanguage.WGSL, V = w ? 'vec3f' : 'vec3', F = w ? 'let ' : 'float ', id = w ? 'f32(vertexInputs.instanceIndex)' : 'float(gl_InstanceID)', S = w ? 'uniforms.spin' : 'spin', head = `${F}aa = ${S}.x + ${id} * ${S}.y + ${S}.z; ${F}ca = cos(aa); ${F}sa = sin(aa);`, P = 'positionUpdated', N = 'normalUpdated';
      return { CUSTOM_VERTEX_UPDATE_POSITION: head + (flat ? `${P} = ${V}(${P}.x * ca - ${P}.y * sa + sa * 20.0, ${P}.x * sa + ${P}.y * ca - ca * 20.0, ${P}.z);` : `${P} = ${V}(${P}.x * ca + ${P}.z * sa, ${P}.y + sa * 0.5, ${P}.z * ca - ${P}.x * sa);`), CUSTOM_VERTEX_UPDATE_NORMAL: flat ? '' : `${N} = ${V}(${N}.x * ca + ${N}.z * sa, ${N}.y, ${N}.z * ca - ${N}.x * sa);` }; }
  }
  const cam = new B.FreeCamera('c', new B.Vector3(0, 0, flat ? 10 : r), sc), O = B.Vector3.Zero(), mats = []; cam.inputs.clear(); cam.setTarget(O);
  if (flat) { cam.mode = B.Camera.ORTHOGRAPHIC_CAMERA; cam.orthoLeft = -W / 2; cam.orthoRight = W / 2; cam.orthoTop = H / 2; cam.orthoBottom = -H / 2; } else { cam.fov = Math.PI / 3; cam.minZ = .1; cam.maxZ = FAR; const sun = new B.DirectionalLight('s', new B.Vector3(...SUN).scale(-1), sc); sun.intensity = 3; new B.HemisphericLight('h', B.Vector3.Up(), sc); }
  const mk = flat ? [() => B.MeshBuilder.CreatePlane('p', { size: 12, sideOrientation: B.Mesh.DOUBLESIDE }, sc)] : [() => B.MeshBuilder.CreateBox('b', {}, sc), () => B.MeshBuilder.CreateSphere('s', { segments: 6, diameter: 1 }, sc), () => B.MeshBuilder.CreateCylinder('c', { diameterTop: 0, diameterBottom: 1, height: 1, tessellation: 16 }, sc)];
  for (let k = 0; k < D; k++) { const m = mk[k](), c = part(n, k, D), f = new Float32Array(c * 16), col = new Float32Array(c * 4); let M; if (flat) { M = new B.StandardMaterial('m', sc); M.disableLighting = true; M.emissiveColor = B.Color3.White(); M.diffuseTexture = new B.DynamicTexture('d', { width: 64, height: 64 }, sc); M.diffuseTexture.getContext().drawImage(disc(), 0, 0); M.diffuseTexture.update(); M.diffuseTexture.hasAlpha = true; M.useAlphaFromDiffuseTexture = true; M.alpha = .8; M.disableDepthWrite = true; } else { M = new B.PBRMaterial('m', sc); M.metallic = 0; M.roughness = .5; M.albedoColor = B.Color3.White(); } if (!still) new Spin(M, k); mats.push(M);
    for (let j = 0; j < c; j++) { const i = j * D + k; if (flat) { const [x, y] = S2(i); roll(f, j * 16, x - W / 2, H / 2 - y, 0, 1); } else yaw(f, j * 16, p[i * 3], p[i * 3 + 1], p[i * 3 + 2], 0); col.set([...COLORS[i % 16], 1], j * 4); } m.material = M; m.alwaysSelectAsActiveMesh = true; m.thinInstanceSetBuffer('matrix', f, 16, true); m.thinInstanceSetBuffer('color', col, 4, true); m.freezeWorldMatrix(); m.isPickable = false; m.doNotSyncBoundingInfo = true; }
  await sc.whenReadyAsync(); mats.forEach(m => m.freeze()); if (!flat) { cam.position.set(...eye(0, r)); cam.setTarget(O); } sc.render(); sc.freezeActiveMeshes(); if (still && gpu) { const h = new B.SnapshotRenderingHelper(sc); h.enableSnapshotRendering(); for (let k = 0; k < 30 && !h.isReady; k++) { draw(); await new Promise(r => setTimeout(r, 5)); } }
  return { sync, end, frame(t) { now = t; if (!flat) { cam.position.set(...eye(t, r)); cam.setTarget(O); } draw(); } };
};
const playcanvasShader = gpu => async (cv, test, n) => {
  const P = await lib.playcanvas(), d = await P.createGraphicsDevice(cv, { deviceTypes: [gpu ? 'webgpu' : 'webgl2'], antialias: false }); if (gpu !== d.isWebGPU) throw new Error('no WebGPU'); const o = new P.AppOptions(); o.graphicsDevice = d; o.componentSystems = [P.RenderComponentSystem, P.CameraComponentSystem, P.LightComponentSystem]; o.resourceHandlers = []; const app = new P.AppBase(cv); app.init(o); app.setCanvasFillMode(P.FILLMODE_NONE); d.maxPixelRatio = 1;
  const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; app.start(); window.requestAnimationFrame = raf; app.requestAnimationFrame = () => {}; let now = performance.now(); const draw = () => app.tick(now += 16), sync = gpu ? gpuSync(d.wgpu) : glSync(d.gl), end = () => { app.destroy(); }, flat = test === 'sprites', still = test === 'still', D = flat || test === 'crowd' ? 1 : 3, { p, r } = layout(n), cam = new P.Entity(); app.root.addChild(cam);
  if (flat) { cam.addComponent('camera', { projection: P.PROJECTION_ORTHOGRAPHIC, orthoHeight: H / 2, nearClip: .1, farClip: 20, clearColor: new P.Color(0, 0, 0) }); cam.setPosition(0, 0, 10); } else { cam.addComponent('camera', { fov: 60, nearClip: .1, farClip: FAR, clearColor: new P.Color(.7, .75, .85) }); const sun = new P.Entity(); sun.addComponent('light', { type: 'directional', intensity: 1.5, castShadows: false }); sun.setEulerAngles(35, 40, 0); app.root.addChild(sun); app.scene.ambientLight = new P.Color(.4, .4, .4); }
  const vf = new P.VertexFormat(d, [{ semantic: P.SEMANTIC_ATTR12, components: 4, type: P.TYPE_FLOAT32 }]), mats = [], tint = [[.8, .7, .6], [.5, .75, .65], [.7, .5, .8]];
  const g3 = flat ? [new P.PlaneGeometry({ halfExtents: new P.Vec2(6, 6), widthSegments: 1, lengthSegments: 1 })] : [new P.BoxGeometry(), new P.SphereGeometry({ radius: .5, latitudeBands: 12, longitudeBands: 16 }), new P.ConeGeometry({ baseRadius: .5, height: 1, capSegments: 16 })];
  for (let k = 0; k < D; k++) { const M = new P.StandardMaterial(), c = part(n, k, D), f = new Float32Array(c * 4); for (let j = 0; j < c; j++) { const i = j * D + k; if (flat) { const [x, y] = S2(i); f.set([x - W / 2, H / 2 - y, 0, i], j * 4); } else f.set([p[i * 3], p[i * 3 + 1], p[i * 3 + 2], i], j * 4); }
    if (flat) { const tex = new P.Texture(d, { width: 64, height: 64, mipmaps: false }); tex.setSource(disc()); M.useLighting = false; M.emissive = new P.Color(1, 1, 1); M.emissiveMap = tex; M.opacityMap = tex; M.opacityMapChannel = 'a'; M.opacity = .8; M.blendType = P.BLEND_NORMAL; M.depthWrite = false; M.cull = P.CULLFACE_NONE; } else { M.diffuse = new P.Color(...tint[k]); M.useMetalness = true; M.metalness = 0; M.gloss = .5; }
    const body = (v4, h, T) => flat ? `return M4(${v4}(c, s, 0.0, 0.0), ${v4}(0.0, 0.0, 1.0, 0.0), ${v4}(s, -c, 0.0, 0.0), ${v4}(${h}.x + s * 20.0, ${h}.y - c * 20.0, 0.0, 1.0));` : still ? `return M4(${v4}(1.0, 0.0, 0.0, 0.0), ${v4}(0.0, 1.0, 0.0, 0.0), ${v4}(0.0, 0.0, 1.0, 0.0), ${v4}(${h}.xyz, 1.0));` : `return M4(${v4}(c, 0.0, -s, 0.0), ${v4}(0.0, 1.0, 0.0, 0.0), ${v4}(s, 0.0, c, 0.0), ${v4}(${h}.x, ${h}.y + s * 0.5, ${h}.z, 1.0));`;
    M.getShaderChunks(P.SHADERLANGUAGE_GLSL).set('transformInstancingVS', `attribute vec4 aHome; uniform float uT; mat4 getModelMatrix() { float a = uT + aHome.w; float c = cos(a); float s = sin(a); ${body('vec4', 'aHome').replaceAll('M4', 'mat4')} }`); M.getShaderChunks(P.SHADERLANGUAGE_WGSL).set('transformInstancingVS', `attribute aHome: vec4f; uniform uT: f32; fn getModelMatrix() -> mat4x4f { let a = uniform.uT + aHome.w; let c = cos(a); let s = sin(a); ${body('vec4f', 'aHome').replaceAll('M4', 'mat4x4f')} }`);
    M.shaderChunksVersion = '2.8'; M.setAttribute('aHome', P.SEMANTIC_ATTR12); M.setParameter('uT', 0); M.update(); mats.push(M); const e = new P.Entity(); e.addComponent('render', { meshInstances: [new P.MeshInstance(P.Mesh.fromGeometry(d, g3[k]), M)], castShadows: false, receiveShadows: false }); app.root.addChild(e); const mi = e.render.meshInstances[0]; mi.cull = false; mi.setInstancing(new P.VertexBuffer(d, vf, c, { usage: P.BUFFER_STATIC, data: f.buffer })); }
  return { sync, end, frame(t) { if (!flat) { cam.setPosition(...eye(t, r)); cam.lookAt(0, 0, 0); } for (const m of mats) m.setParameter('uT', t); draw(); } };
};
const pixiShader = gpu => async (cv, test, n) => {
  const X = await lib.pixi(), R = await X.autoDetectRenderer({ canvas: cv, width: W, height: H, preference: gpu ? 'webgpu' : 'webgl', antialias: false, resolution: 1 }); if (gpu !== (R.type === X.RendererType.WEBGPU)) throw new Error('no WebGPU'); const tex = X.Texture.from(disc()), home = new Float32Array(n * 2), col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { home.set(S2(i), i * 2); col.set(COLORS[i % 16], i * 3); }
  const geometry = new X.Geometry({ attributes: { aPos: { buffer: new Float32Array([-6, -6, 6, -6, 6, 6, -6, 6]), format: 'float32x2' }, aHome: { buffer: home, format: 'float32x2', instance: true }, aCol: { buffer: col, format: 'float32x3', instance: true } }, indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]), instanceCount: n }), motion = new X.UniformGroup({ uT: { value: 0, type: 'f32' } });
  const gl = { vertex: `#version 300 es\nin vec2 aPos; in vec2 aHome; in vec3 aCol; out vec2 vUv; out vec3 vCol; uniform float uT; void main() { float a = uT + float(gl_InstanceID); float c = cos(a), s = sin(a); vec2 p = vec2(aPos.x * c - aPos.y * s, aPos.x * s + aPos.y * c) + aHome + vec2(s, c) * 20.0; vUv = aPos / 12.0 + 0.5; vCol = aCol; gl_Position = vec4(p.x / ${W / 2}.0 - 1.0, 1.0 - p.y / ${H / 2}.0, 0.0, 1.0); }`, fragment: `#version 300 es\nprecision mediump float; in vec2 vUv; in vec3 vCol; out vec4 o; uniform sampler2D uTexture; void main() { vec4 t = texture(uTexture, vUv); o = vec4(t.rgb * vCol, t.a) * 0.8; }` };
  const wg = `struct M { uT: f32 }; @group(0) @binding(0) var<uniform> motion: M; @group(0) @binding(1) var uTexture: texture_2d<f32>; @group(0) @binding(2) var uSampler: sampler; struct O { @builtin(position) p: vec4f, @location(0) uv: vec2f, @location(1) c: vec3f }; @vertex fn vs(@location(0) aPos: vec2f, @location(1) aHome: vec2f, @location(2) aCol: vec3f, @builtin(instance_index) i: u32) -> O { let a = motion.uT + f32(i); let c = cos(a); let s = sin(a); let p = vec2f(aPos.x * c - aPos.y * s, aPos.x * s + aPos.y * c) + aHome + vec2f(s, c) * 20.0; return O(vec4f(p.x / ${W / 2}.0 - 1.0, 1.0 - p.y / ${H / 2}.0, 0.0, 1.0), aPos / 12.0 + 0.5, aCol); } @fragment fn fs(v: O) -> @location(0) vec4f { let t = textureSample(uTexture, uSampler, v.uv); return vec4f(t.rgb * v.c, t.a) * 0.8; }`;
  const shader = X.Shader.from({ gl, gpu: { vertex: { entryPoint: 'vs', source: wg }, fragment: { entryPoint: 'fs', source: wg } }, resources: { motion, uTexture: tex.source, uSampler: tex.source.style } }), st = new X.Container(), m = new X.Mesh({ geometry, shader }); m.cullable = false; st.addChild(m);
  return { sync: gpu ? gpuSync(R.gpu.device) : glSync(R.gl), end: () => R.destroy(), frame(t) { motion.uniforms.uT = t; R.render(st); } };
};
const phaserLayer = async (cv, test, n) => { // SpriteGPULayer: sprites whose looping motion runs on the chip
  const P = await lib.phaser(); let game, sc; await new Promise(ok => { game = new P.Game({ type: P.WEBGL, canvas: cv, width: W, height: H, banner: false, audio: { noAudio: true }, input: false, render: { antialias: false }, scene: { create() { sc = this; ok(); } } }); }); await new Promise(ok => setTimeout(ok, 60)); game.loop.stop(); sc.textures.addCanvas('dot', disc());
  const L = sc.add.spriteGPULayer('dot', n), full = Math.PI * 2 / .02 * 16, ph = i => -((i / (Math.PI * 2)) % 1) * full; for (let i = 0; i < n; i++) { const [x, y] = S2(i), c = hex(COLORS[i % 16]), e = { amplitude: 40, duration: full / 2, ease: 'Sine.easeInOut', yoyo: true }; L.addMember({ x: { base: x - 20, delay: ph(i), ...e }, y: { base: y - 20, delay: ph(i + 1.57), ...e }, rotation: { base: 0, amplitude: Math.PI * 2, duration: full, ease: 'Linear', yoyo: false, delay: ph(i) }, scaleX: 12 / 64, scaleY: 12 / 64, alpha: .8, tintTopLeft: c, tintTopRight: c, tintBottomLeft: c, tintBottomRight: c }); }
  let now = performance.now(); return { sync: glSync(game.renderer.gl), end: () => game.destroy(false), frame() { game.step(now += 16, 16); } };
};

const three4 = ['still', 'moving', 'crowd', 'sprites'];
const six = (f, g) => ({ WebGPU: f(true), WebGL: f(false), 'WebGPU batched': f(true, true), 'WebGL batched': f(false, true), 'WebGPU shader': g(true), 'WebGL shader': g(false) });
export const ENGINES = {
  tachyon: { name: 'Tachyon', tests: three4, modes: { WebGPU: tachyon(true), WebGL: tachyon(false), 'WebGPU batched': tachyon(true, true), 'WebGL batched': tachyon(false, true) } },
  three: { name: 'Three.js', tests: three4, modes: six(three, threeShader) }, babylon: { name: 'Babylon.js', tests: three4, modes: six(babylon, babylonShader) }, playcanvas: { name: 'PlayCanvas', tests: three4, modes: six(playcanvas, playcanvasShader) },
  pixi: { name: 'PixiJS', tests: ['sprites'], modes: { WebGPU: pixi(true), WebGL: pixi(false), 'WebGPU shader': pixiShader(true), 'WebGL shader': pixiShader(false) } }, phaser: { name: 'Phaser', tests: ['sprites'], modes: { WebGL: phaser, 'WebGL batched': phaserLayer } },
  old: { name: 'Tachyon 0.1', tests: three4, modes: { WebGPU: old } },
};
// which ways of using an engine exist for a test. batched only matters with separate objects, except Phaser's sprite layer
export const has = (e, m, t) => ENGINES[e].tests.includes(t) && (!m.includes('batched') || (e === 'phaser' ? t === 'sprites' : e === 'tachyon' ? t === 'moving' : t === 'still' || t === 'moving'));

const mid = a => { a = [...a].sort((x, y) => x - y); return a.slice(a.length >> 2, Math.ceil(a.length * .75)).reduce((s, v, _, q) => s + v / q.length, 0); };
// js  = main-thread time to update the scene and issue the frame
// all = the same, plus waiting until the GPU has finished it
// practice: first run a small version for a while, so the browser has optimised every engine's code before the clock starts
export async function measure(engine, mode, test, n, host, { warm = 12, frames = 40, keep, practice = 0 } = {}) {
  if (practice) { const c = document.createElement('canvas'); c.width = W; c.height = H; host.replaceChildren(c); const r = await ENGINES[engine].modes[mode](c, test, 300); let t = 0; for (let k = 0; k < practice; k++) { r.frame(t += .02); await r.sync(); if (k % 8 === 0) await new Promise(q => setTimeout(q)); } r.end(); }
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.style.cssText = `width:${W}px;height:${H}px`; host.replaceChildren(cv);
  const t0 = performance.now(), run = await ENGINES[engine].modes[mode](cv, test, n); let t = 0;
  for (let k = 0; k < warm; k++) { run.frame(t += .02); await run.sync(); if (!k) var first = performance.now() - t0; }
  const js = [], all = [];
  for (let k = 0; k < frames; k++) { await new Promise(r => setTimeout(r)); const a = performance.now(); run.frame(t += .02); const b = performance.now(); await run.sync(); js.push(b - a); all.push(performance.now() - a); }
  if (keep) return { js: mid(js), all: mid(all), first, run, cv };
  run.end(); cv.remove(); return { js: mid(js), all: mid(all), first };
}
