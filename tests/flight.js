const assert = require('node:assert/strict');
const input = {
  held: new Set(),
  has(t) {
    return this.held.has(t);
  },
  label: (t) => t,
  hints: true,
};
const v = Object.create(Renderer.prototype);
Object.assign(v, {
  w: 1360,
  h: 800,
  blocks: Array(8).fill({}),
  unit: 1,
  cover: { naturalWidth: 0 },
  el: { width: 1360, height: 800 },
});
Math.random = randomSeed(19718);
function create(n = 5, lev = 1, practice = true, mode = 'free') {
  input.held.clear();
  const g = new Match(practice, input, v, () => {}, n, lev, mode);
  v.start(g);
  return g;
}
function step(g, n = 1) {
  for (let i = 0; i < n; i++) {
    g.tick(0.01);
    v.camera(g, 0.01);
  }
}
