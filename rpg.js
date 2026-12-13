// RPG layer: weekly boss battles, hero stats/gear and loot chests.
// Everything is derived from saved history, like XP, so backups stay compatible.
(() => {
  "use strict";

  const { weekKey, weeksSince } = Game;
  const DMG = { workout: 500, finish: 50, warmup: 25, walkMin: 2 };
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

  const BOSS_HP = [1000, 1150, 1300, 1650, 1350, 1400, 1500, 1800];
  const HP_STEP = [100, 80, 60, 30, 60, 60, 50, 0];
  const cycleName = (cycle) => cycle ? "NG+" + cycle : "NG";

  function bossFor(kills) {
    const index = kills % Sprites.BOSSES.length;
    const cycle = Math.floor(kills / Sprites.BOSSES.length);
    const def = Sprites.BOSSES[index];
    const hp = BOSS_HP[index] + Math.min(cycle, 5) * HP_STEP[index];
    return { index, wi: kills, cycle, name: def.name, raid: !!def.raid, hp };
  }

  // Bit order: training days, program variety, warm-ups, walking days.
  // After NG+10 rotate through pairs and triples, deterministically on reload.
  const ROTATION = [3, 5, 9, 6, 10, 12, 7, 11, 13, 14];
  function weeklyGoals(boss) {
    const { cycle, index } = boss;
    if (cycle < 6) return [];
    const mask = cycle <= 10 ? [1, 2, 4, 8, 15][cycle - 6]
      : ROTATION[((cycle - 11) * Sprites.BOSSES.length + index) % ROTATION.length];
    const goals = [
      ["Complete workouts on separate days", 3],
      ["Complete A, B and C", 3],
      ["Complete workouts with warm-ups", 3],
      ["Walk on separate days", 2]
    ];
    return goals.flatMap(([label, target], i) =>
      mask & (1 << i) ? [{ label, target, kind: i, count: 0 }] : []);
  }

  function updateGoals(goals, progress, event, session) {
    const day = new Date(event.date).getDay();
    if (event.mins > 0) progress.walks.add(day);
    if (session && event.complete) {
      progress.days.add(day);
      progress.types.add(session.day);
      if (session.items.some((it) => it.id === "warmup" && it.done)) progress.warmups++;
    }
    const counts = [progress.days.size, progress.types.size, progress.warmups, progress.walks.size];
    for (const goal of goals) goal.count = Math.min(goal.target, counts[goal.kind]);
  }

  const goalsMet = (goals) => goals.every((g) => g.count === g.target);

  const defOf = (day, id) => (PROGRAM[day] && PROGRAM[day].items.find((x) => x.id === id)) || {};
  const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

  function performance(reps, weight, recent) {
    if (!recent.length) return 1;
    const usualReps = mean(recent.map((x) => x.reps));
    const usualWeight = mean(recent.map((x) => x.weight));
    // Use average reps per set (seconds for carries), so moving to three sets
    // doesn't change the benchmark. Bodyweight movements only use reps.
    const repChange = Math.min(0.10, (reps / usualReps - 1) * 0.5);
    const loadChange = usualWeight > 0 ? Math.min(0.15, (weight / usualWeight - 1) * 0.75) : 0;
    return Math.max(0.9, Math.min(1.2, 1 + repChange + loadChange));
  }

  function plannedSets(session, start, live) {
    if ([2, 3].includes(session.plannedSets)) return session.plannedSets;
    // Older logs saved only ticked sets. A completed exercise tells us
    // which plan was used, even when the calendar changed.
    const full = session.items.find((it) => (live || it.done) && it.sets.length >= 2);
    if (full) return Math.min(3, full.sets.length);
    return weeksSince(start, session.date || session.startedAt) < 2 ? 2 : 3;
  }

  function scoreWorkout(session, recent, start, unit, live = false) {
    const plan = PROGRAM[session.day].items;
    const exercises = plan.filter((def) => def.type !== "check");
    const count = plannedSets(session, start, live);
    const warmup = session.items.find((it) => it.id === "warmup");
    const warmedUp = live ? warmup?.sets[0]?.done : warmup?.done;
    const base = DMG.workout - DMG.warmup - DMG.finish;
    let damage = warmedUp ? DMG.warmup : 0;
    let completed = 0;
    for (const def of exercises) {
      const it = session.items.find((item) => item.id === def.id);
      if (!it) continue;
      const sets = it.sets.slice(0, count);
      const values = live ? sets.filter((s) => s.done).map((s) => s.reps || def.max) : sets;
      const valid = values.map(Number).filter((n) => Number.isFinite(n) && n > 0);
      if (!valid.length) continue;
      const reps = mean(valid);
      const weight = Math.max(0, parseFloat(it.weight) || 0) * (unit === "lb" ? 0.45359237 : 1);
      const samples = recent.get(def.id) || [];
      const factor = performance(reps, weight, samples);
      const fraction = valid.length / count / exercises.length;
      damage += fraction * (base + DMG.workout * (factor - 1));
      if (valid.length === count) {
        completed++;
        if (!live && it.done !== false) {
          recent.set(def.id, [...samples.slice(-2), { reps, weight }]);
        }
      }
    }
    if (!live && completed === exercises.length) damage += DMG.finish;
    return { damage: Math.round(damage), complete: completed === exercises.length };
  }

  function compute(state) {
    const start = weekKey(Game.trainingStart(state) || state.walks[0]?.date || Date.now());
    const wiOf = (d) => Math.max(0, weeksSince(start, d));
    const curWi = wiOf(Date.now());
    // Late starters (Thu-Sat) get a practice period until Sunday.
    const enabled = new Date(state.hardcoreFrom);
    const hcFrom = state.hardcoreFrom ? weekKey(enabled, enabled.getDay() >= 4 ? 1 : 0) : Infinity;
    const isHardcore = (wi) => weekKey(start, wi) >= hcFrom;

    const events = [];
    state.history.forEach((h, idx) => events.push({ date: h.date, idx }));
    state.walks.forEach((w) => events.push({ date: w.date, dmg: (+w.minutes || 0) * DMG.walkMin, mins: +w.minutes || 0 }));
    events.sort((a, b) => new Date(a.date) - new Date(b.date));
    // Replay in date order so a workout never uses itself or a later result.
    const recent = new Map();
    for (const e of events) {
      if (e.idx !== undefined) {
        const h = state.history[e.idx];
        const score = scoreWorkout(h, recent, start, h.unit || state.unit);
        e.dmg = score.damage;
        e.complete = score.complete;
      }
    }
    const byWeek = {};
    for (const e of events) (byWeek[wiOf(e.date)] = byWeek[wiOf(e.date)] || []).push(e);

    // A "run" is one hero's life; it resets when a boss survives a hardcore week.
    const freshRun = () => ({ gold: 0, items: {}, defeated: [], volume: 0, coreWork: 0, walk: 0, workoutsByWeek: {} });
    let run = freshRun(), curDealt = 0;
    let boss, goals, defeated;
    let bestCycle = Number.isSafeInteger(state.bestCycle) ? Math.max(0, state.bestCycle) : 0;
    const deaths = [], allDefeated = [], everItems = {}, loot = {};
    const gain = (chest) => {
      run.gold += chest.gold;
      if (chest.item) {
        run.items[chest.item.id] = (run.items[chest.item.id] || 0) + 1;
        everItems[chest.item.id] = true;
      }
    };
    for (let wi = 0; wi <= curWi; wi++) {
      boss = bossFor(run.defeated.length);
      goals = weeklyGoals(boss);
      defeated = false;
      const progress = { days: new Set(), types: new Set(), walks: new Set(), warmups: 0 };
      let dealt = 0;
      for (const e of byWeek[wi] || []) {
        if (goals.length) updateGoals(goals, progress, e, state.history[e.idx]);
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
          loot[e.idx] = { chest, damage: e.dmg };
        } else run.walk += e.mins;
        if (!defeated && dealt >= boss.hp && goalsMet(goals)) {
          defeated = true;
          if (boss.index === Sprites.BOSSES.length - 1) bestCycle = Math.max(bestCycle, boss.cycle + 1);
          const chest = rollChest("b" + wi, "epic");
          gain(chest);
          const kill = { ...boss, date: e.date, chest };
          run.defeated.push(kill);
          allDefeated.push(kill);
          if (e.idx !== undefined) loot[e.idx].boss = kill;
        }
      }
      if (wi === curWi) curDealt = dealt;
      else if (!defeated && isHardcore(wi)) {
        deaths.push({ wi, boss, goals, at: weekKey(start, wi + 1), kills: run.defeated.length, gold: run.gold,
          items: Object.keys(run.items).length, tier: tierFor(run.defeated.length) });
        run = freshRun();
      }
    }

    const kills = run.defeated.length;
    const tier = tierFor(kills);
    const live = state.current ? scoreWorkout(state.current, recent, start, state.unit, true).damage : 0;
    const dmg = curDealt + live;
    const daysLeft = 7 - new Date().getDay();
    const activeWeeks = Object.values(run.workoutsByWeek).filter((n) => n >= 2).length;

    return {
      gold: run.gold, items: run.items, loot, defeated: run.defeated, kills, tier,
      allDefeated, everItems, deaths, bestCycle,
      gear: Sprites.GEAR[tier],
      nextGearAt: GEAR_AT[tier + 1],
      stats: {
        STR: 1 + Math.floor(Math.sqrt(run.volume / 40)),
        END: 1 + Math.floor(Math.sqrt(run.walk / 4)),
        VIT: 1 + 3 * activeWeeks,
        CORE: 1 + Math.floor(Math.sqrt(run.coreWork / 3))
      },
      week: { boss, goals, dmg, live, hp: boss.hp, left: Math.max(0, boss.hp - dmg), down: dmg >= boss.hp && goalsMet(goals),
        downSaved: defeated, daysLeft, hardcore: isHardcore(curWi) }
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
  function heroSprite(r, mini = false) {
    const hero = `<img class="spr ${mini ? "hero-mini" : "hero-spr"}" src="${Sprites.hero(r.tier)}" alt="${mini ? "" : "Your hero"}">`;
    const pet = Sprites.echo(r.bestCycle);
    if (!pet) return hero;
    const title = `Echo - ${pet.name} (NG+${r.bestCycle})${pet.rebirth ? ", star " + pet.rebirth : ""}`;
    return `<span class="hero-pair">${hero}
      <button type="button" class="echo-pet" aria-label="${title}" title="${title}">
        ${pet.rebirth ? `<span class="echo-star" aria-hidden="true">${pet.rebirth}</span>` : ""}
        <img class="spr" src="${pet.src}" alt="">
      </button>
    </span>`;
  }

  // Shared by the app and the isolated preview.
  if (typeof document !== "undefined") {
    document.addEventListener("click", (event) => {
      const button = event.target.closest(".echo-pet");
      if (!button) return;
      const dialog = document.createElement("dialog");
      dialog.className = "echo-details";
      const image = button.querySelector("img").cloneNode();
      const name = document.createElement("h2");
      name.textContent = button.title;
      dialog.append(image, name);
      dialog.insertAdjacentHTML("beforeend", '<p>Echo remembers your highest cycle, even after death. Each new cycle changes its form. Every ten cycles Echo returns as an egg. The gold star counts rebirths, starting at NG+11.</p><form method="dialog"><button class="btn">Close</button></form>');
      dialog.addEventListener("close", () => dialog.remove(), { once: true });
      document.body.append(dialog);
      dialog.showModal();
    });
  }

  function heroCard(s, bar, streak) {
    const r = s.rpg;
    const statRow = (k, icon) => `<div class="hstat"><span>${icon} ${k}</span>
      <div class="hbar"><div style="width:${Math.min(100, (r.stats[k] / 50) * 100)}%"></div></div><b>${r.stats[k]}</b></div>`;
    return `<div class="card hero-card">
      <div class="row hero-top">
        <div class="scene" data-scene="${r.week.boss.index}">${heroSprite(r)}</div>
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

  function goalList(w) {
    if (!w.goals.length) return "";
    const pending = w.left === 0 && !w.down;
    return `<div class="week-goals">
      <strong>${pending ? "HP cleared! Finish the goals to win." : "Required for victory"}</strong>
      ${w.goals.map((g) => `<div class="row between">
        <span>${g.label}</span><b>${g.count === g.target ? "&#10003; " : ""}${g.count}/${g.target}</b>
      </div>`).join("")}
    </div>`;
  }

  function bossCard(s, bar) {
    const w = s.rpg.week;
    const pct = (w.left / w.hp) * 100;
    return `<div class="card boss-card ${w.down ? "defeated" : ""}">
      <div class="row between"><h3>${w.boss.raid ? "🐲 RAID BOSS" : "⚔️ Weekly Boss"}</h3>
        <span class="muted">${w.down ? "Defeated!" : `${w.daysLeft} day${w.daysLeft > 1 ? "s" : ""} left`}</span></div>
      <div class="row between"><b>${cycleName(w.boss.cycle)}</b><small>Best: ${cycleName(s.rpg.bestCycle)}</small></div>
      <div class="battle" data-scene="${w.boss.index}">
        ${heroSprite(s.rpg, true)}
        <span class="vs">VS</span>
        <img class="spr boss-spr" src="${Sprites.boss(w.boss.index)}" alt="${esc(w.boss.name)}">
      </div>
      <div class="row between"><b class="boss-name">${esc(w.boss.name)}</b><span class="muted">${w.left} / ${w.hp} HP</span></div>
      ${bar("bosshp", pct, "progress hp")}
      ${goalList(w)}
      ${w.down ? "" : w.hardcore
        ? `<p class="hc-warn ${w.daysLeft <= 2 ? "urgent" : ""}">💀 ${w.daysLeft <= 1 ? "LAST DAY! " : ""}If ${esc(w.boss.name)} is still standing when Sunday begins, your hero dies and restarts at Lv 1.</p>`
        : `<p class="hc-warn safe">🛡️ Practice week — 1-life hardcore starts next Sunday.</p>`}
      <p class="muted" style="margin:6px 0 0">${w.down
        ? (w.boss.index === Sprites.BOSSES.length - 1 ? cycleName(w.boss.cycle + 1) + " unlocked! Starts Sunday." : "Victory! New boss arrives Sunday.")
        : "A full workout at your usual performance deals 500 damage. Improving reps, time or weight against your last 3 sessions earns up to 20% more. Walking deals 2 damage/min."} Defeat bosses for epic chests, +${BOSS_XP} XP and armour upgrades.</p>
    </div>`;
  }

  function sessionBoss(s, bar) {
    const w = s.rpg.week;
    return `<div class="row sess-boss">
      <img class="spr boss-tiny" src="${Sprites.boss(w.boss.index)}" alt="">
      <div style="flex:1"><div class="row between"><small>${cycleName(w.boss.cycle)} &middot; ${esc(w.boss.name)}</small><small>${w.left} HP</small></div>
      ${bar("sessboss", (w.left / w.hp) * 100, "progress hp")}${goalList(w)}</div>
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
          <span>Lv ${d.level} hero · slain by <b>${esc(d.boss.name)}</b><br><small class="muted">week ending ${new Date(d.at - 1).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</small></span>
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
      html: `<div class="loot-line">Workout damage +${last.damage}</div>${boss ? `<div class="boss-down"><img class="spr boss-spr ko" src="${Sprites.boss(boss.index)}" alt="">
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
        <p>${cycleName(d.boss.cycle)} &middot; Best: ${cycleName(s.rpg.bestCycle)}</p>
        ${d.goals.filter((g) => g.count < g.target).map((g) => `<p>${g.label} (${g.count}/${g.target})</p>`).join("")}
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

  window.RPG = { bossFor, weeklyGoals, GEAR_AT, compute, heroCard, bossCard, sessionBoss, inventoryCard, celebrateExtra, showDeath, ITEMS, BOSS_XP };
})();
