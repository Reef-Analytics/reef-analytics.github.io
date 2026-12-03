/**
 * Fleet: four haul trucks parked in a staggered line, each with its tray,
 * a cab on the front corner, big wheels and a heaped load whose height is
 * its payload. The truck under the pointer drives out of the line; its
 * neighbours roll forward a little, later and less the farther they are,
 * on the 700ms lift curve. The fullest load is bright at rest; the chosen
 * truck's tray and load take the bright stroke. The slider is the stagger.
 *
 * The pattern: discrete items (as Riffle). Tweens, a stagger by distance,
 * and a hit test on the trucks' rest positions, so a truck driving out from
 * under the pointer cannot flip the choice.
 */
const {
  Cam, facing, fit, poly, proj, prism, rings,
  tdone, tset, tval, tween, disposer, mk, pointer, put, register, solid,
} = HL;

const N = 4, L = 58, W = 28, G = 44, DRIVE = 30;
const REST = [12, 0, 18, 6];              // where each truck sits along the line at rest
const LOAD = [7, 10, 4, 8];               // heap height: the payload
const ZW = 10, RW = 10, Z0 = 14, ZT = 32; // wheel centre, wheel radius, deck, tray top
const BODY = L - 17;                      // the tray floor ends here; the canopy runs on over the cab

/** A circle standing in the x–z plane at (x, y), radius r, as a closed path. */
function disc(P, x, y, r, n) {
  const pts = [];
  for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; pts.push(P(x + r * Math.cos(a), y, ZW + r * Math.sin(a))); }
  return poly(pts);
}

/** Truck i's paths with its back edge at x = dx. */
function truck(P, front, i, dx) {
  const y0 = i * G, y1 = y0 + W, xr = dx + 13, xf = dx + L - 11;
  const [cr, ci] = rings(dx + 4, y0 + 5, dx + L - 3, y1 - 5, 2.5, 0.8);
  const [tr, ti] = rings(dx, y0, dx + BODY, y1, 3.5, 1.1);
  const [nr, ni] = rings(dx + BODY - 4, y0, dx + L, y1, 3, 0.9);
  const [lr, li] = rings(dx + 5, y0 + 4, dx + BODY - 5, y1 - 4, 9, 1.6);
  const [kr, ki] = rings(dx + BODY + 1, y1 - 12, dx + L - 2, y1 - 1, 2.4, 0.8);
  return {
    farWheels: [disc(P, xr, y0 + 2, RW, 22), disc(P, xf, y0 + 2, RW, 22)],
    chassis: prism(P, front, cr, ci, ZW - 2, Z0),
    tray: prism(P, front, tr, ti, Z0, ZT),
    load: prism(P, front, lr, li, ZT - 2, ZT + LOAD[i]),
    cab: prism(P, front, kr, ki, Z0, ZT - 6),
    canopy: prism(P, front, nr, ni, ZT - 3, ZT),
    wheels: [disc(P, xr, y1 - 2, RW, 22), disc(P, xf, y1 - 2, RW, 22)],
    hubs: [disc(P, xr, y1 - 2, 4, 12), disc(P, xf, y1 - 2, 4, 12)].join(""),
  };
}

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let stag = value;
  const C = Cam(45, 0.5, 1.45);
  const Y1 = (N - 1) * G + W;
  fit(C, [[-8, -8, -3], [L + DRIVE + 24, Y1 + 8, -3], [L + DRIVE + 24, -8, -3], [-8, Y1 + 8, -3], [0, 0, ZT + 12], [L + DRIVE + 18, 0, ZT + 12]], 200, 166);
  const P = proj(C), front = facing(C);

  // the haul road, painted first
  const g = mk("g", {}, svg);
  const [rr, ri] = rings(-8, -8, L + DRIVE + 24, Y1 + 8, 10, 2.2);
  put(solid(g), prism(P, front, rr, ri, -3, 0));

  const trucks = [];
  for (let i = 0; i < N; i++) {
    const grp = mk("g", {}, g);
    const fw = [mk("path", { class: "lo" }, grp), mk("path", { class: "lo" }, grp)];
    const chassis = solid(grp), tray = solid(grp), load = solid(grp), cab = solid(grp), canopy = solid(grp);
    const wh = [mk("path", { class: "sil" }, grp), mk("path", { class: "sil" }, grp)];
    const hubs = mk("path", { class: "nf lo" }, grp);
    trucks.push({ fw, chassis, tray, load, cab, canopy, wh, hubs, x: tween(REST[i]), drawn: NaN });
  }
  const fullest = LOAD.indexOf(Math.max(...LOAD));

  function draw(i, dx) {
    const t = trucks[i];
    if (dx === t.drawn) return;
    t.drawn = dx;
    const q = truck(P, front, i, dx);
    t.fw.forEach((el, k) => el.setAttribute("d", q.farWheels[k]));
    put(t.chassis, q.chassis); put(t.tray, q.tray); put(t.load, q.load); put(t.cab, q.cab); put(t.canopy, q.canopy);
    t.wh.forEach((el, k) => el.setAttribute("d", q.wheels[k]));
    t.hubs.setAttribute("d", q.hubs);
  }

  const B = register(stage, (_dt, now) => {
    let moving = false;
    trucks.forEach((t, i) => { draw(i, tval(t.x, now)); if (!tdone(t.x, now)) moving = true; });
    return moving;
  });
  bag.add(B.unregister);

  // hit test: each truck's REST footprint on the deck plane, which never moves
  const restC = REST.map((r, i) => P(r + L / 2, i * G + W / 2, ZT));
  function hit([x, y]) {
    let best = -1, bd = 40;
    restC.forEach((c, i) => { const d = Math.hypot(x - c[0], (y - c[1]) * 1.4); if (d < bd) { bd = d; best = i; } });
    return best;
  }

  let act = -2;
  function setActive(a) {
    if (a === act) return;
    const now = performance.now(), from = a >= 0 ? a : Math.max(act, 0);
    act = a;
    trucks.forEach((t, i) => {
      const d = Math.abs(i - from);
      const to = a < 0 ? REST[i] : REST[i] + (i === a ? DRIVE : Math.max(0, 9 - d * 4));
      tset(t.x, to, now, d * stag);
      const on = a < 0 ? i === fullest : i === a;
      t.tray.sil.classList.toggle("hi", a >= 0 && i === a);
      t.load.sil.classList.toggle("hi", on);
    });
    read.textContent = a < 0 ? "rest" : "HT0" + (a + 1);
    B.wake();
  }
  setActive(-1);

  bag.add(pointer(stage, { move: (p) => setActive(hit(p)), leave: () => setActive(-1) }));
  bag.add(() => svg.replaceChildren());

  return { set: (v) => { stag = v; }, destroy: bag.dispose };
}

hairline({
  name: "fleet",
  means: "Four haul trucks with loads heaped to their payload: the one under the pointer drives out of the line.",
  rules: [1, 2, 8, 9],
  range: [0, 50, 110],
  tour: [[170, 130], [215, 175], [255, 215], null],
  mount,
});
