// Kairosoft-style chibi pixel sprites, drawn from character grids into cached <img> data URLs.
(() => {
  "use strict";

  // ---- hero (16 x 23, top 3 rows reserved for a crown) ----
  const HERO = [
    "................",
    "................",
    "................",
    "....kkkkkkkk....",
    "...khhhhhhhhk...",
    "..khhhhhhhhhhk..",
    "..khhhhhhhhhhk..",
    "..khhsshhsshhk..",
    "..kssssssssssk..",
    "..kssessssessk..",
    "..kssessssessk..",
    "..krssssssssrk..",
    "..kssssmmssssk..",
    "...kssssssssk...",
    "..kaaaaaaaaaak..",
    ".kakaaAaaAaakak.",
    ".kakaaaaaaaakak.",
    ".ksklllllllllsk.",
    "...kppppppppk...",
    "...kpppkkpppk...",
    "...kppk..kppk...",
    "..kbbbk..kbbbk..",
    "..kkkkk..kkkkk.."
  ];
  const CROWN = [
    "....y..yy..y....",
    "....yyyyyyyy....",
    "....yjyyyyjy...."
  ];

  // ---- monster (16 x 17, top 3 rows reserved for horns) ----
  const MONSTER = [
    "................",
    "................",
    "................",
    "......kkkk......",
    "....kkgwggkk....",
    "...kgwwggggGk...",
    "..kgwgggggggGk..",
    ".kggwwwggwwwgGk.",
    ".kggwkwggwkwgGk.",
    ".kggwwwggwwwgGk.",
    ".kgggggggggggGk.",
    ".kggkwkwkwkggGk.",
    ".kgggkkkkkgggGk.",
    ".kGgggggggggGGk.",
    "..kGGgggggGGGk..",
    "...kkGGGGGGkk...",
    ".....kkkkkk....."
  ];
  const HORNS = [
    "..kk........kk..",
    "..kyk......kyk..",
    "...kyk....kyk..."
  ];
  const BROW_ROW = "..kgkkkggkkkGk.."; // replaces row 6 for angry brows

  // ---- chests (14 x 10) ----
  const CHEST = [
    "..............",
    "..kkkkkkkkkk..",
    ".kcccccccccck.",
    "kcccccccccccck",
    "kbbbbbyybbbbbk",
    "kcccckyykcccck",
    "kcccccccccccck",
    "kCCCCCCCCCCCCk",
    "kbbbbbbbbbbbbk",
    "kkkkkkkkkkkkkk"
  ];
  const CHEST_OPEN = [
    "..kkkkkkkkkk..",
    ".kCCCCCCCCCCk.",
    ".kcccccccccck.",
    "kyyyyyyyyyyyyk",
    "kyYyYwyYyYwyyk",
    "kbbbbbbbbbbbbk",
    "kcccccccccccck",
    "kCCCCCCCCCCCCk",
    "kbbbbbbbbbbbbk",
    "kkkkkkkkkkkkkk"
  ];

  const COIN = [
    "..kkkk..",
    ".kyyyyk.",
    "kywyyYyk",
    "kywyyYyk",
    "kyyyyYyk",
    "kyyyyYyk",
    ".kYYYYk.",
    "..kkkk.."
  ];

  const BASE = { k: "#1a1022", s: "#ffd3a8", e: "#1a1a2e", r: "#ff9aa2", m: "#c0504d", w: "#ffffff",
    l: "#5a3517", p: "#3b4a7a", b: "#5a3517", h: "#6b3e1f", y: "#ffc93c", Y: "#c27a12", j: "#e5404f" };

  const GEAR = [
    { name: "Training Rags", a: "#c9a26b", A: "#9c7748" },
    { name: "Leather Vest", a: "#a0612a", A: "#6f3e14" },
    { name: "Chainmail", a: "#b8c2d6", A: "#7d879c" },
    { name: "Iron Plate", a: "#6f8fc4", A: "#3f5a8c", h: "#8aa0c8" },
    { name: "Golden Armor", a: "#ffc93c", A: "#c27a12", crown: true },
    { name: "Mythic Armor", a: "#b48cff", A: "#6a3fc4", h: "#e8e0ff", crown: true, y: "#73eff7", Y: "#2a9fb0", j: "#ff5ad1" }
  ];

  const BOSSES = [
    { name: "Couch Slime", g: "#6cd86c", G: "#2f8f3f" },
    { name: "Snooze Blob", g: "#b9a3ff", G: "#6c55c9" },
    { name: "Snack Goblin", g: "#ffa24c", G: "#c2551a", horns: true, brows: true },
    { name: "Desk Dragon", g: "#ff5a5a", G: "#a3202e", horns: true, brows: true, raid: true },
    { name: "Remote Imp", g: "#4fd1c5", G: "#1f7a72", horns: true },
    { name: "Pizza Ogre", g: "#ffd34d", G: "#c28a12", brows: true },
    { name: "Scroll Wraith", g: "#9fb4e8", G: "#4a5f9a", brows: true },
    { name: "Procrastination King", g: "#c77dff", G: "#6a2c9a", horns: true, brows: true, crown: true, raid: true }
  ];

  const CHESTS = {
    common: { c: "#c07a3a", C: "#7a3e12", b: "#9aa4b5" },
    rare: { c: "#3b82f6", C: "#1e4fa8", b: "#e0e6f0" },
    epic: { c: "#9b5de5", C: "#5a2a9a", b: "#ffc93c" }
  };

  const cache = {};
  function draw(rows, pal, scale) {
    const c = document.createElement("canvas");
    c.width = rows[0].length * scale;
    c.height = rows.length * scale;
    const ctx = c.getContext("2d");
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const col = pal[row[x]];
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(x * scale, y * scale, scale, scale);
      }
    });
    return c.toDataURL();
  }
  function url(key, make) {
    if (!cache[key]) cache[key] = make();
    return cache[key];
  }

  const S = 4; // native drawing scale; CSS sizes the image
  const hero = (tier) => url("hero" + tier, () => {
    const g = GEAR[Math.min(tier, GEAR.length - 1)];
    const rows = HERO.slice();
    if (g.crown) CROWN.forEach((r, i) => { rows[i] = r; });
    return draw(rows, { ...BASE, ...g }, S);
  });
  const boss = (i) => url("boss" + i, () => {
    const b = BOSSES[i % BOSSES.length];
    const rows = MONSTER.slice();
    if (b.horns) HORNS.forEach((r, k) => { rows[k] = r; });
    if (b.crown) CROWN.forEach((r, k) => { rows[k] = r; });
    if (b.brows) rows[6] = BROW_ROW;
    return draw(rows, { ...BASE, ...b }, S);
  });
  const chest = (tier, open) => url("chest" + tier + open, () => draw(open ? CHEST_OPEN : CHEST, { ...BASE, ...CHESTS[tier] }, S));
  const coin = () => url("coin", () => draw(COIN, BASE, S));

  window.Sprites = { hero, boss, chest, coin, GEAR, BOSSES };
})();
