// Loads the 3D city when the browser can draw it, and the flat one when it can't. Same calls either way.
import { City } from "./city.js";
let gl; const can3D = () => { if (gl === undefined) try { const c = document.createElement("canvas").getContext("webgl2"); gl = !!c; c?.getExtension("WEBGL_lose_context")?.loseContext(); } catch { gl = false; } return gl; };
export class Stage {
  constructor(canvas, cols, mode, limitText, opts = {}) {
    this.a = [cols, mode, limitText]; this.view = { ...opts.view }; this.canvas = canvas;
    const flat = () => { if (this.dead) return; this.real = new City(canvas, ...this.a); canvas.classList.add("ready"); };
    if (!can3D()) return void flat();
    import("./city3d.js").then(({ City3D }) => { if (this.dead) return; this.real = new City3D(canvas, ...this.a, { ...opts, view: this.view }); canvas.classList.add("ready"); this.onready?.(); }).catch((e) => { console.error(e); if (!this.real) flat(); });
  }
  setCols(c) { this.a[0] = c; this.real?.setCols(c); }
  setMode(m) { this.a[1] = m; this.real?.setMode(m); }
  set limitText(t) { this.a[2] = t; if (this.real) { this.real.limitText = t; this.real.wake(); } }
  set(view, now) { Object.assign(this.view, view); this.real?.set?.(view, now); }
  pick() { return this.real?.pick?.() || null; }
  destroy() { this.dead = true; this.real?.destroy(); }
}
export { sampleCols } from "./city.js";
