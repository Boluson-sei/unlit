// The city in real 3D. One block per wallet. Every page uses this scene with different settings.
import { WebGLRenderer, Scene, PerspectiveCamera, InstancedMesh, InstancedBufferAttribute, MeshLambertMaterial, MeshStandardMaterial, MeshBasicMaterial, MeshDepthMaterial, RGBADepthPacking, DynamicDrawUsage, Object3D, Color, HemisphereLight, DirectionalLight, PointLight, Mesh, PlaneGeometry, ShadowMaterial, LineSegments, BufferGeometry, Float32BufferAttribute, LineDashedMaterial, Vector3, Vector2, Raycaster, Plane, PCFShadowMap, Sprite, SpriteMaterial, CanvasTexture, SRGBColorSpace, DoubleSide } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const FLAT = 1.05, CAP = 3.4, STUB = 0.16;
export const TONES = {
  holder: { block: "#8A3E68", slab: "#4B1B39", sky: "#C98FB4", ground: "#2A0E20", sun: "#FFD9EC", sunI: 1.25, hemi: 0.85, shadow: 0.5, ink: "#FBEFF5" },
  public: { block: "#FFF3F8", slab: "#CFA0B5", sky: "#FFFFFF", ground: "#C68CA6", sun: "#FFF4E6", sunI: 2.5, hemi: 1.45, shadow: 0.3, ink: "#3A142C" },
  project: { block: "#7A2C57", slab: "#DCA728", sky: "#FFF0C2", ground: "#B07A10", sun: "#FFF6DE", sunI: 2.7, hemi: 1.35, shadow: 0.32, ink: "#2E0F23" },
};
export const BASE = { az: 0.785, el: 0.62, dist: 1, x: 0, y: 0, reveal: null, cap: 1, ceil: 1, under: 0, coins: 0, mist: 0, glow: 1, labels: 1 };
const GOLD = new Color("#FFC93C"), RED = new Color("#F2543A"), hot = new Color("#FFB02E");
const lerp = (a, b, t) => a + (b - a) * t, rnd = (i) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

let puff;
function softDot() {
  if (puff) return puff; const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,.9)"); r.addColorStop(0.45, "rgba(255,255,255,.42)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  puff = new CanvasTexture(c); puff.colorSpace = SRGBColorSpace; return puff;
}

export class City3D {
  /** cols: [{ who, share, label, me, alert, over, secret }]. share is amount / limit, or null when unknown. */
  constructor(canvas, cols, mode, limitText, opts = {}) {
    this.el = canvas; this.mode = mode; this.limitText = limitText; this.opts = opts; this.host = opts.host || canvas.parentElement;
    this.p = { ...BASE, ...opts.view }; this.q = { ...this.p }; this.still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const r = (this.r = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" }));
    r.setClearColor(0, 0); r.shadowMap.enabled = true; r.shadowMap.autoUpdate = false; this.fine = 1; this.slow = 0; r.shadowMap.type = PCFShadowMap;
    this.scene = new Scene(); this.cam = new PerspectiveCamera(24, 1, 1, 400);
    this.hemi = new HemisphereLight(); this.sun = new DirectionalLight(); this.lamp = new PointLight(GOLD, 0, 9, 1.6); this.rim = new DirectionalLight("#FF8FC0", 0);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(opts.small ? 1024 : 2048, opts.small ? 1024 : 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 5;
    this.scene.add(this.hemi, this.sun, this.sun.target, this.lamp, this.rim, this.rim.target);
    this.over = opts.tone || {}; this.tone = Object.fromEntries(Object.entries({ ...TONES[mode], ...this.over }).map(([k, v]) => [k, typeof v === "string" ? new Color(v) : v]));
    this.layer = document.createElement("div"); this.layer.className = "tags"; this.layer.setAttribute("aria-hidden", "true"); canvas.after(this.layer); this.tags = new Map();
    this.ray = new Raycaster(); this.floor = new Plane(new Vector3(0, 1, 0), -FLAT); this.t = 0; this.last = 0;
    this.setCols(cols);
    this.ro = new ResizeObserver(() => this.wake()); this.ro.observe(canvas);
    this.io = new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; if (this.seen) this.wake(); }); this.io.observe(canvas); this.seen = true;
    this.move = (e) => { const b = canvas.getBoundingClientRect(); this.ptr = new Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2); this.wake(); };
    this.leave = () => { this.ptr = null; this.wake(); };
    this.host.addEventListener("pointermove", this.move); this.host.addEventListener("pointerleave", this.leave);
    this.wake();
  }
  build() {
    const N = this.n, total = this.cols.length;
    for (const m of this.parts || []) { this.scene.remove(m); m.geometry?.dispose?.(); }
    // Heights are applied in the shader, so rounded edges never stretch and windows keep their size.
    const geo = new RoundedBoxGeometry(0.84, 1, 0.84, 2, 0.055); geo.translate(0, 0.5, 0);
    const attr = (k, n) => geo.setAttribute(k, (this[k] = new InstancedBufferAttribute(new Float32Array(total * n), n).setUsage(DynamicDrawUsage)));
    attr("aH", 1); attr("aD", 1); attr("aTint", 3); attr("aGlow", 1); attr("aSeed", 1); for (let i = 0; i < total; i++) this.aSeed.array[i] = rnd(i);
    const stretch = (s) => { s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aH, aD, aGlow, aSeed; attribute vec3 aTint; varying vec3 vP, vN0, vTint; varying float vGlow, vSeed, vH;").replace("#include <begin_vertex>", "vec3 transformed = position; transformed.y = position.y > .5 ? position.y - 1. + aH : position.y - aD; vP = transformed; vN0 = normal; vTint = aTint; vGlow = aGlow; vSeed = aSeed; vH = aH;"); };
    const mat = new MeshLambertMaterial();
    mat.onBeforeCompile = (s) => {
      stretch(s);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
        varying vec3 vP, vN0, vTint; varying float vGlow, vSeed, vH;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(41.7, 289.3))) * 9417.31); }`)
        .replace("#include <color_fragment>", `diffuseColor.rgb = vP.y < -.01 ? vec3(.86, .085, .04) : vTint;
        float side = 1. - smoothstep(.3, .7, abs(vN0.y)); float u = abs(vN0.x) > .5 ? vP.z : vP.x;
        vec2 g = vec2((u + .42) / .21, vP.y / .27), c = floor(g), f = fract(g), w = fwidth(g);
        vec2 e = smoothstep(vec2(.26), vec2(.26) + w, f) * (1. - smoothstep(vec2(.74) - w, vec2(.74), f));
        float fade = 1. - smoothstep(.35, .9, max(w.x, w.y));
        float pane = e.x * e.y * side * fade * step(.12, vP.y) * step(vP.y, vH - .12);
        float on = step(.42, h21(c + vSeed * 91.));
        diffuseColor.rgb *= 1. - pane * .2;`)
        .replace("#include <emissivemap_fragment>", `totalEmissiveRadiance += vGlow * (diffuseColor.rgb * .34 + pane * on * vec3(1., .86, .5) * 1.5);`);
    };
    const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking }); depth.onBeforeCompile = stretch;
    this.mesh = new InstancedMesh(geo, mat, total); this.mesh.customDepthMaterial = depth; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    const o = new Object3D(); this.cols.forEach((c, i) => { o.position.set(c.x + 0.5 - N / 2, 0, c.y + 0.5 - N / 2); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); });
    this.slabMat = new MeshLambertMaterial({ transparent: true });
    const sg = new RoundedBoxGeometry(N + 0.5, 0.34, N + 0.5, 4, 0.12); sg.translate(0, -0.17, 0); this.slab = new Mesh(sg, this.slabMat); this.slab.receiveShadow = true;
    this.shade = new Mesh(new PlaneGeometry(N * 6, N * 6), new ShadowMaterial({ opacity: 0.3 })); this.shade.rotation.x = -Math.PI / 2; this.shade.position.y = -0.345; this.shade.receiveShadow = true;
    const h = N / 2 + 0.12, C = [[-h, -h], [h, -h], [h, h], [-h, h]], pts = []; C.forEach((a, i) => { const b = C[(i + 1) % 4]; pts.push(a[0], 0, a[1], b[0], 0, b[1], a[0], 0, a[1], a[0], -1, a[1]); });
    const lg = new BufferGeometry(); lg.setAttribute("position", new Float32BufferAttribute(pts, 3));
    this.lid = new LineSegments(lg, new LineDashedMaterial({ dashSize: 0.16, gapSize: 0.16, transparent: true })); this.lid.computeLineDistances();
    this.glass = new Mesh(new PlaneGeometry(h * 2, h * 2), new MeshBasicMaterial({ transparent: true, opacity: 0, side: DoubleSide, depthWrite: false })); this.glass.rotation.x = -Math.PI / 2;
    const cg = new RoundedBoxGeometry(0.26, 0.26, 0.26, 2, 0.04); this.coins = new InstancedMesh(cg, new MeshStandardMaterial({ color: GOLD, roughness: 0.35, emissive: hot, emissiveIntensity: 0.25 }), 90); this.coins.frustumCulled = false; this.coins.visible = false;
    this.mist = Array.from({ length: 18 }, (_, i) => { const s = new Sprite(new SpriteMaterial({ map: softDot(), transparent: true, opacity: 0, depthWrite: false })); s.userData = { a: rnd(i) * 6.28, d: N * (0.12 + 0.62 * rnd(i + 40)), y: 0.4 + 2.4 * rnd(i + 80), s: N * (0.4 + 0.35 * rnd(i + 120)) }; s.visible = false; return s; });
    this.parts = [this.mesh, this.slab, this.shade, this.lid, this.glass, this.coins, ...this.mist]; this.scene.add(...this.parts);
    const sc = this.sun.shadow.camera, R = N * 0.86; sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = 1; sc.far = N * 6; sc.updateProjectionMatrix();
    this.built = total; this.shadowed = false;
  }
  setCols(cols) {
    const old = new Map((this.cols || []).map((c) => [c.who, c]));
    this.n = Math.max(3, Math.ceil(Math.sqrt(cols.length)));
    this.cols = cols.map((c, i) => { const p = old.get(c.who); return { ...c, x: Math.floor(i / this.n), y: i % this.n, z: p?.z ?? (this.opts.rise && !this.still ? STUB : FLAT), d: p?.d ?? 0, g: p?.g ?? 0, dip: 0, tint: p?.tint ?? null }; });
    if (this.built !== cols.length) this.build();
    this.wake?.();
  }
  setMode(mode) { this.mode = mode; this.wake(); }
  /** Moves the camera and the scene's settings. `now` skips easing, for scroll-driven frames. */
  set(view, now) { Object.assign(this.p, view); if (now) Object.assign(this.q, view); this.wake(); }
  destroy() {
    this.dead = true; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.io.disconnect(); this.host.removeEventListener("pointermove", this.move); this.host.removeEventListener("pointerleave", this.leave);
    this.layer.remove(); for (const m of this.parts) { m.geometry?.dispose?.(); m.material?.dispose?.(); } this.r.dispose(); this.r.forceContextLoss();
  }
  wake() { if (!this.raf && !this.dead) this.raf = requestAnimationFrame((t) => { this.raf = 0; if (this.dead || !this.seen) return; if (this.frame(t)) this.wake(); else this.last = 0; }); }
  goal(c) {
    const P = this.p, open = c.share != null && (P.reveal != null ? P.reveal > 0.5 || (c.me && P.glow > 0) : this.mode === "project" || (this.mode === "holder" && c.me));
    return { h: open ? Math.max(STUB, Math.min(this.opts.tall || 1, c.share) * CAP) : FLAT, me: c.me && c.share != null && (this.mode === "holder" || P.reveal != null) && P.glow > 0 ? 1 : 0, red: (c.alert || c.over) && open ? 1 : 0, open };
  }
  /** Which block is under the pointer. */
  pick() {
    if (!this.ptr) return null; this.ray.setFromCamera(this.ptr, this.cam); const v = this.ray.ray.intersectPlane(this.floor, new Vector3()); if (!v) return null;
    const x = Math.floor(v.x + this.n / 2), y = Math.floor(v.z + this.n / 2); return this.cols.find((c) => c.x === x && c.y === y) || null;
  }
  frame(now) {
    const el = this.el, W = el.clientWidth, H = el.clientHeight; if (!W || !H) return false;
    // Slow device: draw fewer pixels rather than fewer frames.
    if (this.last && now - this.last < 250) { this.slow += now - this.last > 26 ? 1 : -0.5; if (this.slow < 0) this.slow = 0; if (this.slow > 24 && this.fine > 0.55) { this.fine *= 0.82; this.slow = 0; } }
    const dt = Math.min(0.05, this.last ? (now - this.last) / 1000 : 0.016); this.last = now; this.t += dt;
    const size = new Vector2(); this.r.getSize(size); const dpr = Math.min(this.opts.dpr || (W < 700 ? 1.6 : 1.75), devicePixelRatio || 1) * this.fine; if (size.x !== W || size.y !== H || this.r.getPixelRatio() !== dpr) { this.r.setPixelRatio(dpr); this.r.setSize(W, H, false); }
    let busy = false; const k = (s) => (this.still ? 1 : 1 - Math.exp(-dt * s));
    const go = (a, b, s, eps = 0.002) => { if (Math.abs(b - a) < eps) return b; busy = true; return lerp(a, b, k(s)); };
    const P = this.p, Q = this.q, T = { ...TONES[this.mode], ...this.over }, N = this.n, to = this._c || (this._c = new Color());
    for (const key in P) if (typeof P[key] === "number") Q[key] = go(Q[key], P[key], 6, 0.0008);
    for (const key in T) if (typeof T[key] === "number") this.tone[key] = go(this.tone[key], T[key], 5); else { to.set(T[key]); const c = this.tone[key]; if (Math.abs(c.r - to.r) + Math.abs(c.g - to.g) + Math.abs(c.b - to.b) > 0.004) { c.lerp(to, k(5)); busy = true; } else c.copy(to); }
    const tone = this.tone, hover = this.opts.hover === false ? null : this.pick();
    // camera
    const swayX = this.ptr && !this.still ? this.ptr.x * 0.07 : 0, az = (this.sx = go(this.sx ?? 0, swayX, 4)) + Q.az, wide = W / H, need = (N + 2.6) * (wide > 1.25 ? 2.75 : 3.1 / Math.min(1, Math.max(0.5, wide)));
    const d = need * Q.dist, ce = Math.cos(Q.el);
    this.cam.position.set(Math.sin(az) * ce * d, Math.sin(Q.el) * d + 0.9, Math.cos(az) * ce * d); this.cam.lookAt(0, 0.9, 0); this.cam.aspect = wide; this.cam.setViewOffset(W, H, -Q.x * W, -Q.y * H, W, H); this.cam.updateMatrixWorld();
    // light
    this.hemi.color.copy(tone.sky); this.hemi.groundColor.copy(tone.ground); this.hemi.intensity = tone.hemi; this.sun.color.copy(tone.sun); this.sun.intensity = tone.sunI;
    this.sun.position.set(-N * 0.9, N * 1.5, N * 0.55); this.rim.position.set(N, N * 0.5, -N); this.rim.intensity = go(this.rim.intensity, this.mode === "holder" ? 1.5 : 0, 4);
    this.slabMat.color.copy(tone.slab); this.slabMat.opacity = 1 - Q.under * 0.86; this.slab.castShadow = false; this.shade.material.opacity = tone.shadow * (1 - Q.under);
    // blocks
    let meBlock = null, lampTo = 0, moved = !this.shadowed;
    this.cols.forEach((c, i) => {
      const g = this.goal(c), near = hover && !c.me ? Math.hypot(c.x - hover.x, c.y - hover.y) : 9;
      c.z = go(c.z, g.h, (c.me || c.alert ? 7 : 4.2) - ((c.x + c.y) / (2 * N)) * 1.6); c.d = go(c.d, c.secret ? Q.under * c.secret * CAP : 0, 6); c.g = go(c.g, g.me, 4); c.dip = go(c.dip, 0.3 * Math.exp((-near * near) / 2.4), 9);
      to.copy(tone.block); if (g.me) to.copy(GOLD); else if (g.red) to.copy(RED); else to.multiplyScalar(0.93 + 0.12 * rnd(i + 7));
      if (c.sz !== c.z - c.dip) { c.sz = c.z - c.dip; moved = true; }
      if (!c.tint) c.tint = to.clone(); else if (Math.abs(c.tint.r - to.r) + Math.abs(c.tint.g - to.g) + Math.abs(c.tint.b - to.b) > 0.004) { c.tint.lerp(to, k(5)); busy = true; }
      this.aH.array[i] = Math.max(STUB, c.z - c.dip); this.aD.array[i] = c.d; this.aGlow.array[i] = c.g + (c.secret ? Q.under * 0.25 : 0); c.tint.toArray(this.aTint.array, i * 3);
      if (c.me) { meBlock = c; lampTo = c.g; }
    });
    for (const a of [this.aH, this.aD, this.aGlow, this.aTint]) a.needsUpdate = true;
    if (moved) { this.r.shadowMap.needsUpdate = true; this.shadowed = true; }
    if (meBlock) { this.lamp.position.set(meBlock.x + 0.5 - N / 2, meBlock.z + 0.5, meBlock.y + 0.5 - N / 2); this.lamp.intensity = lampTo * (this.mode === "holder" ? 34 : 0); }
    // limit
    const cy = Q.ceil * CAP; this.lid.position.y = this.glass.position.y = cy; this.lid.scale.y = cy; this.lid.material.color.copy(tone.ink); this.lid.material.opacity = 0.5 * Q.cap; this.lid.visible = this.glass.visible = Q.cap > 0.02;
    this.glass.material.color.set(this.mode === "holder" ? "#FFFFFF" : "#FFFFFF"); this.glass.material.opacity = Q.cap * (this.mode === "holder" ? 0.03 : 0.07);
    // coins fall in while money arrives
    this.coins.visible = Q.coins > 0.01; if (this.coins.visible) { const o = this._o || (this._o = new Object3D()); for (let i = 0; i < 90; i++) { const sp = 0.16 + 0.12 * rnd(i), ph = (rnd(i + 9) + (this.still ? 0 : this.t * sp)) % 1, a = rnd(i + 20) * 6.28, rad = N * 0.46 * Math.sqrt(rnd(i + 33)); o.position.set(Math.cos(a) * rad, lerp(CAP * 3.4, 0.6, ph * ph), Math.sin(a) * rad); o.rotation.set(ph * 7 + i, ph * 5, i); const s = Math.min(1, ph * 6, (1 - ph) * 9) * (rnd(i + 55) < Q.coins ? 1 : 0); o.scale.setScalar(Math.max(0.0001, s)); o.updateMatrix(); this.coins.setMatrixAt(i, o.matrix); } this.coins.instanceMatrix.needsUpdate = true; busy = busy || !this.still; }
    for (const s of this.mist) { s.visible = Q.mist > 0.01; if (s.visible) { const u = s.userData, a = u.a + (this.still ? 0 : this.t * 0.05); s.position.set(Math.cos(a) * u.d, u.y, Math.sin(a) * u.d); s.scale.set(u.s, u.s * 0.55, 1); s.material.opacity = Q.mist * 0.42; s.material.color.copy(tone.sky); busy = busy || !this.still; } }
    this.r.render(this.scene, this.cam); this.label(W, H, hover); this.frames = (this.frames || 0) + 1;
    return busy;
  }
  label(W, H, hover) {
    const live = new Set(), Q = this.q, N = this.n, v = this._v || (this._v = new Vector3());
    const boxes = [], put = (key, text, cls, x, y, z) => { if (Q.labels < 0.5) return; v.set(x, y, z).project(this.cam); const X = (v.x * 0.5 + 0.5) * W, Y = (0.5 - v.y * 0.5) * H; let t = this.tags.get(key); if (!t) { t = document.createElement("span"); this.layer.append(t); this.tags.set(key, t); t.className = cls; } if (t.textContent !== text) { t.textContent = text; t.w = t.offsetWidth; } t.className = cls; const half = (t.w || 80) / 2 + 6, px = Math.min(W - half, Math.max(half, X)), py = Math.max(44, Y), box = [px - half, py - (cls === "me" ? 48 : 36), px + half, py + 4]; if (boxes.some((b) => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1])) return; boxes.push(box); t.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) translate(-50%,-100%)`; live.add(key); };
    const at = (c, up = 0.35) => [c.x + 0.5 - N / 2, c.z + up, c.y + 0.5 - N / 2];
    for (const c of [...this.cols].sort((a, b) => !!(b.me || b.alert) - !!(a.me || a.alert))) {
      const g = this.goal(c);
      if (g.me && c.label) put("me", c.label, "me", ...at(c, 0.5)); else if (c.tag && g.open && this.p.reveal > 0.5) put(c.who, c.tag, "tag", ...at(c)); else if (c.alert && g.open) put(c.who, c.alert, "tag red", ...at(c)); else if (c.secretTag && Q.under > 0.6) put(c.who, c.secretTag, "tag red", c.x + 0.5 - N / 2, -c.d - 1, c.y + 0.5 - N / 2);
    }
    if (hover && !hover.alert && !this.goal(hover).me) { const o = this.goal(hover).open; put("hover", `${hover.who}  ${o && hover.label ? hover.label : "private"}`, "tag", ...at(hover)); }
    if (Q.cap > 0.4 && this.limitText) put("limit", this.limitText, "lim", (-Math.sign(this.cam.position.x) || 1) * N / 2, Q.ceil * CAP + 0.1, (-Math.sign(this.cam.position.z) || 1) * N / 2);
    for (const [k, t] of this.tags) if (!live.has(k)) { t.remove(); this.tags.delete(k); }
  }
}
