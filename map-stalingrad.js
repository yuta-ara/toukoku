'use strict';
// 02 スターリングラード — 100x100. Design coords: NW origin.
// Single heightfield: the housing second floor and the east-west
// walkway are +4 terrain (roofless ruin), reached by the south ramp
// (22,65)->(22,49), crossed to the factory and descended inside it
// (81,30)->(81,49). The sealed ground floor below is rubble-filled;
// two collapsed walkway sections give ground<->upper shortcuts.
ToukokuMaps.register('stalingrad', d => {
  const p = (x, z) => ToukokuMaps.local(d, x, z);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // Plateau rect at height h, cliff fall outside the edge over 1.6m.
  function plateau(X, Z, x1, x2, z1, z2, h) {
    const dx = Math.max(x1 - X, 0, X - x2), dz = Math.max(z1 - Z, 0, Z - z2);
    return h * (1 - sstep(0, 1.6, Math.hypot(dx, dz)));
  }
  // Ramp strip between x1..x2; profile(Z) gives height along z.
  function ramp(X, Z, x1, x2, z1, z2, profile) {
    if (Z < z1 || Z > z2) return 0;
    const dx = Math.max(x1 - X, 0, X - x2);
    return profile(Z) * (1 - sstep(0, 1.8, dx));
  }

  const surface = new ToukokuMaps.Surface(d.size, (x, z) => {
    const X = x + 50, Z = z + 50;
    let h = 0;
    h = Math.max(h, plateau(X, Z, 9, 35, 12, 42, 4));            // housing 2F deck
    h = Math.max(h, plateau(X, Z, 35, 83.5, 24.5, 29.5, 4));     // walkway, width 5
    // South ramp up to the deck: +4 over z65->49 (slope .25).
    h = Math.max(h, ramp(X, Z, 19, 25, 42, 65, Z => Z <= 49 ? 4 : 4 * (65 - Z) / 16));
    // Factory interior descent: +4 at z30 to 0 at z49 (slope .21).
    h = Math.max(h, ramp(X, Z, 78.5, 83.5, 24.5, 49, Z => clamp(4 * (49 - Z) / 19.5, 0, 4)));
    // Collapsed walkway sections (rubble slopes, slope .33).
    h = Math.max(h, ramp(X, Z, 58, 63, 29.5, 41.5, Z => 4 * (41.5 - Z) / 12)); // south, to tram street
    h = Math.max(h, ramp(X, Z, 40, 45, 12.5, 24.5, Z => 4 * (Z - 12.5) / 12)); // north, to tram street
    h = Math.max(h, plateau(X, Z, 78.5, 83.5, 24.5, 31, 4));     // descent landing
    return h;
  }, { step: 1 });

  return {
    surface,
    textures: {
      ch02_bg_snow_factory: 'assets/map-textures/ch02_bg_snow_factory.webp',
      ch02_ground_snow_rubble: 'assets/map-textures/ch02_ground_snow_rubble.webp',
      ch02_prop_tram_side: 'assets/map-textures/ch02_prop_tram_side.webp',
      ch02_wall_factory_concrete: 'assets/map-textures/ch02_wall_factory_concrete.webp',
      ch02_wall_red_brick: 'assets/map-textures/ch02_wall_red_brick.webp',
      common_prop_red_phone: 'assets/map-textures/common_prop_red_phone.webp'
    },
    groundTexture: 'ch02_ground_snow_rubble',
    skyTexture: 'ch02_bg_snow_factory',
    env: { weather: 'snowfog', fog: [0x66788c, 55, 108], bg: 0x46566a,
      hemiSky: 0xc2d2e2, hemiGround: 0x6c7880, hemiInt: 2.35,
      moon: 0xe8f0f8, moonInt: 2.1, floor: 'concrete', toward: .5, kinds: {} },
    player: p(53, 88), boss: p(48, 49),
    enemies: [p(16, 28), p(78, 62), p(37, 27)],
    dress(api) {
      const M = (id, c, rx = 2, ry = 2) => api.material(id, c, rx, ry);
      const brick = M('ch02_wall_red_brick', 0xa88476, 3, 2),
        brickDark = M('ch02_wall_red_brick', 0x6e564c, 3, 2),
        conc = M('ch02_wall_factory_concrete', 0x9aa0a4, 3, 2),
        concDark = M('ch02_wall_factory_concrete', 0x646a6e, 2, 2),
        tramMat = M('ch02_prop_tram_side', 0xb8bcc0, 1, 1),
        snow = M('ch02_ground_snow_rubble', 0xd6dde4, 2, 2),
        rust = M('rusty_metal_02', 0x8a5c42, 2, 1),
        steel = M('rusty_metal_02', 0x5c6066, 1, 2),
        shutter = M('rusted_shutter', 0x7a6a5c, 2, 2),
        darkWin = M('denim_fabric', 0x141c26, 1, 1),
        furnaceGlow = M('ceiling', 0xff7a30, 1, 1),
        lampGlow = M('ceiling', 0xffd9a0, 1, 1),
        phoneMat = M('common_prop_red_phone', 0xffffff, 1, 1),
        water = M('denim_fabric', 0x22384c, 2, 6),
        wood = M('japanese_wooden_wall', 0x6a5844, 2, 1);

      const B = (w, h, dep, X, Z, mat, o = {}) => { const q = p(X, Z); return api.box(w, h, dep, q.x, q.z, mat, o); };
      const CYL = (rt, rb, h, X, Z, mat, o = {}) => { const q = p(X, Z); return api.cylinder(rt, rb, h, q.x, q.z, mat, o); };
      const SPH = (r, X, y, Z, mat, o = {}) => { const q = p(X, Z); return api.sphere(r, q.x, y, q.z, mat, o); };
      const PLN = (w, dep, X, Z, mat, y = .04) => { const q = p(X, Z); return api.plane(w, dep, q.x, q.z, mat, { y }); };
      const floorY = (X, Z) => { const q = p(X, Z); return api.floor(q.x, q.z); };

      function wallX(Z, x1, x2, h, mat, open = [], o = {}) {
        const y0 = o.y0 || 0, t = o.t || .7;
        let cur = x1; const segs = [];
        for (const [c, w, dh = 3.4] of [...open].sort((a, b) => a[0] - b[0])) {
          if (c - w / 2 > cur) segs.push([cur, c - w / 2]);
          if (h > dh) B(w, h - dh, t, c, Z, mat, { y: y0 + (h + dh) / 2, collide: false, occlude: true });
          cur = Math.max(cur, c + w / 2);
        }
        if (cur < x2) segs.push([cur, x2]);
        for (const [a, b] of segs) B(b - a, h, t, (a + b) / 2, Z, mat, { y: y0 + h / 2 });
      }
      function wallZ(X, z1, z2, h, mat, open = [], o = {}) {
        const y0 = o.y0 || 0, t = o.t || .7;
        let cur = z1; const segs = [];
        for (const [c, w, dh = 3.4] of [...open].sort((a, b) => a[0] - b[0])) {
          if (c - w / 2 > cur) segs.push([cur, c - w / 2]);
          if (h > dh) B(t, h - dh, w, X, c, mat, { y: y0 + (h + dh) / 2, collide: false, occlude: true });
          cur = Math.max(cur, c + w / 2);
        }
        if (cur < z2) segs.push([cur, z2]);
        for (const [a, b] of segs) B(t, h, b - a, X, (a + b) / 2, mat, { y: y0 + h / 2 });
      }
      // Rubble pile: squashed snow mound + low cover block.
      function rubble(X, Z, s = 1, ry = 0) {
        const y = floorY(X, Z);
        SPH(1.6 * s, X, y + .25 * s, Z, snow, { sy: .42, seg: 10 });
        B(2.6 * s, 1, 1.2 * s, X, Z, brickDark, { y: y + .5, ry, low: true });
      }
      function phone(X, Z, ry) {
        B(.85, 1.5, .3, X, Z, steel, { y: 1.55, ry, collide: false, ao: false });
        const dx = Math.sin(ry) * .22, dz = Math.cos(ry) * .22;
        B(.66, 1.15, .1, X + dx, Z + dz, phoneMat, { y: 1.55, ry, collide: false, ao: false });
        B(1.05, .1, .7, X + dx, Z + dz, concDark, { y: 2.45, ry, collide: false, ao: false });
      }

      /* ---- perimeter: ruined facades N/W, river wall E, wagons S ---- */
      for (let n = 0; n < 10; n++) {
        const m = 5 + n * 10;
        B(10.4, 8, 3.6, m, 1.8, n % 2 ? brickDark : concDark, { y: 3.4 });   // north
        B(3.6, 8, 10.4, 1.8, m, n % 2 ? concDark : brickDark, { y: 3.4 });   // west
        B(3.2, 3.4, 10.4, 95.4, m, conc, { y: 1.4 });                          // east embankment
      }
      PLN(5.5, 100, 98, 50, water, .12);                                       // river strip
      for (const [X, ry] of [[14, .04], [38, -.03], [62, .05], [86, -.04]]) { // overturned wagons, south
        B(21, 3.6, 4.2, X, 96.4, rust, { y: 1.7, ry, rz: .1 });
        B(21.4, .5, 4.6, X, 96.4, steel, { y: 3.7, ry, collide: false, ao: false });
      }
      for (let i = 0; i < 16; i++) {                                           // dark window holes, N/W facades
        const t = 8 + i * 5.8;
        B(1.6, 2.1, .15, t, 3.68, darkWin, { y: 4.6, collide: false, ao: false });
        B(.15, 2.1, 1.6, 3.68, t, darkWin, { y: 4.6, collide: false, ao: false });
      }

      /* ---- housing (22,27) 26x30: sealed 1F, open ruined 2F deck ---- */
      // Ground-floor facade below the deck edge (doors rubble-sealed).
      wallX(12, 9, 35, 4.2, brick); wallX(42, 9, 19, 4.2, brick); wallX(42, 25, 35, 4.2, brick);
      wallZ(9, 12, 42, 4.2, brick); wallZ(35, 12, 42, 4.2, brick);
      for (const X of [13, 18, 23]) B(1.5, 1.9, .14, X, 11.6, darkWin, { y: 2.4, collide: false, ao: false });
      for (const Z of [18, 27, 36]) {
        B(.14, 1.9, 1.5, 8.6, Z, darkWin, { y: 2.4, collide: false, ao: false });
        B(.14, 1.9, 1.5, 35.4, Z, darkWin, { y: 2.4, collide: false, ao: false });
      }
      rubble(15, 43.5, 1.1, .3); rubble(30, 43.5, 1, -.2);                     // sealed south doors
      // Ruined second-floor walls on the deck (y0=4), gaps at ramp/corridor/collapse.
      wallX(12.4, 9.4, 34.6, 2.4, brick, [[18, 5, 2.4]], { y0: 4, t: .55 });
      wallX(41.6, 9.4, 19, 2.2, brick, [], { y0: 4, t: .55 });
      wallX(41.6, 25, 34.6, 2.2, brick, [[30, 4, 2.2]], { y0: 4, t: .55 });
      wallZ(9.4, 12.4, 41.6, 2.6, brick, [[27, 6, 2.6]], { y0: 4, t: .55 });
      wallZ(34.6, 12.4, 24.5, 2.4, brick, [], { y0: 4, t: .55 });
      wallZ(34.6, 29.5, 41.6, 2.4, brick, [[36, 4, 2.4]], { y0: 4, t: .55 });
      // Interior partition stubs and broken columns on the deck.
      wallZ(22, 14, 24, 2.2, brickDark, [[19, 3.6, 2.2]], { y0: 4, t: .5 });
      wallX(33, 11, 21, 2, brickDark, [[16, 3.6, 2]], { y0: 4, t: .5 });
      for (const [X, Z, h] of [[14, 20, 3.4], [30, 20, 2.6], [14, 37, 2.8], [30, 37, 3.8]])
        CYL(.34, .4, h, X, Z, conc, { y: 4 + h / 2, collide: true, seg: 8 });
      rubble(26, 16, .9, .4); rubble(13, 31, .9, -.3);
      // South ramp side walls and rubble (ramp terrain x19-25, z42-65).
      for (let i = 0; i < 5; i++) {
        const Z = 47 + i * 4, y = floorY(22, Z);
        B(.7, 1.6, 4.2, 18.6, Z, brickDark, { y: y + .55 });
        B(.7, 1.6, 4.2, 25.4, Z, brickDark, { y: y + .55 });
      }
      rubble(16.5, 58, 1, .2); rubble(28, 62, 1.1, -.4); rubble(14, 68, 1.2, .1);

      /* ---- walkway deck z24.5-29.5, x35-83.5 at +4 ---- */
      B(49, .35, 5.6, 59, 27, concDark, { y: 3.68, collide: false, occlude: true, ao: false }); // slab underside
      for (let X = 39; X <= 79; X += 8) for (const Z of [25.2, 28.8])
        CYL(.34, .42, 3.7, X, Z, steel, { y: 1.85, collide: true, seg: 8 });  // supports
      // Parapets (h1) with gaps at the two collapsed sections.
      const parapet = (Z, x1, x2) => B(x2 - x1, 1, .45, (x1 + x2) / 2, Z, conc, { y: 4.5 });
      parapet(24.85, 35.5, 40); parapet(24.85, 45, 83);                         // north, gap x40-45
      parapet(29.15, 35.5, 58); parapet(29.15, 63, 78.5);                       // south, gap x58-63
      // Collapsed-section rubble on the slopes.
      rubble(60.5, 35, 1, .3); rubble(42.5, 18.5, 1, -.2);
      // Mid-walkway cover is deliberately absent; end stubs only.
      B(2.8, 1.1, 1, 52, 25.6, brickDark, { y: 4.55, low: true });

      /* ---- factory (78,45) 28x42, walls h9, holes W z35/z57, S entry ---- */
      wallZ(64, 24, 66, 9, conc, [[35, 7, 5], [57, 7, 5]]);                     // west, two breaches
      B(.8, 4.1, 5.6, 64, 27, conc, { y: 2.05 });                               // fill below walkway entry
      B(.8, 1.6, 5.6, 64, 27, conc, { y: 8.2, collide: false, occlude: true }); // lintel above it
      wallX(24, 64, 92, 9, conc, [[87, 6, 4.5]]);                               // north, door to garage
      wallX(66, 64, 92, 9, conc, [[78, 8, 5.5]]);                               // south loading entry
      wallZ(92, 24, 66, 9, concDark, [[45, 6, 4]]);                             // east, river-side breach
      // Partial roof slabs (open centre), steel trusses.
      B(28, .45, 9, 78, 28.5, concDark, { y: 9.2, collide: false, occlude: true, ao: false });
      B(28, .45, 8, 78, 62, concDark, { y: 9.2, collide: false, occlude: true, ao: false });
      for (const Z of [36, 45, 54]) B(27, .5, .6, 78, Z, steel, { y: 8.6, collide: false, occlude: true, ao: false });
      for (const [X, Z] of [[70, 32], [70, 45], [70, 58], [88, 45], [88, 58]])
        CYL(.36, .44, 8.6, X, Z, steel, { y: 4.3, collide: true, seg: 8 });
      // Chimney and furnace block with residual glow.
      CYL(1.5, 2.3, 17, 89.5, 34, brickDark, { y: 8.5, collide: true, seg: 12 });
      CYL(1.7, 1.7, .8, 89.5, 34, concDark, { y: 17.2, seg: 12 });
      B(3, 4.6, 11, 72, 50, brick, { y: 2.3 });                                 // furnace wall (cover)
      B(.2, 1.8, 3.2, 70.4, 50, furnaceGlow, { y: 1.5, collide: false, ao: false });
      B(6, 3.4, 5, 87, 52, brickDark, { y: 1.7 });                              // furnace body
      B(.2, 1.4, 2.2, 83.9, 52, furnaceGlow, { y: 1.3, collide: false, ao: false });
      // Interior descent ramp side walls (terrain x78.5-83.5, z30-49).
      for (let i = 0; i < 5; i++) {
        const Z = 33 + i * 3.6, y = floorY(81, Z);
        B(.6, 1.5, 3.8, 78.1, Z, concDark, { y: y + .5 });
        B(.6, 1.5, 3.8, 83.9, Z, concDark, { y: y + .5 });
      }
      rubble(68, 40, 1.1, .2); rubble(68, 62, 1, -.3); rubble(88, 38, .9, .5);
      for (const [X, Z] of [[67, 28], [90, 62], [75, 63]]) B(2.2, 1.6, 2.2, X, Z, shutter, { y: .8, ry: X * .07 });

      /* ---- tram street x46-57, tram (39,72) 5x15, stop + phone ---- */
      for (const X of [48.2, 49.8, 53.2, 54.8]) PLN(.28, 88, X, 50, steel, .045); // rails
      for (let Z = 8; Z <= 92; Z += 4) PLN(8.6, .5, 51.5, Z, wood, .035);       // sleepers
      // Tram body west of the street, side texture, dark window band.
      B(5, 3.1, 15, 39, 72, tramMat, { y: 2.05 });
      B(5.4, .45, 15.5, 39, 72, concDark, { y: 3.85, collide: false, occlude: true, ao: false });
      B(.14, 1.05, 13.6, 41.56, 72, darkWin, { y: 2.85, collide: false, ao: false });
      B(.14, 1.05, 13.6, 36.44, 72, darkWin, { y: 2.85, collide: false, ao: false });
      for (const Z of [66.5, 77.5]) B(3.6, .9, 3, 39, Z, steel, { y: .45, low: true });
      SPH(.26, 39, 2.2, 64.3, lampGlow, { seg: 8 });                            // headlamp
      // Tram stop shelter east of P; phone on its back wall.
      wallZ(61, 80, 88, 2.7, conc, [], { t: .5 });
      B(3.4, .3, 9, 59.6, 84, concDark, { y: 3, collide: false, occlude: true, ao: false });
      for (const Z of [80.6, 87.4]) CYL(.12, .14, 3, 58.2, Z, steel, { y: 1.5, collide: true, seg: 6 });
      B(.5, .45, 6.5, 60.2, 84, wood, { y: .55, low: true });                   // bench
      phone(60.55, 82.6, -Math.PI / 2);
      // Street cover: barricades, poles, craters.
      B(4.6, 1.05, 1.1, 48, 60, brickDark, { y: .53, low: true });
      B(4.6, 1.05, 1.1, 55.5, 60, brickDark, { y: .53, low: true });
      B(4.2, 1.05, 1.1, 51.5, 38, brickDark, { y: .53, ry: .25, low: true });
      rubble(44, 52, 1.1, .4); rubble(59, 44, 1, -.2); rubble(44, 84, 1, .1);
      for (const [X, Z] of [[45, 18], [58, 34], [45, 66], [58, 74]]) {
        CYL(.09, .12, 5.4, X, Z, steel, { y: 2.7, collide: true, seg: 6 });
        B(1.8, .16, .16, X, Z, steel, { y: 5.2, collide: false, ao: false });
      }
      for (const [X, Z] of [[51, 70], [47, 30], [55, 54]]) PLN(5.5, 5.5, X, Z, concDark, .03);

      /* ---- NE garage, SE cargo yard, SW collapse slope dressing ---- */
      wallX(8.5, 70, 90, 3.6, conc, [[80, 7, 3]]);
      wallZ(70, 8.5, 20, 3.6, conc, [[14, 5, 3]]);
      wallZ(90, 8.5, 20, 3.6, concDark);
      B(21, .4, 6, 80, 11.5, concDark, { y: 3.9, collide: false, occlude: true, ao: false });
      B(2.4, 1.7, 6.5, 84, 16.5, rust, { y: 1.15, ry: .12 });                   // wrecked truck
      B(2.3, 1.5, 2, 84.4, 12.6, steel, { y: 1.05, ry: .12 });
      rubble(74, 17, 1, .3);
      for (const [X, Z, ry] of [[70, 76, .1], [78, 84, -.06], [88, 76, .05], [70, 88, 0]]) {
        B(7, 2.8, 3, X, Z, shutter, { y: 1.4, ry });                            // cargo containers
      }
      for (const X of [74, 84]) PLN(.28, 26, X, 80, steel, .045);               // yard rails
      rubble(82, 70, 1.1, -.3); rubble(64, 88, 1, .2);
      rubble(12, 52, 1.2, .4); rubble(12, 72, 1.1, -.2); rubble(30, 78, 1, .3);  // SW rubble field
      B(6, 2.2, 1, 14, 62, brick, { y: 1.1, ry: .35 });                         // fallen wall slab
      B(5, 1.8, 1, 28, 70, brickDark, { y: .9, ry: -.5 });
    }
  };
});
