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
    const curWi = wiOf(Date.now());
    // Hardcore (1 life) applies from the first full week after it was switched on.
    const hcFrom = state.hardcoreFrom ? weekKey(new Date(state.hardcoreFrom).getTime() + 3 * 864e5) : Infinity;
    const isHardcore = (wi) => start + wi * WEEK >= hcFrom;

    const events = [];
    state.history.forEach((h, idx) => events.push({ date: h.date, dmg: workoutDamage(h), idx }));
    state.walks.forEach((w) => events.push({ date: w.date, dmg: (+w.minutes || 0) * DMG.walkMin, mins: +w.minutes || 0 }));
    events.sort((a, b) => new Date(a.date) - new Date(b.date));
    const byWeek = {};
    for (const e of events) (byWeek[wiOf(e.date)] = byWeek[wiOf(e.date)] || []).push(e);

    // A "run" is one hero's life; it resets when a boss survives a hardcore week.
    const freshRun = () => ({ gold: 0, items: {}, defeated: [], volume: 0, coreWork: 0, walk: 0, workoutsByWeek: {} });
    let run = freshRun(), runStart = 0, curDealt = 0;
    const deaths = [], allDefeated = [], everItems = {}, loot = {};
    const gain = (chest) => {
      run.gold += chest.gold;
      if (chest.item) {
        run.items[chest.item.id] = (run.items[chest.item.id] || 0) + 1;
        everItems[chest.item.id] = true;
      }
    };
    for (let wi = 0; wi <= curWi; wi++) {
      const boss = bossFor(wi - runStart);
      let dealt = 0;
      for (const e of byWeek[wi] || []) {
        const before = dealt;
        dealt += e.dmg;
        if (e.idx !== undefined) {
          const h = state.history[e.idx];
          run.workoutsByWeek[wi] = (run.workoutsByWeek[wi] || 0) + 1;
          for (const it of h.items) {
            const def = defOf(h.day, it.id);
            const ex = EXERCISES[it.id];
            for (const reps of it.sets) {
              if (def.type !== "time") run.volume += (parseFloat(it.weight) || 0) * (+reps || 0);
              if (ex && ex.bend === "floor") run.coreWork += +reps || 0;
            }
          }
          const chest = rollChest("w" + h.date, null, h.items.every((it) => it.done));
          gain(chest);
          loot[e.idx] = { chest };
        } else run.walk += e.mins;
        if (before < boss.hp && dealt >= boss.hp) {
          const chest = rollChest("b" + wi, "epic");
          gain(chest);
          const kill = { ...boss, date: e.date, chest };
          run.defeated.push(kill);
          allDefeated.push(kill);
          if (e.idx !== undefined) loot[e.idx].boss = kill;
        }
      }
      if (wi === curWi) curDealt = dealt;
      else if (dealt < boss.hp && isHardcore(wi)) {
        deaths.push({ wi, boss, at: start + (wi + 1) * WEEK, kills: run.defeated.length, gold: run.gold,
          items: Object.keys(run.items).length, tier: tierFor(run.defeated.length) });
        runStart = wi + 1;
        run = freshRun();
      }
    }

    const kills = run.defeated.length;
    const tier = tierFor(kills);
    const boss = bossFor(curWi - runStart);
    const live = liveDamage(state.current);
    const dmg = curDealt + live;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const daysLeft = Math.round((start + (curWi + 1) * WEEK - today) / 86400000);
    const activeWeeks = Object.values(run.workoutsByWeek).filter((n) => n >= 2).length;

    return {
      gold: run.gold, items: run.items, loot, defeated: run.defeated, kills, tier,
      allDefeated, everItems, deaths,
      gear: Sprites.GEAR[tier],
      nextGearAt: GEAR_AT[tier + 1],
      stats: {
        STR: 1 + Math.floor(Math.sqrt(run.volume / 40)),
        END: 1 + Math.floor(Math.sqrt(run.walk / 4)),
        VIT: 1 + 3 * activeWeeks,
        CORE: 1 + Math.floor(Math.sqrt(run.coreWork / 3))
      },
      week: { boss, dmg, live, hp: boss.hp, left: Math.max(0, boss.hp - dmg), down: dmg >= boss.hp,
        downSaved: curDealt >= boss.hp, daysLeft, hardcore: isHardcore(curWi) }
    };
  }

  function tierFor(kills) {
    let tier = 0;
    GEAR_AT.forEach((n, t) => { if (kills >= n) tier = t; });
    return tier;
  }

  // Hook RPG results into Game stats: boss kills grant XP and badges.
  // After a death, level/XP only count what this hero has earned; badges remember your best.
  const baseStats = Game.computeStats;
  Game.computeStats = (state) => {
    const s = baseStats(state);
    const r = s.rpg = compute(state);
    const xpBefore = (t) => baseStats({ ...state,
      history: state.history.filter((h) => new Date(h.date).getTime() < t),
      walks: state.walks.filter((w) => new Date(w.date).getTime() < t) }).xp;
    let prevXP = 0;
    let peak = 1;
    for (const d of r.deaths) {
      const x = xpBefore(d.at);
      d.level = Game.levelFromXP(x - prevXP + d.kills * BOSS_XP).level;
      peak = Math.max(peak, d.level);
      prevXP = x;
    }
    s.xpTotal = s.xp + r.allDefeated.length * BOSS_XP;
    s.xp = s.xp - prevXP + r.kills * BOSS_XP;
    s.lvl = Game.levelFromXP(s.xp);
    s.peakLevel = Math.max(peak, s.lvl.level);
    const forBadges = { ...s, lvl: { ...s.lvl, level: s.peakLevel } };
    s.badges = Game.BADGES.filter((b) => b.test(forBadges)).map((b) => b.id);
    return s;
  };
  Game.BADGES.push(
    { id: "boss1", icon: "⚔️", name: "Boss Slayer", desc: "Defeat your first weekly boss", test: (s) => !!s.rpg && s.rpg.allDefeated.length >= 1 },
    { id: "raid1", icon: "🐲", name: "Raid Hero", desc: "Defeat a raid boss", test: (s) => !!s.rpg && s.rpg.allDefeated.some((b) => b.raid) },
    { id: "collector", icon: "🎒", name: "Collector", desc: "Find every loot item", test: (s) => !!s.rpg && ITEMS.every((i) => s.rpg.everItems[i.id]) }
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
            <span class="mini-chip life" title="1 life — fail a weekly boss and this hero dies">❤️ 1 life</span>
            ${r.deaths.length ? `<span class="mini-chip" title="Heroes fallen">💀 ${r.deaths.length}</span>` : ""}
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
      ${w.down ? "" : w.hardcore
        ? `<p class="hc-warn ${w.daysLeft <= 2 ? "urgent" : ""}">💀 ${w.daysLeft <= 1 ? "LAST DAY! " : ""}If ${esc(w.boss.name)} survives until Sunday night, your hero dies and restarts at Lv 1.</p>`
        : `<p class="hc-warn safe">🛡️ Practice week — 1-life hardcore starts next Monday.</p>`}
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
      ${r.deaths.length ? `<h3 style="margin-top:16px">💀 Fallen heroes: ${r.deaths.length}</h3>
        <div class="graveyard">${r.deaths.slice().reverse().map((d) => `<div class="grave-row">
          <img class="spr boss-trophy" src="${Sprites.boss(d.boss.index)}" alt="">
          <span>Lv ${d.level} hero · slain by <b>${esc(d.boss.name)}</b><br><small class="muted">week ending ${new Date(d.at - 864e5).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</small></span>
        </div>`).join("")}</div>` : ""}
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

  // Full-screen "you died" notice for deaths not yet shown (first one in detail).
  function showDeath(list, s) {
    const d = list[0];
    const ov = document.createElement("div");
    ov.className = "celebrate death";
    ov.innerHTML = `
      <div class="celebrate-card">
        <div class="death-scene">
          <img class="spr fallen" src="${Sprites.hero(d.tier)}" alt="">
          <img class="spr boss-spr" src="${Sprites.boss(d.boss.index)}" alt="">
        </div>
        <div class="levelup dead">YOUR HERO HAS FALLEN</div>
        <p><b>${esc(d.boss.name)}</b> survived the week.</p>
        <div class="death-list">
          <p>❌ Lost: Lv ${d.level} · ${esc(Sprites.GEAR[d.tier].name)} · ${d.gold} gold · ${d.items} loot item${d.items === 1 ? "" : "s"} · ${d.kills} boss trophies</p>
          <p>✅ Kept: your workout log, weights, PRs and badges</p>
        </div>
        ${list.length > 1 ? `<p class="hc-warn">💀 ${list.length - 1} more hero${list.length > 2 ? "es" : ""} fell in the weeks after.</p>` : ""}
        <p class="muted">A new Lv 1 hero rises. This week's boss: <b>${esc(s.rpg.week.boss.name)}</b>.</p>
        <button class="btn wide danger" id="death-close">Rise again ⚔️</button>
      </div>`;
    document.body.appendChild(ov);
    Game.sound("boss");
    Game.buzz([300, 100, 300, 100, 600]);
    ov.querySelector("#death-close").addEventListener("click", () => {
      ov.classList.add("out");
      setTimeout(() => ov.remove(), 300);
    });
  }

  window.RPG = { compute, setDamage, heroCard, bossCard, sessionBoss, inventoryCard, celebrateExtra, showDeath, ITEMS, BOSS_XP };
})();
