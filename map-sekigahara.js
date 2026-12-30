'use strict';
// Chapter 05 Sekigahara (100x100). Design coordinates below are measured
// from the north-west corner; B/CYL/SPH/PL convert to centred game coords.
// A river (z=46..56) crosses the map. It can be crossed only at the west
// ford (x=15..26), the wooden bridge (x=46..54) and the east ford
// (x=74..87); everywhere else dense reed beds fill the channel.
ToukokuMaps.register('sekigahara', d => {
  const p = (x, z) => ToukokuMaps.local(d, x, z);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ramp = (v, a, b) => clamp((v - a) / (b - a), 0, 1);

  const surface = new ToukokuMaps.Surface(d.size, (x, z) => {
    const X = x + 50, Z = z + 50;
    // River channel: full depth z=47..55, banks connect over 4m each side.
    const chan = ramp(Z, 43, 47) * (1 - ramp(Z, 55, 59));
    // Fords are 0.6 deep; the rest of the channel is scoured to 1.6.
    const ford = Math.max(
      ramp(X, 12, 15) * (1 - ramp(X, 26, 29)),
      ramp(X, 71, 74) * (1 - ramp(X, 87, 90)));
    const depth = 1.6 - 1.0 * ford;
    // The bridge is a low arched causeway in the heightfield itself, so
    // feet, nav and the plank deck all agree on the same height.
    const bridge = ramp(X, 44, 46) * (1 - ramp(X, 54, 56));
    const arch = 0.35 * Math.sin(Math.PI * clamp((Z - 43) / 16, 0, 1));
    const river = chan * (-depth * (1 - bridge) + arch * bridge);
    // East bank (81,74): 12 wide, +3, up z=88..76, plateau, down z=72..60.
    // Side faces taper over 4m and are too steep to climb, by design.
    const bank = 3 * ramp(X, 73, 77) * (1 - ramp(X, 85, 89)) *
      ramp(Z, 60, 72) * (1 - ramp(Z, 76, 88));
    return river + bank;
  }, { step: 1 });

  return {
    surface,
    textures: {
      ch05_bg_morning_plain: 'assets/map-textures/ch05_bg_morning_plain.webp',
      ch05_ground_mud_field: 'assets/map-textures/ch05_ground_mud_field.webp',
      ch05_prop_blank_banner: 'assets/map-textures/ch05_prop_blank_banner.webp',
      ch05_prop_wood_bridge: 'assets/map-textures/ch05_prop_wood_bridge.webp',
      ch05_water_shallow: 'assets/map-textures/ch05_water_shallow.webp',
      common_prop_red_phone: 'assets/map-textures/common_prop_red_phone.webp'
    },
    groundTexture: 'ch05_ground_mud_field',
    skyTexture: 'ch05_bg_morning_plain',
    env: {
      weather: 'clear', fog: [0xd4be9c, 32, 84], bg: 0xe0d2b2,
      hemiSky: 0xffe0b8, hemiGround: 0x6a6a50, hemiInt: 1.7,
      moon: 0xffd9a0, moonInt: 2.0, floor: 'grass', toward: .5, kinds: {}
    },
    player: p(46, 89), boss: p(52, 24),
    enemies: [p(18, 27), p(81, 71), p(32, 63)],
    dress(api) {
      const B = (w, h, dep, X, Z, mat, o = {}) => api.box(w, h, dep, X - 50, Z - 50, mat, o);
      const CYL = (rt, rb, h, X, Z, mat, o = {}) => api.cylinder(rt, rb, h, X - 50, Z - 50, mat, o);
      const SPH = (r, X, Y, Z, mat, o = {}) => api.sphere(r, X - 50, Y, Z - 50, mat, o);
      const PL = (w, dep, X, Z, mat, o = {}) => api.plane(w, dep, X - 50, Z - 50, mat, o);
      const FL = (X, Z) => api.floor(X - 50, Z - 50);
      const hash = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };

      const bannerW = api.material('ch05_prop_blank_banner', 0xf0ead8, 3, 1);
      const bannerR = api.material('ch05_prop_blank_banner', 0xa83226, 1, 3);
      const bannerB = api.material('ch05_prop_blank_banner', 0x2c4a72, 1, 3);
      const bannerK = api.material('ch05_prop_blank_banner', 0x35353d, 1, 3);
      const bridgeMat = api.material('ch05_prop_wood_bridge', 0xb99a72, 3, 1);
      const bridgeDark = api.material('ch05_prop_wood_bridge', 0x6e5638, 2, 1);
      const water = api.material('ch05_water_shallow', 0x9fc4c8, 4, 4);
      const waterDark = api.material('ch05_water_shallow', 0x4d6a66, 5, 2);
      const phone = api.material('common_prop_red_phone', 0xffffff, 1, 1);
      const wood = api.material('japanese_wooden_wall', 0x8a6f4d, 3, 1);
      const woodDark = api.material('japanese_wooden_wall', 0x57432c, 2, 1);
      const bark = api.material('japanese_cedar_bark', 0x6b5138, 1, 3);
      const bambooMat = api.material('japanese_cedar_bark', 0x7d9a52, 1, 4);
      const leaf = api.material('leafy_grass', 0x5d7a3e, 3, 2);
      const leafDark = api.material('leafy_grass', 0x3e5a2e, 3, 2);
      const reed = api.material('plant', 0x7a8a4a, 6, 1);
      const reedStalk = api.material('plant', 0xa8a05e, 1, 2);
      const stone = api.material('mossy_stone_wall', 0x8b8d7c, 2, 1);
      const gravel = api.material('gravel', 0xa08b6a, 2, 6);
      const hay = api.material('leafy_grass', 0xc2a860, 2, 1);

      // ---- Perimeter: continuous hill / bamboo band in the outer 4m ----
      for (let i = 0; i < 8; i++) {
        const c = 6.25 + i * 12.5, h = 5 + hash(i * 3 + 1) * 2.5;
        B(12.6, h, 4, c, 2, i % 2 ? leaf : leafDark);
        B(12.6, h, 4, c, 98, i % 2 ? leafDark : leaf);
        B(4, h, 12.6, 2, c, i % 2 ? leafDark : leaf);
        B(4, h, 12.6, 98, c, i % 2 ? leaf : leafDark);
      }
      const bamboo = (X, Z, n, spread, seed) => {
        for (let i = 0; i < n; i++) {
          const bx = X + (hash(seed + i * 2) - .5) * spread;
          const bz = Z + (hash(seed + i * 2 + 1) - .5) * spread;
          const bh = 6.5 + hash(seed + i * 7) * 3;
          CYL(.13, .17, bh, bx, bz, bambooMat, { collide: true, seg: 7 });
          if (i % 3 === 0) SPH(1.5, bx, bh - .6, bz, leaf, { sy: 1.25 });
        }
      };
      // Bamboo along the inside of the perimeter (visual crest, wall behind).
      for (let i = 0; i < 11; i++) {
        bamboo(7 + i * 8.6, 4.6, 3, 3.4, i * 13 + 2);
        bamboo(7 + i * 8.6, 95.4, 3, 3.4, i * 17 + 5);
        bamboo(4.6, 10 + i * 8.2, 3, 3.4, i * 19 + 8);
        bamboo(95.4, 10 + i * 8.2, 3, 3.4, i * 23 + 11);
      }
      // North-east bamboo forest east of the boss plain: a solid grove
      // block (x=80..96, z=6..34) with culms rising out of it. The route
      // south to the east ford stays open at z=34..43, west at x=70..80.
      for (let i = 0; i < 4; i++)
        B(16, 3.4, 7.2, 88, 9.5 + i * 7, i % 2 ? leafDark : leaf, { ry: (hash(i + 40) - .5) * .08 });
      for (let gx = 81; gx <= 95; gx += 3.4)
        for (let gz = 7.5; gz <= 33; gz += 3.6)
          bamboo(gx + hash(gx * gz) * 1.6, gz, 2, 2.2, gx * 31 + gz);
      // Small groves in the south corners, clear of the start and fords.
      B(11, 3, 9, 9.5, 91, leafDark); bamboo(9.5, 91, 9, 8, 301);
      B(9, 3, 11, 93, 88, leaf); bamboo(93, 88, 8, 7, 401);

      // ---- Paths (flat ground only; planes do not follow slopes) ----
      PL(6, 34, 50, 79, gravel, { y: .03 });          // start -> bridge
      PL(6, 20, 50, 34, gravel, { y: .03 });          // bridge -> north plain
      PL(5, 18, 20.5, 67, gravel, { y: .03 });        // west ford approach
      PL(5, 12, 20.5, 38, gravel, { y: .03 });
      PL(5, 10, 80.5, 39, gravel, { y: .03 });        // east ford north exit
      PL(30, 5, 52, 64, gravel, { y: .03 });          // south bank lane

      // ---- River: water, reed beds closing every non-crossing stretch ----
      PL(11, 13, 20.5, 51, water, { y: -.28 });       // west ford
      PL(13, 13, 80.5, 51, water, { y: -.28 });       // east ford
      PL(8, 13, 50, 51, waterDark, { y: -.55 });      // under the bridge
      const reedSegs = [[4, 15], [26, 46], [54, 74], [87, 96]];
      for (const [x1, x2] of reedSegs) {
        // Grounded in the 1.6-deep channel: top stands ~1.1 above banks.
        B(x2 - x1, 2.7, 8, (x1 + x2) / 2, 51, reed);
        PL(x2 - x1, 9, (x1 + x2) / 2, 51, waterDark, { y: -.85 });
        for (let X = x1 + .8; X < x2; X += 1.6) {
          const Z = 47.6 + hash(X * 3.7) * 6.8;
          CYL(.045, .06, 3.4, X, Z, reedStalk,
            { y: .75 + hash(X) * .5, collide: false, seg: 5 });
          if (hash(X * 9.1) > .55)
            SPH(.55, X, 1.55, Z, reed, { sy: 1.5, sx: .7, sz: .7 });
        }
      }
      // Stepping stones and bank rocks marking the fords.
      for (const [X, Z] of [[16, 47], [25, 55], [75, 47], [86, 55], [20, 58], [81, 44]])
        B(1.8, .9, 1.4, X, Z, stone, { ry: hash(X + Z) * .8 });

      // ---- Wooden bridge (50,51) 8x14, deck follows the arch ----
      for (let Z = 44.6; Z <= 57.5; Z += 1.15)
        B(8, .18, 1.05, 50, Z, bridgeMat, { y: FL(50, Z) + .1, collide: false });
      B(.4, 1.3, 14, 45.9, 51, bridgeDark, { y: -.15, collide: false });
      B(.4, 1.3, 14, 54.1, 51, bridgeDark, { y: -.15, collide: false });
      for (const X of [46.4, 53.6]) {
        for (let Z = 45; Z <= 57.1; Z += 3)
          CYL(.11, .11, 1.05, X, Z, woodDark,
            { y: FL(50, Z) + .52, collide: true, seg: 7 });
        for (let Z = 46.5; Z <= 55.6; Z += 3)
          B(.16, .16, 3.1, X, Z, woodDark,
            { y: FL(50, Z) + .98, collide: false });
      }
      for (const X of [46.6, 53.4]) for (const Z of [47, 55])
        CYL(.22, .26, 2.2, X, Z, woodDark, { y: -.4, collide: false, seg: 8 });

      // ---- Jinmaku camp enclosure (19,23) 20x16: north/west closed,
      //      south and east open (gaps 11 and 10 wide) ----
      B(20, 2.8, .5, 19, 15.3, bannerW);
      B(.5, 2.8, 16, 9.3, 23, bannerW);
      B(6, 2.8, .5, 12, 30.7, bannerW);
      B(3, 2.8, .5, 27.5, 30.7, bannerW);
      B(.5, 2.8, 6, 28.7, 18, bannerW);
      for (const [X, Z] of [[9.3, 15.3], [28.7, 15.3], [9.3, 30.7], [15, 30.7],
        [26, 30.7], [28.7, 21], [19, 15.3], [9.3, 23]])
        CYL(.12, .14, 3.5, X, Z, bark, { collide: true, seg: 7 });
      B(20, .18, .18, 19, 15.3, woodDark, { y: 2.95, collide: false });
      B(.18, .18, 16, 9.3, 23, woodDark, { y: 2.95, collide: false });
      // Inside: red phone on the north curtain, crates, low table.
      B(.75, 1.15, .35, 11.5, 16.1, phone, { y: 1.35, collide: false });
      B(1.6, 1.1, 1.6, 13.5, 19, wood); B(1.2, .9, 1.2, 15.4, 19.4, woodDark);
      B(3.2, .5, 1.6, 22, 19, woodDark, { y: .45 });
      PL(14, 10, 19, 23, gravel, { y: .03 });

      // ---- Cover: horse fence, lone curtain, cart ----
      // Horse fence (27,74) 16x2, height 1.1: blocks feet, not sight.
      B(16, 1.1, .35, 27, 74, wood);
      for (let X = 19.5; X <= 34.6; X += 2.5)
        CYL(.1, .12, 1.7, X, 74, bark, { collide: true, seg: 7 });
      B(16, .16, .16, 27, 73.65, woodDark, { y: 1.28, collide: false });
      for (let X = 20.5; X <= 34; X += 2.7)
        B(.12, 1.7, .12, X, 75.1, woodDark, { y: .55, rx: .62, collide: false });
      // Lone curtain (62,63) 2x12: full sight block south of the bridge.
      B(.5, 2.8, 12, 62, 63, api.material('ch05_prop_blank_banner', 0x4a5a78, 4, 1));
      for (const Z of [57.2, 63, 68.8])
        CYL(.12, .14, 3.5, 62, Z, bark, { collide: true, seg: 7 });
      B(.18, .18, 12, 62, 63, woodDark, { y: 2.95, collide: false });
      // Cart (32,35) 6x3 north of the river.
      B(6, .9, 3, 32, 35, wood, { y: 1.05 });
      B(6, .5, .18, 32, 33.6, woodDark, { y: 1.7, collide: false });
      B(6, .5, .18, 32, 36.4, woodDark, { y: 1.7, collide: false });
      for (const Z of [33.1, 36.9])
        CYL(.78, .78, .24, 32, Z, woodDark,
          { y: .78, rx: Math.PI / 2, collide: false, seg: 14 });
      B(1.5, 1, 1.5, 30.6, 35, hay, { y: 2 });
      B(1.3, .9, 1.3, 33.4, 35.2, wood, { y: 1.95 });

      // ---- Nobori flags: direction markers, poles clear of the routes ----
      const flag = (X, Z, mat) => {
        CYL(.09, .11, 6.5, X, Z, bark, { collide: true, seg: 7 });
        const cloth=B(1.05, 3.7, .08, X + .62, Z, mat,
          { y: FL(X, Z) + 4.35, collide: false });
        (api.world.cueFlagData||(api.world.cueFlagData=[])).push(cloth);
      };
      const flagMats = [bannerR, bannerW, bannerB, bannerK];
      [[42, 84], [58, 84], [42, 68], [58, 68], [38, 16], [66, 16],
       [38, 38], [66, 38], [12, 40], [29, 40], [71, 40], [90, 38],
       [76, 74], [86, 74], [13, 63], [36, 82], [70, 82], [52, 10]]
        .forEach(([X, Z], i) => flag(X, Z, flagMats[i % 4]));

      // ---- East bank dressing: lone pine, edge stones on the ramps ----
      CYL(.32, .45, 3.6, 84, 74, bark, { collide: true, seg: 9 });
      SPH(2.6, 84, FL(84, 74) + 4.6, 74, leafDark, { sy: .62 });
      SPH(1.9, 82.6, FL(84, 74) + 5.6, 73.4, leaf, { sy: .6 });
      for (const [X, Z] of [[74.5, 66], [87.5, 66], [74.5, 82], [87.5, 82]])
        B(1.6, 1, 1.3, X, Z, stone, { ry: hash(X) });

      // ---- Scattered pines and haystacks on the south/west fields ----
      const pine = (X, Z, s = 1) => {
        CYL(.26 * s, .4 * s, 3.4 * s, X, Z, bark, { collide: true, seg: 9 });
        SPH(2.3 * s, X, FL(X, Z) + 4.3 * s, Z, leafDark, { sy: .66 });
        SPH(1.6 * s, X + .9 * s, FL(X, Z) + 5.3 * s, Z - .5 * s, leaf, { sy: .62 });
      };
      pine(10, 66); pine(38, 74, .85); pine(66, 74); pine(12, 38, .9);
      pine(36, 24); pine(70, 24, 1.1); pine(92, 66, .9); pine(8, 82, .8);
      for (const [X, Z] of [[14, 82], [38, 80], [66, 88]]) {
        CYL(1.5, 2.1, 2.2, X, Z, hay, { collide: true, seg: 12 });
        SPH(1.55, X, 2.2, Z, hay, { sy: .75 });
      }
      // Low field ridges (sight-low, walk-around) south of the river.
      B(14, .8, 1.6, 24, 84, api.material('ch05_ground_mud_field', 0x7a6a4e, 4, 1));
      B(12, .8, 1.6, 70, 70, api.material('ch05_ground_mud_field', 0x7a6a4e, 4, 1));
    }
  };
});
