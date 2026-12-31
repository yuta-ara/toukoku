'use strict';
// 01 犬鳴村 — 100x100. Design coords: NW origin, x east, z south.
// Single heightfield: the +6 ridge east (x70-95) is terrain; the old
// tunnel and its west branch are carved trenches at h=0 roofed with
// occluding slabs, so the ridge road and the tunnel never share a floor.
ToukokuMaps.register('inunaki', d => {
  const p = (x, z) => ToukokuMaps.local(d, x, z);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;
  function segDist(X, Z, ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
    const t = L ? clamp(((X - ax) * dx + (Z - az) * dz) / L, 0, 1) : 0;
    return Math.hypot(X - (ax + dx * t), Z - (az + dz * t));
  }
  const polyDist = (X, Z, pts) => Math.min(...pts.slice(1).map((q, i) =>
    segDist(X, Z, pts[i][0], pts[i][1], q[0], q[1])));

  const TUNNEL = [[78, 86], [78, 81], [84, 54], [78, 24], [78, 19]];
  const BRANCH = [[84, 54], [64, 54], [60, 54]];
  const OLDROAD = [[66, 86], [66, 82], [74, 59], [74, 41], [68, 28], [63, 21]];
  const VALLEY_S = [[78, 81], [66, 85], [57, 87]];
  const VALLEY_N = [[78, 24], [66, 21], [57, 21]];

  const surface = new ToukokuMaps.Surface(d.size, (x, z) => {
    const X = x + 50, Z = z + 50;
    // Ridge plateau +6 in the east, walkable west slope (6 over 12m).
    let h = 6 * sstep(57, 78, X);
    // Surface old road along the ridge shoulder: 0 at both ends, +6
    // through the middle, ramps of 18m for a 6m rise.
    const roadH = 6 * Math.min(sstep(86, 63, Z), 1 - sstep(38, 16, Z));
    h = mix(h, roadH, 1 - sstep(3, 6, polyDist(X, Z, OLDROAD)));
    // Carve the tunnel, its west branch and the two mouth valleys to 0.
    // Steep banks (6m over ~2m) are the tunnel walls to navigation.
    h = mix(h, 0, 1 - sstep(3.5, 5.5, polyDist(X, Z, TUNNEL)));
    h = mix(h, 0, 1 - sstep(2, 4, polyDist(X, Z, BRANCH)));
    h = mix(h, 0, 1 - sstep(3, 5.5, polyDist(X, Z, VALLEY_S)));
    h = mix(h, 0, 1 - sstep(3, 5.5, polyDist(X, Z, VALLEY_N)));
    return h;
  }, { step: 1 });

  return {
    surface,
    textures: {
      ch01_bg_village_tunnel: 'assets/map-textures/ch01_bg_village_tunnel.webp',
      ch01_ground_wet_asphalt: 'assets/map-textures/ch01_ground_wet_asphalt.webp',
      ch01_roof_kawara: 'assets/map-textures/ch01_roof_kawara.webp',
      ch01_wall_moss_concrete: 'assets/map-textures/ch01_wall_moss_concrete.webp',
      ch01_wall_old_house: 'assets/map-textures/ch01_wall_old_house.webp',
      common_prop_red_phone: 'assets/map-textures/common_prop_red_phone.webp'
    },
    groundTexture: 'ch01_ground_wet_asphalt',
    skyTexture: 'ch01_bg_village_tunnel',
    env: { weather: 'fog', fog: [0x546e88, 44, 94], bg: 0x3a4f68,
      hemiSky: 0xa8c0d8, hemiGround: 0x5c6c78, hemiInt: 2.4,
      moon: 0xd4e4f4, moonInt: 2.2, floor: 'gravel', toward: .5, kinds: {} },
    player: p(49, 89), boss: p(48, 21),
    enemies: [p(14, 54), p(84, 45), p(53, 35)],
    dress(api) {
      const M = (id, c, rx = 2, ry = 2) => api.material(id, c, rx, ry);
      const house = M('ch01_wall_old_house', 0xb8a888, 3, 1.5),
        houseIn = M('ch01_wall_old_house', 0xa89478, 2, 1.5),
        kawara = M('ch01_roof_kawara', 0x9aa4ae, 4, 3),
        moss = M('ch01_wall_moss_concrete', 0x9db09a, 3, 2),
        mossDark = M('ch01_wall_moss_concrete', 0x7d927e, 2, 2),
        wood = M('japanese_wooden_wall', 0x96805e, 2, 2),
        woodDark = M('japanese_wooden_wall', 0x74604a, 2, 2),
        bark = M('japanese_cedar_bark', 0x7d6650, 1, 3),
        leaf = M('leafy_grass', 0x4a7052, 2, 2),
        leafDark = M('leafy_grass', 0x34543c, 2, 2),
        stone = M('mossy_stone_wall', 0x8a9484, 2, 1),
        gravel = M('gravel', 0x8a9094, 3, 3),
        asphalt = M('ch01_ground_wet_asphalt', 0xa8b4c2, 2, 4),
        plaster = M('damaged_plaster', 0xa89a84, 2, 2),
        lampGlow = M('ceiling', 0xffc478, 1, 1),
        windowGlow = M('ceiling', 0xffb45e, 1, 1),
        water = M('denim_fabric', 0x3c5a78, 3, 1),
        phoneMat = M('common_prop_red_phone', 0xffffff, 1, 1),
        redCloth = M('denim_fabric', 0x8e2f28, 1, 1);

      // Design-coord wrappers (api takes centred coords).
      const B = (w, h, dep, X, Z, mat, o = {}) => { const q = p(X, Z); return api.box(w, h, dep, q.x, q.z, mat, o); };
      const CYL = (rt, rb, h, X, Z, mat, o = {}) => { const q = p(X, Z); return api.cylinder(rt, rb, h, q.x, q.z, mat, o); };
      const SPH = (r, X, y, Z, mat, o = {}) => { const q = p(X, Z); return api.sphere(r, q.x, y, q.z, mat, o); };
      const PLN = (w, dep, X, Z, mat, y = .04, rz = 0) => { const q = p(X, Z); return api.plane(w, dep, q.x, q.z, mat, { y, rz }); };
      const floorY = (X, Z) => { const q = p(X, Z); return api.floor(q.x, q.z); };

      // Wall along x at fixed z, openings [centre,width,doorHeight?].
      function wallX(Z, x1, x2, h, mat, open = [], o = {}) {
        const y0 = o.y0 || 0, t = o.t || .6;
        let cur = x1;
        const segs = [];
        for (const [c, w, dh = 3.2] of [...open].sort((a, b) => a[0] - b[0])) {
          if (c - w / 2 > cur) segs.push([cur, c - w / 2]);
          if (h > dh) B(w, h - dh, t, c, Z, mat, { y: y0 + (h + dh) / 2, collide: false, occlude: true });
          cur = Math.max(cur, c + w / 2);
        }
        if (cur < x2) segs.push([cur, x2]);
        for (const [a, b] of segs) B(b - a, h, t, (a + b) / 2, Z, mat, { y: y0 + h / 2 });
      }
      function wallZ(X, z1, z2, h, mat, open = [], o = {}) {
        const y0 = o.y0 || 0, t = o.t || .6;
        let cur = z1;
        const segs = [];
        for (const [c, w, dh = 3.2] of [...open].sort((a, b) => a[0] - b[0])) {
          if (c - w / 2 > cur) segs.push([cur, c - w / 2]);
          if (h > dh) B(t, h - dh, w, X, c, mat, { y: y0 + (h + dh) / 2, collide: false, occlude: true });
          cur = Math.max(cur, c + w / 2);
        }
        if (cur < z2) segs.push([cur, z2]);
        for (const [a, b] of segs) B(t, h, b - a, X, (a + b) / 2, mat, { y: y0 + h / 2 });
      }
      // Thin strip following a polyline (roads, tunnel floor, ceilings).
      function strip(pts, w, h, y, mat, o = {}) {
        for (let i = 1; i < pts.length; i++) {
          const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
          const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / (o.seg || 6)));
          for (let k = 0; k < n; k++) {
            const cx = ax + (bx - ax) * (k + .5) / n, cz = az + (bz - az) * (k + .5) / n;
            if (o.skip && o.skip(cx, cz)) continue;
            B(w, h, len / n + .4, cx, cz, mat,
              { y: typeof y === 'function' ? y(cx, cz) : y, ry: Math.atan2(bx - ax, bz - az),
                collide: o.collide ?? false, occlude: o.occlude ?? false, ao: false,
                low: o.low || false });
          }
        }
      }
      function cedar(X, Z, s = 1) {
        const y = floorY(X, Z);
        CYL(.16 * s, .26 * s, 3.2 * s, X, Z, bark, { y: y + 1.6 * s, collide: true, seg: 7 });
        CYL(.15 * s, 1.7 * s, 5.5 * s, X, Z, leafDark, { y: y + 5.2 * s, seg: 8 });
        CYL(.1 * s, 1.1 * s, 3.6 * s, X, Z, leaf, { y: y + 7.6 * s, seg: 8 });
      }
      function lamp(X, Z) {
        const y = floorY(X, Z);
        CYL(.07, .09, 4.2, X, Z, woodDark, { y: y + 2.1, collide: true, seg: 6 });
        SPH(.3, X, y + 4.35, Z, lampGlow, { seg: 10 });
        B(.8, .12, .8, X, Z, woodDark, { y: y + 4.75, collide: false, ao: false });
      }
      function phone(X, Z, ry) {
        // Red emergency phone on a wall face; never blocks the path.
        B(.85, 1.5, .3, X, Z, woodDark, { y: 1.55, ry, collide: false, ao: false });
        const dx = Math.sin(ry) * .22, dz = Math.cos(ry) * .22;
        B(.66, 1.15, .1, X + dx, Z + dz, phoneMat, { y: 1.55, ry, collide: false, ao: false });
        B(1.05, .1, .7, X + dx, Z + dz, kawara, { y: 2.45, ry, collide: false, ao: false });
      }

      /* ---- perimeter: cedar forest and cut slopes, continuous ---- */
      for (let n = 0; n < 10; n++) {
        const m = 5 + n * 10;
        B(10.4, 6, 3.4, m, 1.8, mossDark, { y: 2.4 });            // north cut slope
        B(10.4, 6, 3.4, m, 98.2, mossDark, { y: 2.4 });           // south
        B(3.4, 6, 10.4, 1.8, m, mossDark, { y: 2.4 });            // west
        B(3.4, 7, 10.4, 98.2, m, mossDark, { y: 8.2 });           // east ridge rim
      }
      for (let i = 0; i < 26; i++) {
        const t = 4 + i * 3.7, j = ((i * 37) % 10) / 10 - .5;
        cedar(t + j, 4.6 + (i % 3), 1.05); cedar(t - j, 95.4 - (i % 3), 1.05);
        cedar(4.6 + (i % 3), t + j, 1.05);
        if (t < 14 || t > 30) cedar(95.2 - (i % 3), t - j, 1.1); // east, clear of mouths
      }

      /* ---- ground dressing: roads over the wet asphalt base ---- */
      PLN(46, 30, 26, 22, leafDark, .03);                          // NW forest floor
      PLN(34, 26, 48, 20, gravel, .035);                           // festival ground
      PLN(30, 20, 20, 88, leafDark, .03);
      strip([[30, 89], [68, 89]], 7, .07, .05, asphalt, { seg: 8 });       // prefectural road
      strip([[49, 89], [32, 70], [45, 48], [49, 22]], 6, .07, .055, asphalt, { seg: 7 }); // village road
      strip([[45, 48], [62, 54]], 4.5, .07, .05, gravel, { seg: 6 });      // to branch exit
      strip(OLDROAD.slice(1), 5, .12, (X, Z) => floorY(X, Z) + .06, gravel, { seg: 5 }); // ridge road
      strip(TUNNEL.slice(1, 4), 6.4, .07, .05, gravel, { seg: 6 });        // tunnel floor
      strip(BRANCH.slice(0, 2), 3.6, .07, .05, gravel, { seg: 6 });

      /* ---- old house (23,49) 22x18: south, east and north open ---- */
      wallX(40, 12, 34, 4.6, house, [[17, 4]]);                    // north door
      wallX(58, 12, 34, 4.6, house, [[23, 6]]);                    // south opening
      wallZ(12, 40, 58, 4.6, house);
      wallZ(34, 40, 58, 4.6, house, [[49, 6]]);                    // east opening
      // Interior partition: one bend inside hides you from the door.
      wallZ(23, 40.4, 52, 3.6, houseIn, [[46, 3.4]]);
      wallX(52, 23, 33.6, 3.6, houseIn, [[28, 3.4]]);
      B(24.5, .5, 20.5, 23, 49, kawara, { y: 5.15, collide: false, occlude: true, ao: false });
      B(25.5, .35, 3.2, 23, 49, kawara, { y: 5.75, collide: false, occlude: true, ao: false }); // ridge cap
      for (const [X, Z] of [[12.6, 40.6], [33.4, 40.6], [12.6, 57.4], [33.4, 57.4]])
        CYL(.22, .26, 4.6, X, Z, woodDark, { y: 2.3, collide: true, seg: 7 });
      // Lit windows (orange) on north/east faces, dark ones west.
      for (const X of [15.5, 27.5, 31]) B(1.7, 1.3, .12, X, 39.62, windowGlow, { y: 2.5, collide: false, ao: false });
      for (const Z of [43.5, 54.5]) B(.12, 1.3, 1.7, 34.38, Z, windowGlow, { y: 2.5, collide: false, ao: false });
      for (const Z of [45, 53]) B(.12, 1.3, 1.7, 11.62, Z, woodDark, { y: 2.5, collide: false, ao: false });
      PLN(9, 7, 17.5, 45, M('denim_fabric', 0x8a9868, 2, 2), .06);   // tatami
      PLN(9, 7, 28.5, 55, M('denim_fabric', 0x7a885e, 2, 2), .06);
      B(2.4, .55, 1.4, 17.5, 45, wood, { y: .3, low: true });         // low table
      SPH(.32, 23, 3.6, 49, lampGlow, { seg: 10 });
      for (const [X, Z] of [[14.5, 55.5], [15.8, 55.5], [31.5, 42.5]])
        B(1.1, 1.1, 1.1, X, Z, wood, { y: .55, ry: X * .1 });
      CYL(.45, .5, 1.1, 31.8, 56, bark, { y: .55, collide: true, seg: 9 });

      /* ---- watermill (17,77) 12x10, dead-end alley behind (west) ---- */
      wallX(72, 11, 23, 4.2, plaster, [[17, 4]]);
      wallX(82, 11, 23, 4.2, plaster, [[19, 4.5]]);
      wallZ(11, 72, 82, 4.2, plaster, [[77, 3.6]]);               // to back alley
      wallZ(23, 72, 82, 4.2, plaster, [[77, 5]]);                  // east opening
      B(14, .5, 12, 17, 77, kawara, { y: 4.75, collide: false, occlude: true, ao: false });
      B(14.6, .3, 2.6, 17, 77, kawara, { y: 5.3, collide: false, occlude: true, ao: false });
      for (const X of [14, 20]) B(1.5, 1.2, .12, X, 71.62, windowGlow, { y: 2.4, collide: false, ao: false });
      // Waterwheel on the south face: rim segments + spokes, vertical plane.
      // x-offsets/lengths halved: the map is stretched 2x horizontally
      // in map-core, and the wheel must stay circular, not elliptical.
      const wheel = { X: 14.5, Z: 83.4, Y: 2.5, R: 2.6 };
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * Math.PI * 2;
        B(.85, .32, .4, wheel.X + Math.cos(a) * wheel.R / 2, wheel.Z, woodDark,
          { y: wheel.Y + Math.sin(a) * wheel.R, rz: a + Math.PI / 2, collide: false, ao: false });
        B(wheel.R / 2, .18, .3, wheel.X + Math.cos(a) * wheel.R / 4, wheel.Z, wood,
          { y: wheel.Y + Math.sin(a) * wheel.R / 2, rz: a, collide: false, ao: false });
      }
      CYL(.2, .2, 2.4, wheel.X, wheel.Z, bark, { y: wheel.Y, rx: Math.PI / 2, collide: true, seg: 9 });
      PLN(20, 3.4, 16, 86.2, water, .05);                          // mill stream
      strip([[24, 84.6], [30, 84.6]], 2.2, .18, .25, wood, { seg: 3 }); // plank bridge
      // Back alley: fenced dead end, 6m deep west of the mill.
      wallZ(5.2, 72, 82, 2.8, woodDark);
      wallX(72, 5.2, 11, 2.8, woodDark);
      wallX(82, 5.2, 11, 2.8, woodDark);
      for (const [X, Z] of [[7, 74.5], [7.2, 79.5], [9, 77]]) CYL(.5, .55, 1.15, X, Z, bark, { y: .58, collide: true, seg: 9 });
      B(1.4, 1, 1.4, 8.6, 80.4, wood, { y: .5, ry: .4 });
      // Mill interior: millstone and sacks.
      CYL(1.05, 1.15, .5, 15, 77, stone, { y: .25, collide: true, seg: 12 });
      for (const [X, Z] of [[20.5, 74], [21.6, 75.2], [20.8, 80]]) SPH(.75, X, .55, Z, plaster, { sy: .75, seg: 10 });

      /* ---- well (51,52) and board fence (36,57) 2x10 ---- */
      CYL(1.5, 1.65, 1.05, 51, 52, stone, { y: .53, collide: true, seg: 14 });
      CYL(1.25, 1.25, .2, 51, 52, water, { y: .95, seg: 14 });
      for (const dx of [-1.7, 1.7]) CYL(.11, .13, 2.9, 51 + dx, 52, woodDark, { y: 1.45, collide: true, seg: 6 });
      B(4.4, .3, 3.4, 51, 52, kawara, { y: 3.1, collide: false, occlude: true, ao: false });
      B(2, 2.6, 10, 36, 57, wood, { y: 1.3 });
      B(2.3, .25, 10.4, 36, 57, woodDark, { y: 2.72, collide: false, ao: false });

      /* ---- festival ground / boss area (48,21) 32x26 ---- */
      // Small shrine gate on the north edge, stalls and lanterns.
      for (const dx of [-3.4, 3.4]) CYL(.34, .4, 5.6, 48 + dx, 10.5, redCloth, { y: 2.8, collide: true, seg: 9 });
      B(9.6, .55, .8, 48, 10.5, redCloth, { y: 5.9, collide: false, occlude: true, ao: false });
      B(7.6, .4, .6, 48, 10.5, redCloth, { y: 4.7, collide: false, occlude: true, ao: false });
      for (const [X, Z, ry] of [[36, 16, .3], [60, 15, -.3], [37, 27, .15], [59, 28, -.15]]) {
        B(4.6, 2.3, 3, X, Z, wood, { y: 1.15, ry });
        B(5.4, .3, 3.8, X, Z, kawara, { y: 2.75, ry, collide: false, occlude: true, ao: false });
        B(4.2, .9, .15, X, Z + 1.6, redCloth, { y: 1.9, ry, collide: false, ao: false });
      }
      for (const [X, Z] of [[42, 14], [54, 14], [42, 29], [54, 29], [35, 21], [61, 21]]) {
        CYL(.32, .42, 1.5, X, Z, stone, { y: .75, collide: true, seg: 8 });
        B(.85, .7, .85, X, Z, lampGlow, { y: 1.85, collide: false, ao: false });
        B(1.15, .25, 1.15, X, Z, stone, { y: 2.35, collide: false, ao: false });
      }
      B(10, .7, 6, 48, 33, wood, { y: .35, low: true });           // festival stage, south edge
      for (let i = 0; i < 7; i++) SPH(.17, 40 + i * 2.7, 4.6 - Math.sin(i / 6 * Math.PI) * .7, 18, lampGlow, { seg: 8 });

      /* ---- tunnel: ceilings, side walls, portals ---- */
      // Roof slabs over the carved trench; grass caps read as ridge top.
      strip(TUNNEL.slice(1, 4), 11.5, .8, 5.2, moss, { seg: 4.5, occlude: true });
      strip(TUNNEL.slice(1, 4), 10, .35, 5.78, leafDark, { seg: 4.5, occlude: true });
      strip(BRANCH.slice(0, 2), 8.4, .8, 4.5, moss, { seg: 4.5, occlude: true });
      strip(BRANCH.slice(0, 2), 7.2, .35, 5.08, leafDark, { seg: 4.5, occlude: true });
      // Interior side walls following the centreline, gap at the branch.
      function tunnelWalls(pts, off, h, skip) {
        for (let i = 1; i < pts.length; i++) {
          const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
          const len = Math.hypot(bx - ax, bz - az), n = Math.round(len / 4);
          const nx = (bz - az) / len, nz = -(bx - ax) / len, ry = Math.atan2(bx - ax, bz - az);
          for (let k = 0; k < n; k++) {
            const cx = ax + (bx - ax) * (k + .5) / n, cz = az + (bz - az) * (k + .5) / n;
            for (const s of [-1, 1]) {
              const X = cx + nx * off * s, Z = cz + nz * off * s;
              if (skip && skip(X, Z, s)) continue;
              B(.7, h, len / n + .3, X, Z, moss, { y: h / 2, ry });
            }
          }
        }
      }
      tunnelWalls(TUNNEL.slice(1, 4), 4.35, 5, (X, Z, s) => Z > 49 && Z < 59 && X < 84); // branch mouth, west side
      tunnelWalls(BRANCH.slice(0, 2), 2.75, 4.2, (X) => X > 80);
      // Portal facades: pillars + lintel at both mouths and branch exit.
      function portal(X, Z, ry, w = 9) {
        const dx = Math.cos(ry), dz = -Math.sin(ry);
        for (const s of [-1, 1])
          B(1.6, 5.6, 1.6, X + dx * w / 2 * s, Z + dz * w / 2 * s, moss, { y: 2.8, ry });
        B(w + 2.6, 1.7, 1.8, X, Z, moss, { y: 6.1, ry, collide: false, occlude: true });
        B(w * .5, .9, .25, X - dz * 1.05, Z + dx * 1.05, plaster, { y: 6.1, ry, collide: false, ao: false });
      }
      portal(78, 82.5, 0);                                         // south mouth
      portal(78, 22.5, 0);                                         // north mouth
      portal(63.6, 54, Math.PI / 2, 6.4);                          // branch exit
      // Tunnel lamps, sparse and dim.
      for (const [X, Z] of [[80.5, 68], [86.5, 54], [80.5, 38], [74, 51.4]])
        SPH(.22, X, 4.1, Z, lampGlow, { seg: 8 });
      phone(74.45, 82.5, Math.PI / 2);                             // south portal, west pillar

      /* ---- ridge old road: retaining stones, lanterns, cedars ---- */
      // Low stone line along the road's west edge, gap where the branch
      // tunnel passes underneath (z50-58).
      strip([[62.8, 82], [70.8, 59], [70.8, 41], [65, 28], [60.5, 21]], 1.1, 1.1,
        (X, Z) => floorY(X, Z) + .35, stone,
        { seg: 5, collide: true, low: true, skip: (X, Z) => Z > 49 && Z < 59 });
      for (const [X, Z] of [[68.5, 72], [71.5, 52], [71.5, 34], [64.5, 24]]) lamp(X, Z);
      for (const [X, Z] of [[90, 14], [93, 34], [90, 48], [93, 64], [90, 78], [88, 90], [94, 88]])
        cedar(X, Z, 1.15);

      /* ---- village scatter: trees, lamps, cover ---- */
      lamp(46, 80); lamp(38, 62); lamp(44, 40); lamp(50, 30); lamp(56, 86);
      const treeSpots = [[16, 14], [24, 10], [10, 26], [30, 28], [14, 34], [8, 46], [8, 62],
        [28, 66], [10, 90], [34, 92], [58, 66], [60, 40], [56, 12], [66, 34], [64, 70], [40, 12]];
      for (const [X, Z] of treeSpots) cedar(X, Z, .95 + ((X * 7 + Z) % 3) * .12);
      // Low cover along the road and junction.
      for (const [X, Z, ry] of [[41, 76, .4], [52, 58, -.3], [40, 34, .2], [57, 46, .5], [44, 66, -.4]])
        B(3.4, 1.05, 1.1, X, Z, stone, { y: .53, ry, low: true });
      for (const [X, Z] of [[54, 74], [38, 44], [58, 30]])
        CYL(.5, .55, 1.15, X, Z, bark, { y: .58, collide: true, seg: 9 });
      // Gravestones west of the house, shrine stones by the junction.
      for (let i = 0; i < 6; i++)
        B(.7, 1.15, .28, 7.5 + (i % 3) * 1.6, 40 + Math.floor(i / 3) * 2.4, stone,
          { y: .58, ry: (i % 3 - 1) * .14 });
    }
  };
});
