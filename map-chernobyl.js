'use strict';
// Chapter 06 Chernobyl (100x100). Design coordinates below are measured
// from the north-west corner; B/CYL/SPH/PL convert to centred game coords.
// The underground link is a trench in the single heightfield, roofed over
// its flat middle section: west ramp (27,76)->(43,76), flat bottom to
// (69,76) at -5, east ramp up to (78,63), and a third exit south from
// the junction (48,76) up to (48,91). All ramps run ~16m for 5m of rise.
ToukokuMaps.register('chernobyl', d => {
  const p = (x, z) => ToukokuMaps.local(d, x, z);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ramp = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
  // [ax,az,bx,bz,depthAtA,depthAtB]
  const trench = [
    [27, 76, 43, 76, 0, 5],
    [43, 76, 69, 76, 5, 5],
    [69, 76, 78, 63, 5, 0],
    [48, 76, 48, 91, 5, 0]
  ];
  const surface = new ToukokuMaps.Surface(d.size, (x, z) => {
    const X = x + 50, Z = z + 50;
    let h = 0, nearest=Infinity;
    for (const [ax, az, bx, bz, da, db] of trench) {
      const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
      const t = clamp(((X - ax) * dx + (Z - az) * dz) / len2, 0, 1);
      const dist = Math.hypot(X - (ax + dx * t), Z - (az + dz * t));
      // 6m flat floor, steep 2m banks: the trench can only be entered
      // at its three ramp mouths, never from the side.
      const cross = 1 - ramp(dist, 3, 5);
      if(dist<nearest){nearest=dist;h=-(da+(db-da)*t)*cross;}
    }
    return h;
  }, { step: 1 });

  return {
    surface,
    textures: {
      ch06_bg_pripyat_evening: 'assets/map-textures/ch06_bg_pripyat_evening.webp',
      ch06_ground_cracked_pavement: 'assets/map-textures/ch06_ground_cracked_pavement.webp',
      ch06_prop_ferris_wheel: 'assets/map-textures/ch06_prop_ferris_wheel.webp',
      ch06_wall_apartment_windows: 'assets/map-textures/ch06_wall_apartment_windows.webp',
      ch06_wall_peeling_paint: 'assets/map-textures/ch06_wall_peeling_paint.webp',
      common_prop_red_phone: 'assets/map-textures/common_prop_red_phone.webp'
    },
    groundTexture: 'ch06_ground_cracked_pavement',
    skyTexture: 'ch06_bg_pripyat_evening',
    env: {
      weather: 'clear', fog: [0xc2b294, 35, 88], bg: 0xccbc9e,
      hemiSky: 0xe8d8b0, hemiGround: 0x5e5a4c, hemiInt: 1.65,
      moon: 0xffc890, moonInt: 1.9, floor: 'concrete', toward: .5, kinds: {}
    },
    player: p(16, 86), boss: p(49, 48),
    enemies: [p(20, 32), p(81, 40), p(50, 76)],
    dress(api) {
      const B = (w, h, dep, X, Z, mat, o = {}) => api.box(w, h, dep, X - 50, Z - 50, mat, o);
      const CYL = (rt, rb, h, X, Z, mat, o = {}) => api.cylinder(rt, rb, h, X - 50, Z - 50, mat, o);
      const SPH = (r, X, Y, Z, mat, o = {}) => api.sphere(r, X - 50, Y, Z - 50, mat, o);
      const PL = (w, dep, X, Z, mat, o = {}) => api.plane(w, dep, X - 50, Z - 50, mat, o);
      const FL = (X, Z) => api.floor(X - 50, Z - 50);
      const hash = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };

      const windows = api.material('ch06_wall_apartment_windows', 0xbfb8a8, 6, 4);
      const windowsSm = api.material('ch06_wall_apartment_windows', 0xa8a090, 4, 2);
      const peeling = api.material('ch06_wall_peeling_paint', 0xcac0aa, 4, 1);
      const peelingIn = api.material('ch06_wall_peeling_paint', 0x9a9482, 3, 1);
      const ferrisTex = api.material('ch06_prop_ferris_wheel', 0xffffff, 1, 1);
      const gondola = api.material('ch06_prop_ferris_wheel', 0xd84838, 1, 1);
      const phone = api.material('common_prop_red_phone', 0xffffff, 1, 1);
      const concrete = api.material('concrete_wall_008', 0xa9a49a, 3, 1);
      const concreteDark = api.material('concrete_wall_008', 0x6e6a62, 4, 1);
      const rust = api.material('rusty_metal_02', 0x9a6a4a, 2, 1);
      const rustDark = api.material('rusty_metal_02', 0x5e4a3a, 1, 2);
      const shutter = api.material('rusted_shutter', 0x8a7a68, 2, 1);
      const wood = api.material('japanese_wooden_wall', 0x7d6444, 2, 1);
      const ceilingMat = api.material('ceiling', 0x8f8a7c, 4, 4);
      const doorMat = api.material('door2', 0x7a6a58, 1, 1);
      const leaf = api.material('leafy_grass', 0x5a6e3c, 2, 2);
      const ivy = api.material('ivy', 0x4e6638, 2, 2);
      const gravel = api.material('gravel', 0x8d867a, 3, 3);
      const lampHead = api.material('concrete_wall_008', 0xffe8b0, 1, 1);

      // ---- Perimeter: ruined apartment walls and overgrown trees ----
      for (let i = 0; i < 8; i++) {
        const c = 6.25 + i * 12.5, h = 8 + hash(i * 5 + 2) * 4;
        B(12.6, h, 4, c, 2, i % 2 ? windows : peeling);
        B(12.6, h, 4, c, 98, i % 2 ? peeling : windowsSm);
        B(4, h, 12.6, 2, c, i % 2 ? peeling : windows);
        B(4, h, 12.6, 98, c, i % 2 ? windowsSm : peeling);
      }
      const tree = (X, Z, s = 1, dead = false) => {
        CYL(.2 * s, .34 * s, 3.6 * s, X, Z, rustDark, { collide: true, seg: 8 });
        if (dead) {
          B(.14, 2.6 * s, .14, X + .7 * s, Z, rustDark,
            { y: 4.4 * s, rz: -.7, collide: false });
          B(.12, 2.1 * s, .12, X - .6 * s, Z + .2, rustDark,
            { y: 4.1 * s, rz: .8, collide: false });
        } else {
          SPH(2 * s, X, 4.9 * s, Z, leaf, { sy: .85 });
          SPH(1.4 * s, X + 1.1 * s, 4 * s, Z + .5, ivy, { sy: .8 });
        }
      };
      for (let i = 0; i < 10; i++) {
        tree(8 + i * 9.4, 5.2, .9 + hash(i) * .4, i % 3 === 0);
        tree(8 + i * 9.4, 94.8, .9 + hash(i + 20) * .4, i % 4 === 0);
        tree(5.2, 12 + i * 8.6, .9, i % 3 === 1);
        tree(94.8, 12 + i * 8.6, .9, i % 4 === 2);
      }

      // ---- Apartment block (19,30) 20x42: ground floor runs north-south.
      //      Upper storeys are one occluding block above a 4m ceiling. ----
      B(20, 12, 42, 19, 30, windows, { y: 10, collide: false, occlude: true });
      B(19, .3, 41, 19, 30, ceilingMat, { y: 3.9, collide: false });
      B(21, .6, 43, 19, 30, concreteDark, { y: 16.3, collide: false });
      B(3, 1.6, 4, 14, 20, concrete, { y: 17.4, collide: false });
      CYL(.06, .06, 5, 24, 38, rustDark, { y: 19, collide: false, seg: 6 });
      // Outer ground-floor walls, split for real door gaps.
      B(1, 4, 31, 9.5, 24.5, peeling);            // west, gap z=40..44
      B(1, 4, 7, 9.5, 47.5, peeling);
      B(1, 4, 18, 28.5, 18, peeling);             // east, gap z=27..31
      B(1, 4, 20, 28.5, 41, peeling);
      for (const Z of [9.5, 50.5]) {              // north/south, gap x=16..22
        B(7, 4, 1, 12.5, Z, peeling);
        B(7, 4, 1, 25.5, Z, peeling);
      }
      // Inner corridor walls (passage x=15..23) with side-room gaps.
      for (const [z1, z2] of [[12, 18], [22, 36], [40, 48]])
        B(.6, 4, z2 - z1, 14.5, (z1 + z2) / 2, peelingIn);
      for (const [z1, z2] of [[12, 24], [28, 42], [46, 48]])
        B(.6, 4, z2 - z1, 23.5, (z1 + z2) / 2, peelingIn);
      // Interior dressing: stair block, crates, fallen door.
      B(3.4, 2.6, 6, 11.8, 30, concrete);
      B(1.4, 1.1, 1.4, 26, 16, wood); B(1.2, .9, 1.2, 26.2, 44, wood);
      B(1.1, 2.3, .12, 24.6, 30.5, doorMat, { y: 1.15, ry: .7 });
      PL(17, 39, 19, 30, gravel, { y: .03 });
      // Balconies on the plaza face.
      for (const Z of [14, 20, 36, 44]) for (const Y of [7, 10.5]) {
        B(1.7, .3, 4.4, 29.8, Z, concrete, { y: Y, collide: false });
        B(.12, .9, 4.4, 30.6, Z, rust, { y: Y + .55, collide: false });
      }
      B(1.2, 3.4, 8, 28.9, 18, ivy, { y: 1.7, collide: false });

      // ---- Management building (81,24) 20x22: west and south doors ----
      B(1, 7, 7, 71.5, 16.5, peeling);            // west, gap z=20..24
      B(1, 7, 11, 71.5, 29.5, peeling);
      B(8, 7, 1, 75, 34.5, peeling);              // south, gap x=79..83
      B(8, 7, 1, 87, 34.5, peeling);
      B(20, 7, 1, 81, 13.5, peeling);             // north
      B(1, 7, 22, 90.5, 24, peeling);             // east
      B(21, .6, 23, 81, 24, concreteDark, { y: 7.3, collide: false });
      B(19, .3, 21, 81, 24, ceilingMat, { y: 6.7, collide: false });
      B(.15, 2.1, 19, 70.9, 24, windowsSm, { y: 5.2, collide: false });
      B(17, 2.1, .15, 81, 35.1, windowsSm, { y: 5.2, collide: false });
      // Interior partition with a gap, counter and shelves.
      B(.6, 4, 9, 81, 17.5, peelingIn);
      B(.6, 4, 9, 81, 30.5, peelingIn);
      B(5, 1.15, 1.1, 76, 29, wood, { y: .58 });
      B(.8, 2.4, 6, 88.8, 20, wood);
      B(1.3, 1, 1.3, 74, 16, wood);
      B(1.1, 2.4, .12, 79.4, 34.2, doorMat, { y: 1.2, ry: -.6 });

      // ---- Ferris wheel (50,17): 3D rim, spokes, gondolas; top ~32 ----
      // The story map is stretched 2x horizontally in map-core, so
      // x-offsets and x-lengths below are halved to keep the wheel
      // circular instead of elliptical; leg span doubles instead.
      const hubX = 50, hubZ = 17, hubY = 17.5, R = 14.5;
      B(22, .5, 11, 50, 17, concrete, { y: .25 });            // platform
      B(6, .26, 2.2, 50, 23.4, concrete, { y: .13, collide: false });
      for (const X of [42, 58]) for (const Z of [13.5, 20.5]) {
        B(1.6, .9, 1.6, X, Z, concreteDark);                  // leg feet
        const dir = X < 50 ? -1 : 1;
        B(.55, 23.7, .55, (X + hubX) / 2, Z, rust,
          { y: hubY / 2, rz: dir * Math.atan2(16, hubY), collide: false });
      }
      CYL(.575, .575, 17.2, hubX, hubZ, rustDark,
        { y: hubY, rx: Math.PI / 2, collide: false, seg: 14 });
      // Central disc carries the ferris-wheel reference texture.
      CYL(2.8, 2.8, .7, hubX, hubZ, ferrisTex,
        { y: hubY, rx: Math.PI / 2, collide: false, seg: 28 });
      for (const planeZ of [13.8, 20.2]) {
        for (let i = 0; i < 24; i++) {
          const a = i / 24 * Math.PI * 2;
          B(1.95, .34, .34, hubX + Math.cos(a) * R / 2, planeZ, rust,
            { y: hubY + Math.sin(a) * R, rz: a + Math.PI / 2, collide: false });
        }
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2 + .2;
          B(R / 2, .26, .26, hubX + Math.cos(a) * R / 4, planeZ, rustDark,
            { y: hubY + Math.sin(a) * R / 2, rz: a, collide: false });
        }
      }
      for (let i = 0; i < 12; i++) {
        const a = (i + .5) / 12 * Math.PI * 2;
        const gx = hubX + Math.cos(a) * R / 2, gy = hubY + Math.sin(a) * R;
        B(.16, 1.3, .16, gx, hubZ, rustDark, { y: gy - .6, collide: false });
        B(1.9, 1.7, 1.7, gx, hubZ, gondola, { y: gy - 2.05, collide: false });
        B(2.1, .22, 1.9, gx, hubZ, rustDark, { y: gy - 1.12, collide: false });
      }
      // Queue rails south of the platform, gap in the middle.
      B(7, .95, .18, 42.5, 23.2, rust); B(7, .95, .18, 57.5, 23.2, rust);

      // ---- Ticket booth (63,28) 7x6, phone on its south wall ----
      B(7, 3.2, .6, 63, 25.3, peeling);
      B(2, 3.2, .6, 60.5, 30.7, peeling);         // south, gap x=61.5..64.5
      B(2, 3.2, .6, 65.5, 30.7, peeling);
      B(.6, 3.2, 6, 59.8, 28, shutter);
      B(.6, 3.2, 6, 66.2, 28, peeling);
      B(8, .4, 7, 63, 28, concreteDark, { y: 3.45, collide: false });
      B(4.6, 1.1, .14, 63, 31.15, ferrisTex, { y: 2.6, collide: false });
      B(.75, 1.15, .35, 60.4, 31.25, phone, { y: 1.35, collide: false });
      B(.9, 1.05, 3.4, 65.4, 28, wood, { y: .53 });

      // ---- Bus (17,65) 5x13 ----
      B(4.6, 2.5, 12.6, 17, 65, api.material('rusted_shutter', 0x9aa08a, 2, 1),
        { y: 1.85 });
      B(4.75, .95, 12.7, 17, 65, windowsSm, { y: 2.55, collide: false });
      B(4.4, .3, 12.2, 17, 65, concrete, { y: 3.25, collide: false });
      for (const X of [14.9, 19.1]) for (const Z of [60.5, 69.5])
        CYL(.62, .62, .4, X, Z, rustDark,
          { y: .62, rz: Math.PI / 2, collide: false, seg: 14 });

      // ---- Playground (80,55) 22x26: dodgem canopy, cars at the edges,
      //      centre kept 8 wide north-south; east tunnel mouth at (78,63)
      for (const X of [71, 89]) for (const Z of [44, 64])
        CYL(.22, .22, 4.6, X, Z, rust, { collide: true, seg: 9 });
      B(20, .4, 22, 80, 54, rust, { y: 4.75, collide: false });
      B(20.4, .5, .3, 80, 43.1, gondola, { y: 4.35, collide: false });
      const carMats = [gondola, api.material('denim_fabric', 0x4a6a9a, 1, 1),
        api.material('brown_leather', 0x8a6a42, 1, 1),
        api.material('rusty_metal_02', 0x7a8a5a, 1, 1)];
      const car = (X, Z, ry, i) => {
        B(1.9, .75, 1.15, X, Z, carMats[i % 4], { y: .55, ry });
        B(.9, .6, .9, X, Z, rustDark, { y: 1.1, ry, collide: false });
        CYL(.05, .05, 3.2, X, Z, rustDark, { y: 2.9, collide: false, seg: 6 });
      };
      [[72, 47, .4], [72.5, 53, -.3], [72, 59, .2], [88, 47, -.5],
       [88.5, 53, .3], [88, 59, -.2], [75, 44.8, 1.2], [85, 44.8, 1.8],
       [74, 66.5, .9], [86, 66.5, -.7]]
        .forEach(([X, Z, ry], i) => car(X, Z, ry, i));
      // Carousel skeleton and swing frame.
      CYL(3.1, 3.3, .5, 86, 48, concrete, { collide: true, seg: 18 });
      CYL(.3, .3, 4.4, 86, 48, rust, { collide: true, seg: 10 });
      SPH(3.6, 86, 5.1, 48, rust, { sy: .34 });
      for (const X of [70.5, 75.5])
        B(.18, 3.4, .18, X, 61, rust, { y: 1.7, rz: X < 73 ? -.35 : .35, collide: false });
      B(5.6, .18, .18, 73, 61, rust, { y: 3.35, collide: false });

      // ---- Shop (84,83) 12x9: north and west openings ----
      B(4, 3.6, .6, 80, 78.8, peeling);           // north, gap x=82..86
      B(4, 3.6, .6, 88, 78.8, peeling);
      B(12, 3.6, .6, 84, 87.2, peeling);          // south
      B(.6, 3.6, 3, 78.3, 80.3, shutter);         // west, gap z=81.8..84.8
      B(.6, 3.6, 2.4, 78.3, 86, peeling);
      B(.6, 3.6, 9, 89.7, 83, peeling);           // east
      B(13, .4, 10, 84, 83, concreteDark, { y: 3.85, collide: false });
      B(6, 1.1, 1, 85, 85.5, wood, { y: .55 });
      B(1.3, 1, 1.3, 80.5, 81, wood); B(1.1, .9, 1.1, 88, 80.6, wood);

      // ---- Underground link: retaining walls, roof, portals, interior ----
      // Flat section side walls: trench floor -5 to a 0.6 curb above grade.
      B(26, 5.6, .6, 56, 72.7, concrete, { y: -2.2 });
      B(2, 5.6, .6, 44, 79.3, concrete, { y: -2.2 });   // south wall split
      B(18, 5.6, .6, 60, 79.3, concrete, { y: -2.2 });  // for the junction
      // Stepped side walls along the three ramps (top curb at +0.6).
      const rampWalls = (ax, az, bx, bz) => {
        const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
        const px = -dz / len * 3.3, pz = dx / len * 3.3;
        const ry = Math.atan2(-dz, dx);
        for (let s = 2; s < len; s += 4) {
          const X = ax + dx * s / len, Z = az + dz * s / len;
          const fl = FL(X, Z), h = .6 - (fl - .6);
          for (const side of [-1, 1])
            B(4.1, h, .6, X + px * side, Z + pz * side, concrete,
              { y: fl - .6 + h / 2, ry });
        }
      };
      rampWalls(27, 76, 43, 76);
      rampWalls(48, 79.5, 48, 91);
      rampWalls(69, 76, 78, 63);
      // Roof slabs (occlude sight, never block feet) over the flat bottom
      // and the first metres of the south/east ramps.
      B(30, .6, 9.6, 55, 76, concreteDark,
        { y: -.3, collide: false, occlude: true, ao: false });
      B(9.6, .6, 5.5, 48, 78.75, concreteDark,
        { y: -.3, collide: false, occlude: true, ao: false });
      B(7.5, .6, 9.6, 70.7, 73.5, concreteDark,
        { y: -.3, ry: Math.atan2(13, 9), collide: false, occlude: true, ao: false });
      // Portal lintels and pillars where the roof ends.
      B(.9, 1.1, 9.6, 40, 76, peeling, { y: .25, collide: false });
      B(9.6, 1.1, .9, 48, 81.5, peeling, { y: .25, collide: false });
      B(.9, 1.1, 9.6, 72.4, 71.1, peeling,
        { y: .25, ry: Math.atan2(13, 9), collide: false });
      for (const [X, Z] of [[40, 72.7], [40, 79.3], [44.7, 81.5], [51.3, 81.5]])
        B(.85, 5.4, .85, X, Z, concrete, { y: -2.1 });
      // Stair treads laid on each ramp surface.
      for (let X = 28.5; X <= 42; X += 1.9)
        B(1.8, .24, 5.6, X, 76, concrete, { y: FL(X, 76) + .1, collide: false });
      for (let Z = 83; Z <= 90; Z += 1.9)
        B(5.6, .24, 1.8, 48, Z, concrete, { y: FL(48, Z) + .1, collide: false });
      for (let s = 7; s <= 14.5; s += 1.9) {
        const X = 69 + 9 * s / 15.8, Z = 76 - 13 * s / 15.8;
        B(1.8, .24, 5.6, X, Z, concrete,
          { y: FL(X, Z) + .1, ry: Math.atan2(13, 9), collide: false });
      }
      // Interior: floor, wall lining, pillars, ceiling pipe, debris.
      PL(26, 5.8, 56, 76, gravel, { y: -4.94 });
      B(25, 3.4, .18, 56, 73.15, peelingIn, { y: -3.1, collide: false });
      B(17, 3.4, .18, 60, 78.85, peelingIn, { y: -3.1, collide: false });
      for (const [X, Z] of [[56, 73.7], [64, 78.3], [64, 73.7], [44, 78.3]])
        B(.8, 4.4, .8, X, Z, concreteDark, { y: -2.8 });
      CYL(.22, .22, 25, 56, 74.2, rust,
        { y: -1.15, rz: Math.PI / 2, collide: false, seg: 10 });
      for (const X of [46, 54, 62])
        B(1.5, .28, .5, X, 76, lampHead, { y: -.85, collide: false });
      B(1.3, 1, 1.3, 58, 74.3, wood, { y: -4.5 });
      B(1.1, .85, 1.1, 66, 77.8, wood, { y: -4.58 });
      CYL(.42, .42, 1.1, 52, 78.2, rust, { y: -4.45, collide: true, seg: 12 });

      // ---- Plaza and street dressing ----
      const lamp = (X, Z) => {
        CYL(.11, .15, 4.6, X, Z, rustDark, { collide: true, seg: 8 });
        B(1.5, .14, .14, X + .65, Z, rustDark, { y: 4.55, collide: false });
        B(.55, .22, .34, X + 1.35, Z, lampHead, { y: 4.45, collide: false });
      };
      lamp(34, 36); lamp(64, 36); lamp(34, 62); lamp(64, 62);
      lamp(24, 70); lamp(58, 88); lamp(88, 72); lamp(12, 58);
      for (const [X, Z] of [[36, 44], [62, 44], [36, 56], [62, 56]])
        B(3.4, .85, 1.4, X, Z, concrete);          // planters, low cover
      for (const [X, Z] of [[40, 66], [58, 66], [30, 84], [68, 84]])
        B(2.2, .55, .7, X, Z, wood, { y: .5 });    // benches
      tree(36, 28, 1.1); tree(68, 40, 1, true); tree(32, 58, .95);
      tree(24, 92, 1); tree(70, 92, .9, true); tree(92, 40, 1);
      // Bus stop shelter near the start (16,86).
      for (const X of [9.5, 13.5]) CYL(.09, .09, 2.6, X, 88.5, rust, { collide: true, seg: 7 });
      B(5.4, .22, 2.4, 11.5, 88.5, rust, { y: 2.7, collide: false });
      B(4.4, .5, .8, 11.5, 89.2, wood, { y: .55 });
      CYL(.07, .07, 3.2, 19.5, 84, rustDark, { collide: true, seg: 7 });
      B(1.1, .8, .1, 19.5, 84, ferrisTex, { y: 2.9, collide: false });
      // Grass reclaiming the pavement edges.
      PL(16, 7, 40, 69, leaf, { y: .025 });
      PL(14, 8, 84, 71, leaf, { y: .025 });
      PL(12, 10, 12, 76, leaf, { y: .025 });
      PL(18, 6, 50, 94.5, leaf, { y: .025 });
    }
  };
});
