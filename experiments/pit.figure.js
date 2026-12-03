/**
 * Pit: an open pit cut into a rounded block of ground. Every cell of the
 * block is a column whose top is a bench level: the pit steps down in rings
 * from the rim to an off-centre floor, with a haul ramp cut into one wall.
 * The pointer digs: the cells near it step down below their bench, each on
 * its own spring, falling off with distance. The bench under the pointer
 * takes the bright stroke; at rest a dot mark sits on the pit floor. The
 * slider is the dig radius, in cells.
 *
 * The pattern: a continuous field (as Terrain), with heights quantised into
 * benches so the rest pose reads as a pit, not a dune.
 */
const {
  Cam, clamp, facing, fit, prism, proj, rings, unproj, spring, stepS,
  flatDot, mk, place, pointer, put, register, disposer, solid,
} = HL;

const N = 10, CELL = 12, FOOT = 11.4, TOP = 40, FLOOR = 4, STEP = 6, BENCHES = 4, DIG = 18, EXT = N * CELL, PB = 6;
const CX = 4.6, CY = 4.4; // the pit's floor, in cells: off centre
/** The uncut ground: a hillside falling toward the viewer, so the pit opens to the eye. */
const ground = (i, j) => TOP - 1.55 * (i + j);

/** The bench a cell stands on: 0 is the floor, BENCHES the uncut ground. */
function bench(i, j) {
  const d = Math.hypot((i - CX) / 1.15, (j - CY) / 0.9);
  let b = clamp(Math.floor(d / 1.05), 0, BENCHES);
  if (j === 8 && i >= 3 && i <= 6) b = Math.min(b, 1 + Math.floor((i - 3) * 0.75)); // the ramp
  return b;
}

/** The share of the dig at u radii from the pointer: 1 → .3 at 45% → 0 at the edge. */
const falloff = (u) => (u <= 0.45 ? 1 - (u / 0.45) * 0.7 : u <= 1 ? 0.3 * (1 - (u - 0.45) / 0.55) : 0);

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  const C = Cam(45, 0.5, 1.75);
  fit(C, [[-5, -5, -PB], [EXT + 5, EXT + 5, -PB], [EXT + 5, -5, -PB], [-5, EXT + 5, -PB], [0, 0, TOP]], 200, 166);
  const P = proj(C), front = facing(C);
  let R = value * CELL, over = null;

  const g = mk("g", {}, svg), cols = [];
  const [pr, pi] = rings(-5, -5, EXT + 5, EXT + 5, 9, 2.2);
  put(solid(g), prism(P, front, pr, pi, -PB, 0));
  for (let s = 0; s <= 2 * (N - 1); s++) for (let i = 0; i < N; i++) {
    const j = s - i;
    if (j < 0 || j >= N) continue;
    const b = bench(i, j), cut = FLOOR + b * STEP, g0 = ground(i, j);
    const rb = cut < g0 ? b : BENCHES, h0 = Math.max(3, Math.min(cut, g0));
    const x0 = i * CELL + (CELL - FOOT) / 2, y0 = j * CELL + (CELL - FOOT) / 2;
    const [ring, inner] = rings(x0, y0, x0 + FOOT, y0 + FOOT, 2.2, 0.8);
    cols.push({ i, j, b: rb, h0, ring, inner, sp: spring(h0, { eps: 0.04 }), el: solid(g), drawn: NaN, lit: false });
  }

  // The mark: a 2 × 2 of dots on the pit floor at rest, or on the cell under the pointer.
  const mark = mk("g", {}, g), md = [];
  for (let k = 0; k < 4; k++) md.push(flatDot(mark, C, 0.6, k === 0 ? "dot" : "dot m"));
  const floor = cols.find((c) => c.i === Math.round(CX) && c.j === Math.round(CY));
  const byCell = new Map();
  cols.forEach((c) => byCell.set(c.i + "," + c.j, c));
  let mc = null, want = floor, hiBench = -1;

  function drawMark() {
    if (want !== mc) { mc = want; mc.el.g.after(mark); }
    const cx = (mc.i + 0.5) * CELL, cy = (mc.j + 0.5) * CELL, h = Math.max(0.6, mc.sp.x);
    md.forEach((el, k) => place(el, P(cx + ((k % 2) - 0.5) * 3, cy + (Math.floor(k / 2) - 0.5) * 3, h)));
  }
  function drawCol(c) {
    const h = Math.max(0.6, c.sp.x), lit = c.b === hiBench;
    if (h === c.drawn && lit === c.lit) return;
    c.drawn = h; c.lit = lit;
    put(c.el, prism(P, front, c.ring, c.inner, 0, h));
    c.el.sil.classList.toggle("hi", lit);
  }

  const B = register(stage, (dt) => {
    let m = false;
    for (const c of cols) { if (stepS(c.sp, dt)) m = true; drawCol(c); }
    drawMark();
    return m;
  });
  bag.add(B.unregister);

  function retarget() {
    let cell = null;
    if (over) {
      const i = Math.floor(over[0] / CELL), j = Math.floor(over[1] / CELL);
      if (i >= 0 && i < N && j >= 0 && j < N) cell = byCell.get(i + "," + j);
    }
    for (const c of cols) {
      if (!cell) { c.sp.t = c.h0; continue; }
      const dx = (c.i + 0.5) * CELL - over[0], dy = (c.j + 0.5) * CELL - over[1];
      c.sp.t = Math.max(1.5, c.h0 - DIG * falloff(Math.hypot(dx, dy) / R));
    }
    if (cell) { want = cell; hiBench = cell.b; read.textContent = cell.b === BENCHES ? "rim" : cell.b === 0 ? "floor" : `bench ${cell.b}`; }
    else { want = floor; hiBench = -1; read.textContent = "rest"; }
    B.wake();
  }

  bag.add(pointer(stage, {
    move: (p) => { over = unproj(C, p[0], p[1], FLOOR + 2 * STEP); retarget(); },
    leave: () => { over = null; retarget(); },
  }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { R = v * CELL; if (over) retarget(); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "pit",
  means: "An open pit stepped into benches: the ground near the pointer is dug a step deeper.",
  rules: [1, 3, 5, 9],
  range: [1.5, 2.5, 4],
  tour: [[150, 150], [250, 170], [200, 215], null],
  mount,
});
