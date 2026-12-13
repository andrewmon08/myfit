// RPG layer: weekly boss battles, hero stats/gear and loot chests.
// Everything is derived from saved history, like XP, so backups stay compatible.
(() => {
  "use strict";

  const WEEK = 7 * 864e5;
  const DMG = { finish: 50, warmup: 25, walkMin: 2 };
  const BOSS_XP = 150;
  // Bosses defeated needed for each armour tier (see Sprites.GEAR).
  const GEAR_AT = [0, 1, 3, 6, 10, 15];

  const ITEMS = [
    { id: "band", icon: "🎽", name: "Lucky Sweatband", tier: "common" },
    { id: "banana", icon: "🍌", name: "Banana of Vigor", tier: "common" },
    { id: "shake", icon: "🥤", name: "Protein Shake", tier: "common" },
    { id: "cap", icon: "🧢", name: "Gym Cap", tier: "common" },
    { id: "egg", icon: "🍳", name: "Breakfast of Champs", tier: "common" },
    { id: "gloves", icon: "🧤", name: "Iron Grip Gloves", tier: "rare" },
    { id: "shoes", icon: "👟", name: "Swift Sneakers", tier: "rare" },
    { id: "phones", icon: "🎧", name: "Hype Headphones", tier: "rare" },
    { id: "towel", icon: "🧣", name: "Towel of Focus", tier: "rare" },
    { id: "dumbbell", icon: "💎", name: "Crystal Dumbbell", tier: "epic" },
    { id: "scale", icon: "🐉", name: "Dragon Scale", tier: "epic" },
    { id: "crown", icon: "👑", name: "Crown of Gains", tier: "epic" },
    { id: "feather", icon: "🪶", name: "Phoenix Feather", tier: "epic" }
  ];
  const GOLD = { common: [10, 20], rare: [25, 45], epic: [60, 100] };
  const ITEM_CHANCE = { common: 0.3, rare: 0.65, epic: 1 };

  function weekKey(d) {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return x.getTime();
  }

  // Deterministic RNG so a workout always gives the same loot.
  function rng(seedStr) {
    let h = 1779033703 ^ seedStr.length;
    for (let i = 0; i < seedStr.length; i++) {
      h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return () => {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return ((h ^= h >>> 16) >>> 0) / 4294967296;
    };
  }

  function rollChest(seed, forced, perfect) {
    const r = rng(seed);
    let tier = forced;
    if (!tier) {
      const roll = r() + (perfect ? 0.1 : 0);
      tier = roll > 0.93 ? "epic" : roll > 0.65 ? "rare" : "common";
    }
    const [lo, hi] = GOLD[tier];
    const gold = lo + Math.floor(r() * (hi - lo + 1));
    let item = null;
    if (r() < ITEM_CHANCE[tier]) {
      const pool = ITEMS.filter((i) => i.tier === tier);
      item = pool[Math.floor(r() * pool.length)];
    }
    return { tier, gold, item };
  }

  const bossFor = (wi) => {
    const def = Sprites.BOSSES[wi % Sprites.BOSSES.length];
    const base = Math.min(1000 + 60 * wi, 2400);
    return { index: wi % Sprites.BOSSES.length, wi, name: def.name, raid: !!def.raid, hp: Math.round(base * (def.raid ? 1.4 : 1)) };
  };

  const defOf = (day, id) => (PROGRAM[day] && PROGRAM[day].items.find((x) => x.id === id)) || {};

  // Damage for one completed set.
  function setDamage(type, reps, weight) {
    if (type === "check") return DMG.warmup;
    const r = type === "time" ? Math.round((+reps || 0) / 3) : +reps || 0;
    return 8 + r + Math.round(((+weight || 0) * r) / 8);
  }

  function workoutDamage(h) {
    let dmg = DMG.finish;
    for (const it of h.items) {
      const def = defOf(h.day, it.id);
      if (def.type === "check") { if (it.done) dmg += DMG.warmup; continue; }
      for (const reps of it.sets) dmg += setDamage(def.type, reps, it.weight);
    }
    return dmg;
  }

  // Damage from ticked sets in the workout that's in progress.
  function liveDamage(cur) {
    if (!cur) return 0;
    let dmg = 0;
    cur.items.forEach((it, i) => {
      const def = PROGRAM[cur.day].items[i];
      it.sets.forEach((s) => { if (s.done) dmg += setDamage(def.type, s.reps || def.max, it.weight); });
    });
    return dmg;
  }

  function compute(state) {
    // Starting Fri–Sun? The first boss stays until the end of next week.
    const s0 = new Date(state.startDate || Date.now());
    s0.setDate(s0.getDate() + 3);
    const start = weekKey(s0);
    const wiOf = (d) => Math.max(0, Math.round((weekKey(d) - start) / WEEK));
    const events = [];
    let volume = 0, coreWork = 0;
    state.history.forEach((h, idx) => {
      events.push({ date: h.date, dmg: workoutDamage(h), idx });
      for (const it of h.items) {
        const def = defOf(h.day, it.id);
        const ex = EXERCISES[it.id];
        for (const reps of it.sets) {
          if (def.type !== "time") volume += (parseFloat(it.weight) || 0) * (+reps || 0);
          if (ex && ex.bend === "floor") coreWork += +reps || 0;
        }
      }
    });
    state.walks.forEach((w) => events.push({ date: w.date, dmg: (+w.minutes || 0) * DMG.walkMin, walk: true }));
    events.sort((a, b) => new Date(a.date) - new Date(b.date));

    const dealt = {};
    const defeated = [];
    const loot = {};
    let gold = 0;
    const items = {};
    const gain = (chest) => {
      gold += chest.gold;
      if (chest.item) items[chest.item.id] = (items[chest.item.id] || 0) + 1;
    };
    for (const e of events) {
      const wi = wiOf(e.date);
      const boss = bossFor(wi);
      const before = dealt[wi] || 0;
      dealt[wi] = before + e.dmg;
      if (e.idx !== undefined) {
        const h = state.history[e.idx];
        const chest = rollChest("w" + h.date, null, h.items.every((it) => it.done));
        gain(chest);
        loot[e.idx] = { chest };
      }
      if (before < boss.hp && dealt[wi] >= boss.hp) {
        const chest = rollChest("b" + wi, "epic");
        gain(chest);
        defeated.push({ ...boss, date: e.date, chest });
        if (e.idx !== undefined) loot[e.idx].boss = defeated[defeated.length - 1];
      }
    }

    const weekCounts = {};
    state.history.forEach((h) => { const k = weekKey(h.date); weekCounts[k] = (weekCounts[k] || 0) + 1; });
    const activeWeeks = Object.values(weekCounts).filter((n) => n >= 2).length;
    const walkTotal = state.walks.reduce((a, w) => a + (+w.minutes || 0), 0);

    const kills = defeated.length;
    let tier = 0;
    GEAR_AT.forEach((n, t) => { if (kills >= n) tier = t; });

    const wi = wiOf(Date.now());
    const boss = bossFor(wi);
    const live = liveDamage(state.current);
    const dmg = (dealt[wi] || 0) + live;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const daysLeft = Math.round((start + (wi + 1) * WEEK - today) / 86400000);

    return {
      gold, items, loot, defeated, kills, tier,
      gear: Sprites.GEAR[tier],
      nextGearAt: GEAR_AT[tier + 1],
      stats: {
        STR: 1 + Math.floor(Math.sqrt(volume / 40)),
        END: 1 + Math.floor(Math.sqrt(walkTotal / 4)),
        VIT: 1 + 3 * activeWeeks,
        CORE: 1 + Math.floor(Math.sqrt(coreWork / 3))
      },
      week: { boss, dmg, live, hp: boss.hp, left: Math.max(0, boss.hp - dmg), down: dmg >= boss.hp,
        downSaved: (dealt[wi] || 0) >= boss.hp, daysLeft }
    };
  }

  // Hook RPG results into Game stats: boss kills grant XP and badges.
  const baseStats = Game.computeStats;
  Game.computeStats = (state) => {
    const s = baseStats(state);
    s.rpg = compute(state);
    s.xp += s.rpg.kills * BOSS_XP;
    s.lvl = Game.levelFromXP(s.xp);
    s.badges = Game.BADGES.filter((b) => b.test(s)).map((b) => b.id);
    return s;
  };
  Game.BADGES.push(
    { id: "boss1", icon: "⚔️", name: "Boss Slayer", desc: "Defeat your first weekly boss", test: (s) => !!s.rpg && s.rpg.kills >= 1 },
    { id: "raid1", icon: "🐲", name: "Raid Hero", desc: "Defeat a raid boss", test: (s) => !!s.rpg && s.rpg.defeated.some((b) => b.raid) },
    { id: "collector", icon: "🎒", name: "Collector", desc: "Find every loot item", test: (s) => !!s.rpg && ITEMS.every((i) => s.rpg.items[i.id]) }
  );

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TIER_LABEL = { common: "Common", rare: "Rare", epic: "Epic" };

  // ---------- views ----------
  function heroCard(s, bar, streak) {
    const r = s.rpg;
    const statRow = (k, icon) => `<div class="hstat"><span>${icon} ${k}</span>
      <div class="hbar"><div style="width:${Math.min(100, (r.stats[k] / 50) * 100)}%"></div></div><b>${r.stats[k]}</b></div>`;
    return `<div class="card hero-card">
      <div class="row hero-top">
        <div class="scene"><img class="spr hero-spr" src="${Sprites.hero(r.tier)}" alt="Your hero"></div>
        <div class="hero-info">
          <div class="lvl-num">Lv ${s.lvl.level}</div>
          <div class="muted">${esc(s.lvl.title)}</div>
          <div class="gear">🛡️ ${esc(r.gear.name)}</div>
          <div class="row hero-chips">
            <span class="gold-chip"><img class="spr coin" src="${Sprites.coin()}" alt="">${r.gold}</span>
            <span class="mini-chip">${streak ? "🔥" : "🌱"} ${streak} wk</span>
            <span class="mini-chip">🏅 ${s.badges.length}</span>
          </div>
        </div>
      </div>
      <div class="hstats">${statRow("STR", "💪")}${statRow("END", "👟")}${statRow("VIT", "❤️")}${statRow("CORE", "🧘")}</div>
      ${bar("lvl", (s.lvl.into / s.lvl.need) * 100, "xpbar big")}
      <p class="muted" style="margin:6px 0 0">${s.lvl.into} / ${s.lvl.need} XP to Lv ${s.lvl.level + 1}${r.nextGearAt !== undefined
        ? ` · next armour after ${r.nextGearAt - r.kills} more boss${r.nextGearAt - r.kills > 1 ? "es" : ""}` : " · max armour!"}</p>
    </div>`;
  }

  function bossCard(s, bar) {
    const w = s.rpg.week;
    const pct = (w.left / w.hp) * 100;
    return `<div class="card boss-card ${w.down ? "defeated" : ""}">
      <div class="row between"><h3>${w.boss.raid ? "🐲 RAID BOSS" : "⚔️ Weekly Boss"}</h3>
        <span class="muted">${w.down ? "Defeated!" : `${w.daysLeft} day${w.daysLeft > 1 ? "s" : ""} left`}</span></div>
      <div class="battle">
        <img class="spr hero-mini" src="${Sprites.hero(s.rpg.tier)}" alt="">
        <span class="vs">VS</span>
        <img class="spr boss-spr" src="${Sprites.boss(w.boss.index)}" alt="${esc(w.boss.name)}">
      </div>
      <div class="row between"><b class="boss-name">${esc(w.boss.name)}</b><span class="muted">${w.left} / ${w.hp} HP</span></div>
      ${bar("bosshp", pct, "progress hp")}
      <p class="muted" style="margin:6px 0 0">${w.down
        ? "Victory! New boss arrives Monday."
        : "Every set you tick hits the boss (heavier = more damage). Walking deals 2 dmg/min."} Defeat bosses for epic chests, +${BOSS_XP} XP and armour upgrades.</p>
    </div>`;
  }

  function sessionBoss(s, bar) {
    const w = s.rpg.week;
    return `<div class="row sess-boss">
      <img class="spr boss-tiny" src="${Sprites.boss(w.boss.index)}" alt="">
      <div style="flex:1"><div class="row between"><small>${esc(w.boss.name)}</small><small>${w.left} HP</small></div>
      ${bar("sessboss", (w.left / w.hp) * 100, "progress hp")}</div>
    </div>`;
  }

  function inventoryCard(s) {
    const r = s.rpg;
    const found = ITEMS.filter((i) => r.items[i.id]).length;
    return `<div class="card">
      <h3>🎒 Loot <span class="muted">${found}/${ITEMS.length} found · <img class="spr coin" src="${Sprites.coin()}" alt="">${r.gold} gold</span></h3>
      <div class="inv">${ITEMS.map((i) => r.items[i.id]
        ? `<div class="inv-slot ${i.tier}" title="${esc(i.name)}"><span>${i.icon}</span><b>${r.items[i.id] > 1 ? "×" + r.items[i.id] : ""}</b><small>${esc(i.name)}</small></div>`
        : `<div class="inv-slot empty" title="Not found yet"><span>?</span><small>${TIER_LABEL[i.tier]}</small></div>`).join("")}</div>
      <h3 style="margin-top:16px">⚔️ Bosses defeated: ${r.kills}</h3>
      <div class="trophies">${r.defeated.length
        ? r.defeated.slice().reverse().map((b) => `<img class="spr boss-trophy" src="${Sprites.boss(b.index)}" title="${esc(b.name)}" alt="${esc(b.name)}">`).join("")
        : `<p class="muted">None yet — defeat this week's boss!</p>`}</div>
    </div>`;
  }

  // Extra section for the end-of-workout celebration: chest opening + boss defeat.
  function celebrateExtra(after) {
    const r = after.rpg;
    const idx = Object.keys(r.loot).map(Number);
    const last = idx.length ? r.loot[Math.max(...idx)] : null;
    if (!last) return null;
    const { chest, boss } = last;
    const best = boss ? "epic" : chest.tier;
    const lines = [[chest, "Workout"], [boss && boss.chest, "Boss"]].filter(([c]) => c).map(([c, src]) =>
      `<div class="loot-line ${c.tier}"><small>${src} chest:</small> <img class="spr coin" src="${Sprites.coin()}" alt="">+${c.gold}${c.item ? ` · ${c.item.icon} ${esc(c.item.name)} <small>(${TIER_LABEL[c.item.tier]})</small>` : ""}</div>`).join("");
    return {
      html: `${boss ? `<div class="boss-down"><img class="spr boss-spr ko" src="${Sprites.boss(boss.index)}" alt="">
          <div class="levelup">BOSS DEFEATED!</div><p class="muted">${esc(boss.name)} · +${BOSS_XP} XP</p></div>` : ""}
        <div class="loot">
          <p class="muted">${boss ? "2 chests!" : `${TIER_LABEL[best]} chest!`}</p>
          <img class="spr chest shake" src="${Sprites.chest(best, false)}" alt="Loot chest">
          <div class="loot-out hidden">${lines}</div>
        </div>`,
      init(ov) {
        const img = ov.querySelector(".chest");
        setTimeout(() => {
          img.src = Sprites.chest(best, true);
          img.classList.remove("shake");
          img.classList.add("pop-in");
          ov.querySelector(".loot-out").classList.remove("hidden");
          const rc = img.getBoundingClientRect();
          Game.burst(rc.left + rc.width / 2, rc.top + rc.height / 3, 20, 90);
          Game.sound("chest");
          Game.buzz([40, 30, 80]);
        }, 1600);
      }
    };
  }

  window.RPG = { compute, setDamage, heroCard, bossCard, sessionBoss, inventoryCard, celebrateExtra, ITEMS, BOSS_XP };
})();
