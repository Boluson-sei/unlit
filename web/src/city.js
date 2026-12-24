// The city: one block per holder. What rises depends on who is looking.
const CAP = 3.3, FLAT = 0.85;
export const MODES = {
  public: { bg: [227, 191, 207], top: [248, 228, 237], l: [198, 150, 171], r: [173, 121, 145], ink: "#3A142C", css: "#E3BFCF" },
  holder: { bg: [58, 20, 44], top: [112, 48, 84], l: [84, 33, 62], r: [68, 26, 51], ink: "#FBEFF5", css: "#3A142C" },
  project: { bg: [247, 201, 72], top: [118, 42, 84], l: [78, 25, 55], r: [54, 16, 38], ink: "#2E0F23", css: "#F7C948" },
};
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (c) => `rgb(${c.map(Math.round).join(",")})`;

export class City {
  /** cols: [{ who, share, label, me, insider }] where share is amount / limit, or null when unknown */
  constructor(canvas, cols, mode, limitText) {
    this.el = canvas; this.mode = mode; this.limitText = limitText; this.yaw = this.ty = 0.785;
    this.pal = { ...MODES[mode] };
    this.setCols(cols);
    this.mq = matchMedia("(prefers-reduced-motion: reduce)");
    this.ro = new ResizeObserver(() => this.wake()); this.ro.observe(canvas);
    this.host = canvas.parentElement;
    this.move = (e) => { const b = canvas.getBoundingClientRect(); this.px = e.clientX - b.left; this.py = e.clientY - b.top; this.ty = 0.785 + (this.px / b.width - 0.5) * 0.34; this.wake(); };
    this.leave = () => { this.px = undefined; this.ty = 0.785; this.wake(); };
    this.host.addEventListener("pointermove", this.move); this.host.addEventListener("pointerleave", this.leave);
    document.fonts?.ready.then(() => this.wake());
    this.wake();
  }
  setCols(cols) {
    this.n = Math.max(3, Math.ceil(Math.sqrt(cols.length)));
    const old = new Map((this.cols || []).map((c) => [c.who, c]));
    this.cols = cols.map((c, i) => { const p = old.get(c.who); return { ...c, x: Math.floor(i / this.n), y: i % this.n, z: p?.z ?? FLAT, r: p?.r ?? 0, dip: 0, red: p?.red ?? 0 }; });
    this.wake?.();
  }
  setMode(mode) { this.mode = mode; this.wake(); }
  destroy() { cancelAnimationFrame(this.raf); this.raf = -1; this.ro.disconnect(); this.host.removeEventListener("pointermove", this.move); this.host.removeEventListener("pointerleave", this.leave); }
  wake() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; if (this.frame()) this.wake(); }); }
  target(c) {
    const shown = c.share != null && (this.mode === "project" || (this.mode === "holder" && c.me));
    if (!shown) return [FLAT, 0, 0];
    return [Math.max(0.03, Math.min(1, c.share) * CAP), 1, c.alert || c.over ? 1 : 0];
  }
  frame() {
    const el = this.el, W = el.clientWidth, H = el.clientHeight, d = Math.min(2, devicePixelRatio || 1), N = this.n;
    if (!W || !H) return false;
    if (el.width !== Math.round(W * d) || el.height !== Math.round(H * d)) { el.width = Math.round(W * d); el.height = Math.round(H * d); }
    const g = el.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
    const jump = this.mq.matches, M = MODES[this.mode]; let busy = false;
    const ease = (a, b, k) => { if (jump || Math.abs(b - a) < 0.002) return b; busy = true; return a + (b - a) * k; };
    for (const k of ["top", "l", "r"]) this.pal[k] = this.pal[k].map((v, i) => { const n = M[k][i]; if (jump || Math.abs(n - v) < 0.6) return n; busy = true; return v + (n - v) * 0.09; });
    this.yaw = ease(this.yaw, this.ty, 0.08);
    const wide = W > 820, room = wide ? W * 0.72 : W * 0.94;
    const s = Math.min(room / (N * 1.415), wide ? 110 : 62, (H - (wide ? 230 : 120)) / (N * 0.71 + CAP * 0.86));
    const cx = wide ? W * 0.645 : W / 2, cy = wide ? H * 0.6 : H * 0.6;
    const co = Math.cos(this.yaw), si = Math.sin(this.yaw);
    const pr = (x, y, z) => { const X = x - N / 2, Y = y - N / 2; return [cx + (X * co - Y * si) * s, cy + (X * si + Y * co) * s * 0.5 - z * s * 0.86]; };
    const poly = (pts, fill) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fillStyle = fill; g.fill(); };
    let near = null, best = s * 0.62;
    if (this.px !== undefined) for (const c of this.cols) { const p = pr(c.x + 0.5, c.y + 0.5, c.z), q = Math.hypot(p[0] - this.px, (p[1] - this.py) * 1.6); if (q < best) { best = q; near = c; } }
    const corners = (z) => [pr(0, 0, z), pr(N, 0, z), pr(N, N, z), pr(0, N, z)], top = corners(CAP), base = corners(0);
    const dashed = (fn) => { g.strokeStyle = M.ink; g.globalAlpha = 0.4; g.lineWidth = 1.2; g.setLineDash([3, 6]); g.beginPath(); fn(); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; };
    dashed(() => { g.moveTo(...top[3]); g.lineTo(...top[0]); g.lineTo(...top[1]); g.moveTo(...top[0]); g.lineTo(...base[0]); });
    const me = this.cols.find((c) => c.me), night = this.mode === "holder", gap = 0.09;
    for (const c of this.cols) {
      const [tz, tr, tred] = this.target(c);
      c.z = ease(c.z, tz, c.me || c.alert ? 0.13 : 0.06 + 0.05 * ((c.x + c.y) / (2 * N))); c.r = ease(c.r, tr, 0.1); c.red = ease(c.red, tred, 0.2);
      const q0 = near && !c.me ? Math.hypot(c.x - near.x, c.y - near.y) : 9; c.dip = ease(c.dip, 0.34 * Math.exp((-q0 * q0) / 3), 0.14);
      const z = Math.max(0.02, c.z - c.dip * Math.min(1, c.z)), a = c.x + gap, b = c.x + 1 - gap, e = c.y + gap, f = c.y + 1 - gap;
      let T = this.pal.top, L = this.pal.l, R = this.pal.r;
      if (c.me) { T = mix(T, [255, 214, 92], c.r); L = mix(L, [226, 170, 38], c.r); R = mix(R, [184, 130, 20], c.r); }
      else if (night && me) { const q = Math.hypot(c.x - me.x, c.y - me.y), k = me.r * Math.exp((-q * q) / 6); T = mix(T, [255, 206, 96], 0.6 * k); L = mix(L, [226, 150, 60], 0.3 * k); R = mix(R, [200, 120, 50], 0.3 * k); }
      else if (c.r > 0.01) T = mix(T, [240, 120, 150], (c.share || 0) * 0.5 * c.r);
      if (c.red > 0.01) { T = mix(T, [255, 122, 92], c.red); L = mix(L, [214, 62, 36], c.red); R = mix(R, [168, 40, 20], c.red); }
      poly([pr(a, f, z), pr(b, f, z), pr(b, f, 0), pr(a, f, 0)], rgb(L));
      poly([pr(b, e, z), pr(b, f, z), pr(b, f, 0), pr(b, e, 0)], rgb(R));
      poly([pr(a, e, z), pr(b, e, z), pr(b, f, z), pr(a, f, z)], rgb(T));
    }
    dashed(() => { g.moveTo(...top[1]); g.lineTo(...top[2]); g.lineTo(...top[3]); for (const i of [1, 2, 3]) { g.moveTo(...top[i]); g.lineTo(...base[i]); } });
    const font = "'Archivo Variable', system-ui, sans-serif";
    g.fillStyle = M.ink; g.font = `500 15px ${font}`; g.textAlign = "left"; g.fillText(this.limitText, top[0][0] + 14, top[0][1] + 2);
    const tag = (c, text, big) => {
      const p = pr(c.x + 0.5, c.y + 0.5, c.z); g.font = `${big ? 700 : 600} ${big ? 24 : 15}px ${font}`;
      const w = g.measureText(text).width + (big ? 32 : 22), h = big ? 46 : 32, x = Math.min(W - w - 8, Math.max(8, p[0] - w / 2)), y = Math.max(4, p[1] - h - s * 0.32);
      g.fillStyle = big ? "#FFD65C" : M.ink; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill();
      g.fillStyle = big ? "#1D1A08" : M.css; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, x + w / 2, y + h / 2 + 1); g.textBaseline = "alphabetic";
    };
    if (night && me?.share != null) tag(me, me.label, true);
    if (this.mode === "project") for (const c of this.cols) if (c.alert) tag(c, c.alert);
    if (near && !near.alert && !(night && near.me && near.share != null)) tag(near, near.who + "  " + (this.mode === "project" && near.share != null ? near.label : "private"));
    return busy;
  }
}

/** Made-up holders for the home page. */
export function sampleCols() {
  const N = 13, cols = [];
  for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) {
    const w = Math.sin(x * 0.62 + 1.1) * Math.cos(y * 0.55 - 0.4) + 0.55 * Math.sin((x * 7 + y * 13) * 1.7);
    let a = Math.round(14 + 72 * Math.min(1, Math.max(0, (w + 1.4) / 2.9)));
    const me = x === 8 && y === 7, bad = x === 11 && y === 4, insider = bad || (x === 3 && y === 9) || (x === 5 && y === 2);
    if (me) a = 84; if (insider) a = 21;
    const hex = (n, l) => n.toString(16).padStart(l, "0");
    cols.push({ who: `0x${hex((x * 53 + y * 97 + 41) % 256, 2)}…${hex((x * 811 + y * 377 + 99) % 4096, 3)}`, amount: a, share: a / 100, label: `0.0${a} BNB`, me, bad, insider });
  }
  return cols;
}
