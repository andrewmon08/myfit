// Kairosoft-style chibi pixel sprites, drawn from character grids into cached <img> data URLs.
(() => {
  "use strict";

  // Mirror each half-row around the centre seam.
  function mirror(pattern) {
    return pattern.split(" ").map(left => left + [...left].reverse().join(""));
  }

  // 20 x 30, three-quarter view facing right.
  const HEAD = [
    "....................",
    ".......kkkkkk.......",
    ".....kkHHhhhhkk.....",
    "....kHHHHHHhhhhk....",
    "...khHHtHHttHhhuk...",
    "...kHttHHHHHHhhuk...",
    "...kHHhhHhhHhhhuk...",
    "...kuuhhuhhhuhhuk...",
    "...kuuhhSSssShSSk...",
    "...kuuhsssesssesk...",
    "...kSShsssesssesk...",
    "...kSsssssesssesk...",
    "....kuSSrrssssrrk...",
    ".....kSSsssmmssk....",
    "......kkSSSSSSk....."
  ];
  const CROWN = mirror(".....yk..y .....yYkyy .....yywyj .....kYYYY");
  const COLLAR = [".....kjjjjjjjJk.....", "....kjwwjjjjJJJk...."];
  const JACKETS = [
    "....kwaaakaaaaak.... ....kaaakaaaaaak.... ....kAAAkaaaaaAk....",
    "....kaabbkwaaaak.... ....kAabkaaAaabk.... ....kbbbkaAaaAbk....",
    "....kwwaakawawak.... ....kaaAkwAaAaAk.... ....kAAAkaAaAaAk....",
    "...kkwwaaAkaawAk.... ...kwaaaAkwwaaAk.... ....kAAAkaaaaaAk....",
    "...kywwyaAykywyk.... ...kyaaYYkwyaaYk.... ....kYYYkaayyaYk....",
    "...kywwaAaykywyk.... ...kyaaYYkwjaaYk.... ....kAAAkayyaaAk...."
  ].map(pattern => pattern.split(" "));
  const LEGS = [
    "....ksskAaaaaAkk....",
    "....kwskAaaaaAkSk...",
    "....kSSklllYYlkSk...",
    ".....kkpppppppkk....",
    ".....kqpppPPppPk....",
    ".....kpppPkkppPk....",
    ".....kpppPkkppPk....",
    ".....kwwwwkkwwwk....",
    ".....kbBBbbkkbBBbk..",
    ".....kkkkkkkkkkkkk.."
  ];

  const HERO_COLORS = {
    h: "#74381f", H: "#b65628", t: "#f59848", u: "#45202a",
    s: "#ffdfa5", S: "#ec965e", r: "#ff9375", m: "#a9382f",
    j: "#ed3524", J: "#961f24", p: "#255cab", q: "#409ee0",
    b: "#622d24", l: "#41202b"
  };


  // Each boss has a separate silhouette, face and stance.
  const MONSTERS = [
    // Couch Slime
    "........ ........ ........ ......kk ....kkgg ...kgggg ..kggggg ..kggggg .kggGGgg .kggkwGg .kggkkgg kggRgggg kggggggk kGgggggg kGGggggG .kkGGGGG ...kkkkk",
    // Snooze Blob
    "........ ........ ....kkkk ...kyyyy ..kyjjjj ..kwjJjj .kwwkkkk ..kkgggg .kgggggg .kgkggkg .kggkkgg .kggRggk ..kggggw .kkGGggg kggkGGGG kGGGkkkk .kkk....",
    // Snack Goblin
    "........ ....k... ....kyk. k...kYkk kgkkgggg kGggkkgg .kGgwwkk ..kgwkwg ..kgwwgg .kkggggG kggkwwkk kGgkwwcc .kkkcccc ..kgkCCC ..kGGkkk .kggGk.. .kkkkk..",
    // Desk Dragon
    "..k..... ..kyk... ..kYyk.k ...kYkkg k..kgggg kgkkkkgg kGkgwykk kGkgwkwg kGGkgggg kGkgGgkk .kkgwwgg .kgkggGG kggkGyyy kGkgGYYY .kkgGyyy .kwwkgGG .kkkkkkk",
    // Remote Imp
    ".kk..... .kyk.... .kYyk.kk ..kYkkgg ...kgggg kkgggggg kgkgkkkg kGkgkykg .kkgkkkg ..kgRggk ...kgwwg .kkkkGGG kggkkgjj kGGkkgww .kkgkGGG ..kGkkkk ..kk....",
    // Pizza Ogre
    "........ ......kk ....kkyy ...kyyjj ..kyjjyy .kCCCCCC .kkggggg kgkkkggg kGgwwkkg .kgwkwgg kgggggGG kgwggggk kGwwkkky .kGggggg ..kkGGGG .kggkkkk .kkk....",
    // Scroll Wraith
    ".......k .....kkg ....kggg ...kggGG ..kggGkk ..kgGkkk .kgGkyyk .kgGkkyy .kgGkkkk kgkgGkkk kGkkgGGG .kkgggGG ..kgGggG .kgGkkgg .kGk..kG .kk....k ........",
    // Procrastination King
    "..y....y ..yy..yy ..YyYYyj ..yyjjyy ..kYYYYY .kgggggg .kGkkkgg .kGwwwkk .kGwkwgg .kgggggg kwwggkkk kwjkwggg kjjwkGGy kJjjwkyj kJjjwkGy kyYYykGG .kkkkkkk"
  ].map(mirror);
  MONSTERS[0][6] = "..kgwwgggggggk..";
  MONSTERS[0][7] = "..kwgggggggggk..";

  const CHEST = mirror("..kkkkk .kwbbbc kbccccc kbccccc kykbbkk kbcckyw kbcckYk kbCCCCC kbbbbbb kkkkkkk");
  const CHEST_OPEN = mirror("..kkkkk .kbbbbb kbcCCCC kbCkkky kkyyJyw kywYyyy kbbbkyy kbCCkYk kbbbbbb kkkkkkk");
  const COIN = [
    "..kkkk..",
    ".kwyyYk.",
    "kwyYYyYk",
    "kyYwyYYk",
    "kyYyyYYk",
    "kyyYYyYk",
    ".kYYYYk.",
    "..kkkk.."
  ];

  const SHADING = {
    S: "#e99775", H: "#bc7541", u: "#46263a", P: "#242747", B: "#a56339",
    R: "#ff9584", J: "#92294b", c: "#eead55", C: "#a25229"
  };

  const BASE = { ...SHADING, k: "#1a1022", s: "#ffd3a8", e: "#1a1a2e", r: "#ff9aa2", m: "#c0504d", w: "#ffffff",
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
  function paint(rows, pal, scale) {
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
    return c;
  }
  function draw(rows, pal, scale) {
    return paint(rows, pal, scale).toDataURL();
  }
  function url(key, make) {
    if (!cache[key]) cache[key] = make();
    return cache[key];
  }

  const S = 4; // native drawing scale; CSS sizes the image
  const hero = (tier) => url("hero" + tier, () => {
    const index = Math.min(tier, GEAR.length - 1);
    const g = GEAR[index];
    const rows = [...HEAD, ...COLLAR, ...JACKETS[index], ...LEGS];
    if (g.crown) rows.splice(0, CROWN.length, ...CROWN);
    return draw(rows, { ...BASE, ...g, ...HERO_COLORS }, 3);
  });
  const boss = (i) => url("boss" + i, () => {
    const b = BOSSES[i % BOSSES.length];
    return draw(MONSTERS[i % BOSSES.length], { ...BASE, ...b }, S);
  });
  const chest = (tier, open) => url("chest" + tier + open, () => draw(open ? CHEST_OPEN : CHEST, { ...BASE, ...CHESTS[tier] }, S));
  const coin = () => url("coin", () => draw(COIN, BASE, S));

  // Echo's ten silhouettes use a shared 16px grid, displayed at 32px.
  const ECHO = [
    { name: "Mystic Egg", colors: "b398ff 7750ba ffd879 fef7cc",
      pixels: "................ ................ ................ .......kkk...... ......kaask..... .....kawaaak.... .....kwaagak.... ....kaaagggk.... ....kbaagask.... ....kbagaaak.... .....kbbgbk..... ......kkkk...... ................ ................ ................ ................" },
    { name: "Hatchling", colors: "72e2c2 279e99 ffc771 fff5ce",
      pixels: "................ ................ .....k...k...... ....kgkkkgk..... ....kaaaaabk.... ...kaawaaaaak... ...kaaeaaaekk... ...kbaeraaeak... ....ksassask.... ....kssasssk.... ....kbbsbbbk.... .....kbbbbk..... ......kkkk...... ................ ................ ................" },
    { name: "Baby Wyrm", colors: "62dcb1 228b85 ffcc69 fff7c1",
      pixels: "................ .......k...k.... ......kak.kak... ......kabbaa.... .....kaaawaak... .....kaaaaaaak.. .....kaaaaeaaak. .....kbaaaeaaak. ......kbrrassssk .k...kakbbssssk. .kkkkaaskkkkk... ..kbaaassk...... ...kbbkaak...... ....kkkak....... .......kk....... ................" },
    { name: "Wingling", colors: "58cfd4 3478ab ffba62 fff3c2",
      pixels: "................ ......k....k.... ......kgkkkgk... kk....kaabaaau.. kakkkkaaawaak... kbaakkaaaaaaak.. .kbaakaaaaeaaak. ..kkbkbaaaeaaak. ....u.kbrrassssk .k...kakbbssssk. .kkkkaaskkkkk... ..kbaaassk...... ...kbbkaak...... ....kkkak....... .......kk....... ................" },
    { name: "Ember Drake", colors: "ff6947 b02b43 ffd049 fff1ad",
      pixels: "................ ......k....k.... ......kgkkkgk... kk....kaabaaau.. kakkkkaaawaak... kbaakkaaaaaaak.. .kgaakaaaaeaaak. ugakbkbaaaeaaak. gag.u.kbrrassssk ugk..kakbbssssk. .kkkkaaskkkkk... ..kbaaassk...... ...kbbkaak...... ....kkkak....... .......kk....... ................" },
    { name: "Frost Drake", colors: "89edff 3b84d4 cdfcff ffffff",
      pixels: "................ .......k...k.... ......ksk.ksk... kk...ksgkkgsk... kakkkkkaabaak... kbaakkaaaaaaak.. .kbaakaaaaeaaak. ..kkbkbaaaeaaak. us..u.kbrrassssk sgs..kakbbssssk. ugkkkaaskkkkk... ..kbaaassk...... ...kbbkaak...... ....kkkak....... .......kk....... ................" },
    { name: "Storm Drake", colors: "ffda42 d47127 82f6ff fffcd8",
      pixels: "................ .......kk...kk.. ......kgk..kgk.. kk...kgakkkgk... kakkkkkaabaaa... kbaakkaaaaaaak.. .kgaakaaaaeaaak. uggkbkbaaaeaaak. ggu.u.kbrrassssk ugg..kakbbssssk. ugkkkaaskkkkk... ..kbaaassk...... ...kbbkaak...... ....kkkak....... .......kk....... ................" },
    { name: "Shadow Drake", colors: "8560be 423365 e793ff d3acff",
      pixels: "................ k....k.....k.... kk...kgk..kgk... kgkk..kggkaaak.. kbagkkkaabaaa... .kbaakaaaaaaak.. kkbbakaaaaeaaak. ..gkbkbaaaeaaak. ugb.kkkbrrassssk ggb..kakbbssssk. ugkkkaaskkkkk... ..kbaaassk...... ...kbbkaak...... ....kkkak....... .......kk....... ................" },
    { name: "Celestial Drake", colors: "fff5db a6beda ffb731 fffef6",
      pixels: "......ugggggu... k....kguuu.kgu.. kk...kggggggk... kgkk..kggkaaak.. kbagkkkaabaaa... .kbaakaaaaaaak.. kkbbakaaaaeaaak. .gkkbkbaaaeaaak. gsg.kkkbrrassssk ug...kakbbssssk. .kkkkaaskkkkk... ..kbaaassk...... ...kbbkaak...... ....kkkak....... .......kk....... ................" },
    { name: "Ancient Dragon", colors: "5dd6bd 226080 ffb537 fff0ab",
      pixels: "..ug..u......u.. k.ggkkgk.k..kgk. kkkgk.kgkgkkgk.. kgkkg.kggsgggk.. kbagkkakaaaak... .kbaakaaaaaaak.. kkbbakaaaaeaaak. .gkkbkbaaaeaaak. gsg.kkkbrrassssk ug...kakbbssssk. .kkkkaaskkkkk... ..kbaaassk...... ...kbbkaak...... ....kkkak....... .......kk....... ................" }
  ];

  function echo(cycle) {
    if (!Number.isSafeInteger(cycle) || cycle < 1) return null;
    const index = (cycle - 1) % ECHO.length;
    const stage = ECHO[index];
    const rebirth = Math.floor((cycle - 1) / ECHO.length);
    const src = url("echo-" + index, () => {
      const [a, b, g, s] = stage.colors.split(" ").map((hex) => "#" + hex);
      const palette = { a, b, g, s, k: "#1c122b", u: "#201329", w: "#ffffff",
        e: index === 7 ? "#ff8efa" : "#211628", r: "#ff9c80" };
      const tile = paint(stage.pixels.split(" "), palette, 1);
      // One pixel of padding around the sprite keeps the white stroke intact.
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 34;
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      for (let x = 0; x <= 2; x++) {
        for (let y = 0; y <= 2; y++) ctx.drawImage(tile, x, y, 32, 32);
      }
      ctx.globalCompositeOperation = "source-in";
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, 34, 34);
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(tile, 1, 1, 32, 32);
      return canvas.toDataURL();
    });
    return { src, name: stage.name, stage: index + 1, rebirth };
  }

  window.Sprites = { echo, hero, boss, chest, coin, GEAR, BOSSES };
})();
