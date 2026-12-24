// Small block drawings in the same shape as the city.
const TONES = { plum: ["#703054", "#54213E", "#441A33"], pink: ["#F8E4ED", "#C696AB", "#AD7991"], sun: ["#FFD65C", "#E2AA26", "#B88214"], red: ["#FF7A5C", "#D63E24", "#A82814"] };
const W = 34, D = 17;
/** blocks: [x, y, height, tone]. The grid is n by n. `lid` draws a dashed limit at that height. */
export function iso(blocks, { n = 3, lid = 0, ink = "currentColor" } = {}) {
  const w = n * W * 2 + 8, top = 96, h = top + n * D * 2 + 8, ox = w / 2, g = 0.08;
  const pt = (x, y, z) => `${(ox + (x - y) * W).toFixed(1)},${(top + (x + y) * D - z).toFixed(1)}`;
  const face = (pts, fill) => `<polygon points="${pts.join(" ")}" fill="${fill}"/>`;
  const box = ([x, y, z, tone]) => { const [t, l, r] = TONES[tone], a = x + g, b = x + 1 - g, c = y + g, d = y + 1 - g;
    return face([pt(a, d, z), pt(b, d, z), pt(b, d, 0), pt(a, d, 0)], l) + face([pt(b, c, z), pt(b, d, z), pt(b, d, 0), pt(b, c, 0)], r) + face([pt(a, c, z), pt(b, c, z), pt(b, d, z), pt(a, d, z)], t); };
  const line = lid ? `<polygon points="${[pt(0, 0, lid), pt(n, 0, lid), pt(n, n, lid), pt(0, n, lid)].join(" ")}" fill="none" stroke="${ink}" stroke-width="1.6" stroke-dasharray="3 6" opacity=".7"/>` : "";
  return `<svg class="iso" viewBox="0 0 ${w} ${h}" aria-hidden="true">${[...blocks].sort((a, b) => a[0] + a[1] - b[0] - b[1]).map(box).join("")}${line}</svg>`;
}
const grid = (n, f) => Array.from({ length: n * n }, (_, i) => { const x = i % n, y = (i / n) | 0; return [x, y, ...f(x, y)]; });
export const art = {
  launch: (t = "plum") => iso(grid(3, (x, y) => (x === 1 && y === 1 ? [70, "sun"] : [7, t]))),
  tax: (t = "plum") => iso([[0, 0, 86, "sun"], [2, 0, 8, "sun"], [1, 1, 14, "sun"], [0, 2, 8, "sun"], [2, 2, 5, "sun"], [1, 0, 5, t], [0, 1, 5, t], [2, 1, 5, t], [1, 2, 5, t]]),
  rules: (t = "plum") => iso(grid(3, (x, y) => (x === 2 && y === 1 ? [1.5, "red"] : [[34, 56, 44, 22, 62, 30, 50, 26, 40][x + y * 3], t])), { lid: 66 }),
  seal: (t = "plum") => iso(grid(3, () => [30, t])),
  open: (t = "plum") => iso(grid(3, (x, y) => (x === 1 && y === 2 ? [58, "sun"] : [24, t]))),
};
