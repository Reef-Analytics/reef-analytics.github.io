/**
 * Conveyor: a long belt on legs runs through a crusher with a hopper on top.
 * Lumps of every size ride in; the same pieces ride out sized and evenly
 * spaced. The belt never stops: hovering over it slows it, so one piece can be
 * followed, and the piece under the pointer takes the bright stroke. At rest
 * the hopper's lip is the bright mark. The slider is the belt's speed.
 *
 * The pattern: dilate time (as the package's Slow). One spring on the rate,
 * an ambient loop that sleeps offscreen, and a hit test on the belt's top
 * plane, which never moves.
 */
const {
  Cam, facing, fit, proj, prism, rings, unproj, spring, stepS,
  disposer, mk, pointer, put, register, solid,
} = HL;

const L = 210, BW = 22, ZB = 16, N = 14, GAP = L / N;
const K0 = 88, K1 = 122;                  // the crusher's mouth and exit, along the belt
const SLOW = 0.18;                         // the rate while the pointer is on the belt
// each lump's size: [length, width, height], uneven on purpose
const LUMPS = [[11, 13, 9], [7, 8, 6], [13, 12, 11], [9, 15, 7], [6, 7, 5], [12, 10, 10], [8, 12, 8],
  [14, 14, 9], [7, 9, 7], [10, 13, 12], [12, 9, 6], [6, 10, 8], [11, 15, 10], [9, 8, 9]];

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let speed = value;
  const C = Cam(45, 0.5, 1.45);
  fit(C, [[-8, -14, -3], [L + 8, BW + 14, -3], [L + 8, -14, -3], [-8, BW + 14, -3], [K0 - 6, -6, 58]], 200, 166);
  const P = proj(C), front = facing(C);

  const g = mk("g", {}, svg);
  const [br, bi] = rings(-8, -14, L + 8, BW + 14, 10, 2.2);
  put(solid(g), prism(P, front, br, bi, -3, 0));
  for (const x of [8, 52, 150, 196]) {
    const [lr, li] = rings(x - 3, 3, x + 3, BW - 3, 1.5, 0.6);
    put(solid(g), prism(P, front, lr, li, 0, ZB - 4));
  }
  const [er, ei] = rings(0, 0, L, BW, 6, 1.4);
  put(solid(g), prism(P, front, er, ei, ZB - 4, ZB));

  const before = mk("g", {}, g);
  const crusher = solid(g), hopper = solid(g);
  const [cr, ci] = rings(K0, -8, K1, BW + 8, 4, 1.2);
  put(crusher, prism(P, front, cr, ci, 0, 44));
  const [hr, hi] = rings(K0 - 6, -14, K1 + 6, BW + 14, 5, 1.6);
  put(hopper, prism(P, front, hr, hi, 44, 52));
  const after = mk("g", {}, g);

  const items = [];
  for (let k = 0; k < N; k++) {
    const x = L - (k + 0.5) * GAP;
    const it = { k, x, el: solid(x < K0 ? before : after) };
    items.push(it);
  }
  // keep each group painted by ascending x: the farther piece first
  const order = () => {
    for (const grp of [before, after]) {
      const els = items.filter((it) => it.el.g.parentNode === grp).sort((a, b) => a.x - b.x);
      els.forEach((it) => grp.append(it.el.g));
    }
  };
  order();

  const rate = spring(1);
  let over = null, picked = null;

  function shape(it) {
    const [l, w, h] = it.x >= K1 - 3 ? [8, 9, 6] : LUMPS[it.k];
    const x0 = it.x - l / 2, y0 = BW / 2 - w / 2;
    const [r, ri] = rings(x0, y0, x0 + l, y0 + w, it.x >= K1 - 3 ? 1.6 : 3.4, 0.8);
    return prism(P, front, r, ri, ZB, ZB + h);
  }

  function pick() {
    let best = null, bd = GAP / 2;
    if (over) for (const it of items) {
      const d = Math.abs(it.x - over[0]);
      if (it.x > K0 - 4 && it.x < K1 + 4) continue;
      if (d < bd) { bd = d; best = it; }
    }
    if (best !== picked) {
      if (picked) picked.el.sil.classList.remove("hi");
      picked = best;
      if (picked) picked.el.sil.classList.add("hi");
    }
    hopper.sil.classList.toggle("hi", !over);
    read.textContent = !over ? "rest" : !picked ? "crusher" : (picked.x >= K1 ? "sized " : "lump ") + String(picked.k + 1).padStart(2, "0");
  }

  const B = register(stage, (dt) => {
    stepS(rate, dt);
    let moved = false;
    for (const it of items) {
      it.x += speed * rate.x * dt;
      if (it.x > L - 4) { it.x -= L - 8; before.prepend(it.el.g); moved = true; }
      const inside = it.x > K0 + 3 && it.x < K1 - 3;
      if (inside && it.el.g.isConnected) it.el.g.remove();          // swallowed by the crusher
      else if (!inside && it.x >= K1 - 3 && it.el.g.parentNode !== after) { after.prepend(it.el.g); moved = true; }
      if (!inside) put(it.el, shape(it));
    }
    if (moved) order();
    pick();
    return true; // ambient: the belt always runs, and the loop sleeps offscreen
  });
  bag.add(B.unregister);

  bag.add(pointer(stage, {
    move: (p) => {
      const w = unproj(C, p[0], p[1], ZB);
      over = w[0] > -4 && w[0] < L + 4 && w[1] > -12 && w[1] < BW + 12 ? w : null;
      rate.t = over ? SLOW : 1; B.wake();
    },
    leave: () => { over = null; rate.t = 1; B.wake(); },
  }));
  bag.add(() => svg.replaceChildren());

  return { set: (v) => { speed = v; }, destroy: bag.dispose };
}

hairline({
  name: "conveyor",
  means: "Ore rides a belt through a crusher, in as uneven lumps and out as sized pieces; hovering slows the belt.",
  rules: [1, 4, 7, 9],
  range: [10, 22, 40],
  tour: [[130, 150], [270, 205], null],
  mount,
});
