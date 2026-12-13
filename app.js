(() => {
  "use strict";

  const STORE_KEY = "myfit-v1";
  const DAYS = ["A", "B", "C"];
  const BEND_LABEL = { none: "No bending", mild: "Mild lean (supported)", floor: "On the mat" };

  const defaults = () => ({
    startDate: null,
    restSeconds: 60,
    unit: "kg",
    nextDay: "A",
    current: null,
    history: [],
    walks: [],
    walkGoal: 150,
    sound: true,
    vibrate: true,
    hardcoreFrom: null,
    deathsSeen: 0
  });

  let state = load();
  let tab = "today";
  let stats = null;
  const prToasted = new Set();
  // Remember bar widths so re-renders animate from the previous value.
  const barPct = {};
  const bar = (key, pct, cls = "progress") => {
    pct = Math.max(0, Math.min(100, pct));
    const from = barPct[key] ?? 0;
    barPct[key] = pct;
    return `<div class="${cls}"><div data-pct="${pct}" style="width:${from}%"></div></div>`;
  };

  // ---------- storage ----------
  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY));
      return raw ? Object.assign(defaults(), raw) : defaults();
    } catch {
      return defaults();
    }
  }
  function save() {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
  }

  // ---------- helpers ----------
  const $ = (sel, el = document) => el.querySelector(sel);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const todayISO = () => new Date().toISOString().slice(0, 10);
  const fmtDate = (iso) => new Date(iso).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

  function weekNumber() {
    if (!state.startDate) return 1;
    const diff = Date.now() - new Date(state.startDate).getTime();
    return Math.max(1, Math.floor(diff / (7 * 864e5)) + 1);
  }
  // Ease in: 2 sets for the first 2 weeks, then 3 sets.
  const setsForWeek = () => (weekNumber() <= 2 ? 2 : 3);

  function startOfWeek(d = new Date()) {
    const x = new Date(d);
    const day = (x.getDay() + 6) % 7; // Monday = 0
    x.setHours(0, 0, 0, 0);
    x.setDate(x.getDate() - day);
    return x;
  }
  function workoutsThisWeek() {
    const s = startOfWeek().getTime();
    return state.history.filter((h) => new Date(h.date).getTime() >= s).length;
  }
  function walkMinutesThisWeek() {
    const s = startOfWeek().getTime();
    return state.walks.filter((w) => new Date(w.date).getTime() >= s).reduce((t, w) => t + (+w.minutes || 0), 0);
  }
  // Consecutive weeks (ending this or last week) with at least 2 workouts.
  function weekStreak() {
    let streak = 0;
    let wk = startOfWeek();
    const countIn = (start) => {
      const end = start.getTime() + 7 * 864e5;
      return state.history.filter((h) => {
        const t = new Date(h.date).getTime();
        return t >= start.getTime() && t < end;
      }).length;
    };
    if (countIn(wk) < 2) wk = new Date(wk.getTime() - 7 * 864e5);
    while (countIn(wk) >= 2) {
      streak++;
      wk = new Date(wk.getTime() - 7 * 864e5);
    }
    return streak;
  }

  function targetText(item, sets) {
    if (item.type === "check") return "Tick when done";
    const unit = item.type === "time" ? "sec" : "reps";
    const side = item.perSide ? " each side" : "";
    return `${sets} × ${item.min}–${item.max} ${unit}${side}`;
  }

  function lastPerformance(exId) {
    for (let i = state.history.length - 1; i >= 0; i--) {
      const it = state.history[i].items.find((x) => x.id === exId && x.done !== false && x.sets && x.sets.length);
      if (it) return { date: state.history[i].date, ...it };
    }
    return null;
  }

  function suggestion(item, last) {
    if (!last || item.type === "check") return "";
    const reps = last.sets.map(Number).filter((n) => !isNaN(n) && n > 0);
    if (!reps.length) return "";
    if (reps.every((r) => r >= item.max)) {
      if (item.type === "time") return "💪 You hit the top last time — go a little heavier.";
      return parseFloat(last.weight) > 0
        ? "💪 You hit the top of the range — add a little weight (+1–2 " + state.unit + ")."
        : "💪 Top of the range! Slow each rep down or hold a light dumbbell.";
    }
    return "Aim to beat last time by 1 rep on any set.";
  }

  // ---------- workout flow ----------
  function startWorkout(day) {
    if (!state.startDate) state.startDate = todayISO();
    const sets = setsForWeek();
    state.current = {
      day,
      startedAt: Date.now(),
      items: PROGRAM[day].items.map((item) => {
        const last = lastPerformance(item.id);
        const n = item.type === "check" ? 1 : sets;
        return {
          id: item.id,
          weight: last && last.weight ? last.weight : "",
          sets: Array.from({ length: n }, () => ({ reps: "", done: false }))
        };
      })
    };
    save();
    render();
    window.scrollTo(0, 0);
  }

  function finishWorkout() {
    const cur = state.current;
    const doneCount = cur.items.filter(isItemDone).length;
    if (doneCount < cur.items.length &&
        !confirm(`You've completed ${doneCount}/${cur.items.length} exercises. Finish anyway?`)) return;
    const before = Game.computeStats(state);
    const durationMin = Math.round((Date.now() - cur.startedAt) / 60000);
    state.history.push({
      day: cur.day,
      date: new Date().toISOString(),
      durationMin,
      items: cur.items.map((it, i) => {
        const def = PROGRAM[cur.day].items[i];
        return {
          id: it.id,
          weight: it.weight,
          done: isItemDone(it),
          sets: def.type === "check" ? [] : it.sets.filter((s) => s.done).map((s) => s.reps || String(def.max))
        };
      })
    });
    state.nextDay = DAYS[(DAYS.indexOf(cur.day) + 1) % DAYS.length];
    state.current = null;
    prToasted.clear();
    stopRest();
    save();
    render();
    window.scrollTo(0, 0);
    const after = Game.computeStats(state);
    Game.celebrate({ before, after, durationMin, prCount: after.prs - before.prs, extra: RPG.celebrateExtra(after) });
  }

  function cancelWorkout() {
    if (!confirm("Discard this workout?")) return;
    state.current = null;
    prToasted.clear();
    stopRest();
    save();
    render();
  }

  const isItemDone = (it) => it.sets.every((s) => s.done);

  // ---------- rest timer ----------
  let restEnd = 0;
  let restInterval = null;
  function startRest(sec = state.restSeconds) {
    restEnd = Date.now() + sec * 1000;
    $("#rest-timer").classList.remove("hidden");
    clearInterval(restInterval);
    tickRest();
    restInterval = setInterval(tickRest, 250);
  }
  function tickRest() {
    const left = Math.max(0, Math.ceil((restEnd - Date.now()) / 1000));
    $("#rest-time").textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
    if (left <= 0) {
      Game.buzz([300, 150, 300]);
      Game.sound("badge");
      stopRest();
    }
  }
  function stopRest() {
    clearInterval(restInterval);
    restInterval = null;
    $("#rest-timer").classList.add("hidden");
  }
  $("#rest-skip").addEventListener("click", stopRest);
  $("#rest-add").addEventListener("click", () => { restEnd += 15000; tickRest(); });

  // ---------- how-to dialog ----------
  function showHowTo(exId) {
    const ex = EXERCISES[exId];
    const q = encodeURIComponent(ex.video);
    $("#howto-body").innerHTML = `
      <h2>${esc(ex.name)}</h2>
      <p class="muted">${esc(ex.muscles)} · ${esc(ex.equipment)}</p>
      <span class="tag ${ex.bend}">${BEND_LABEL[ex.bend]}</span>
      <a class="btn wide video-link" href="https://www.youtube.com/results?search_query=${q}" target="_blank" rel="noopener">▶ Watch form videos</a>
      <h4>How to do it</h4>
      <ol>${ex.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
      <h4>Key cues</h4>
      <ul>${ex.cues.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
      <h4>Common mistakes</h4>
      <ul>${ex.mistakes.map((s) => `<li>${esc(s)}</li>`).join("")}</ul>`;
    $("#howto").showModal();
  }

  // ---------- views ----------
  function render() {
    const week = weekNumber();
    if (!state.hardcoreFrom) { state.hardcoreFrom = Date.now(); save(); }
    stats = Game.computeStats(state);
    const deaths = stats.rpg.deaths.length;
    if (deaths > state.deathsSeen) {
      const fresh = stats.rpg.deaths.slice(state.deathsSeen);
      state.deathsSeen = deaths;
      save();
      setTimeout(() => RPG.showDeath(fresh, stats), 400);
    }
    Game.fx.sound = state.sound;
    Game.fx.vibrate = state.vibrate;
    $("#week-badge").textContent = state.startDate ? `Week ${week} · ${workoutsThisWeek()}/3` : "Let's start!";
    $("#lvl-chip").textContent = `⭐ Lv ${stats.lvl.level}`;
    $("#hdr-xp").style.width = (stats.lvl.into / stats.lvl.need) * 100 + "%";
    document.querySelectorAll(".tabs button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    const view = $("#view");
    if (tab === "today") view.innerHTML = state.current ? workoutView() : startView();
    else if (tab === "history") view.innerHTML = historyView();
    else if (tab === "program") view.innerHTML = programView();
    else view.innerHTML = settingsView();
    requestAnimationFrame(() => requestAnimationFrame(() =>
      view.querySelectorAll("[data-pct]").forEach((b) => { b.style.width = b.dataset.pct + "%"; })));
  }

  function playerCard() {
    return RPG.heroCard(stats, bar, weekStreak());
  }

  function startView() {
    const day = state.nextDay;
    const p = PROGRAM[day];
    return `
      ${playerCard()}
      ${RPG.bossCard(stats, bar)}
      <div class="card stack">
        <p class="muted">Next up</p>
        <h2>${esc(p.title)}</h2>
        <div class="chips">
          ${DAYS.map((d) => `<button class="chip ${d === day ? "active" : ""}" data-action="pick-day" data-day="${d}">Day ${d}</button>`).join("")}
        </div>
        <div>
          ${p.items.map((it) => `<div class="list-item">
              <span>${esc(EXERCISES[it.id].name)}</span>
              <span class="muted">${it.type === "check" ? "" : targetText(it, setsForWeek())}</span>
            </div>`).join("")}
        </div>
        <button class="btn wide pulse" data-action="start" data-day="${day}">Start workout</button>
      </div>
      <div class="card">
        <h3>This week</h3>
        ${bar("week", (workoutsThisWeek() / 3) * 100)}
        <p class="muted">${workoutsThisWeek()} of 3 workouts. Rest at least 1 day between sessions (e.g. Mon / Wed / Fri).</p>
      </div>
      ${walkCard()}`;
  }

  function walkCard() {
    const mins = walkMinutesThisWeek();
    return `<div class="card stack">
        <h3>🚶 Walkpad</h3>
        ${bar("walk", (mins / state.walkGoal) * 100)}
        <p class="muted">${mins} of ${state.walkGoal} min this week · +1 XP per minute. Walk on rest days or while working.</p>
        <div class="row wrap">
          <input type="number" inputmode="numeric" min="1" placeholder="min" id="walk-min" aria-label="Minutes">
          <input type="number" inputmode="decimal" step="0.1" min="0" placeholder="km (opt.)" id="walk-km" aria-label="Distance in km">
          <button class="btn" data-action="log-walk">Log walk</button>
        </div>
      </div>`;
  }

  function workoutView() {
    const cur = state.current;
    const p = PROGRAM[cur.day];
    const done = cur.items.filter(isItemDone).length;
    const cards = cur.items.map((it, i) => {
      const def = p.items[i];
      const ex = EXERCISES[it.id];
      const last = lastPerformance(it.id);
      const itemDone = isItemDone(it);
      const bendTag = ex.bend !== "none" ? `<span class="tag ${ex.bend}">${BEND_LABEL[ex.bend]}</span>` : "";

      if (def.type === "check") {
        return `<div class="card ${itemDone ? "done" : ""}" data-card="${i}">
          <div class="ex-head">
            <div class="ex-title"><h3>${esc(ex.name)}</h3><span class="muted">${esc(ex.muscles)}</span></div>
            <button class="btn small ghost" data-action="howto" data-ex="${it.id}">How to</button>
            <button class="tick ${itemDone ? "on" : ""}" data-action="tick" data-i="${i}" data-s="0" aria-label="Done">✓</button>
          </div></div>`;
      }

      const unit = def.type === "time" ? "sec" : "reps";
      const lastText = last
        ? `Last (${fmtDate(last.date)}): ${last.weight ? esc(last.weight) + " " + state.unit + " · " : ""}${last.sets.map(esc).join(", ")} ${unit}`
        : ex.bend === "floor" || it.id === "inclinePushup"
          ? "First time — start with bodyweight only."
          : def.type === "time"
            ? "First time — pick dumbbells you can hold comfortably for the full time."
            : "First time — pick a weight you could lift ~3 more reps than the target.";
      const best = stats.best[it.id];
      return `<div class="card ${itemDone ? "done" : ""}" data-card="${i}">
        <div class="ex-head">
          <div class="ex-title">
            <h3>${esc(ex.name)}</h3>
            <span class="muted">${esc(ex.muscles)}</span> ${bendTag}
            <div class="target">${targetText(def, it.sets.length)}</div>
          </div>
          <button class="btn small ghost" data-action="howto" data-ex="${it.id}">How to</button>
        </div>
        <div class="last">${lastText}${best ? ` · 🏆 best ${best} ${state.unit}` : ""}</div>
        <div class="hint">${suggestion(def, last)}</div>
        <div class="weight">
          <label>Weight</label>
          <button class="step" data-action="wstep" data-i="${i}" data-d="-1">−</button>
          <input type="number" inputmode="decimal" step="0.5" min="0" placeholder="${ex.bend === "floor" || it.id === "inclinePushup" ? "body" : "0"}"
            value="${esc(it.weight)}" data-field="weight" data-i="${i}">
          <button class="step" data-action="wstep" data-i="${i}" data-d="1">+</button>
          <span class="muted">${state.unit}</span>
        </div>
        <div class="sets">
          ${it.sets.map((s, si) => `<div class="set">
              <span class="label">Set ${si + 1}</span>
              <input type="number" inputmode="numeric" min="0" placeholder="${def.max}" value="${esc(s.reps)}" data-field="reps" data-i="${i}" data-s="${si}">
              <span class="unit">${unit}</span>
              <button class="tick ${s.done ? "on" : ""}" data-action="tick" data-i="${i}" data-s="${si}" aria-label="Set done">✓</button>
            </div>`).join("")}
        </div>
      </div>`;
    }).join("");

    const allDone = done === cur.items.length;
    return `
      <div class="card session-head">
        <div class="row between"><h2>${esc(p.title)}</h2><span class="xp-pill">+${Game.sessionXP(cur, PROGRAM, stats.best)} XP</span></div>
        ${bar("session", (done / cur.items.length) * 100)}
        <p class="muted">${done}/${cur.items.length} exercises · rest ${state.restSeconds}s · blank reps = top of range</p>
        ${RPG.sessionBoss(stats, bar)}
      </div>
      ${cards}
      <button class="btn wide ${allDone ? "pulse glow" : ""}" data-action="finish">${allDone ? "🏆 Finish & claim XP" : "Finish workout"}</button>
      <p></p>
      <button class="btn wide secondary" data-action="cancel">Discard workout</button>`;
  }

  function historyView() {
    const total = state.history.length;
    const workoutEntries = state.history.map((h, idx) => {
      const items = h.items.map((it) => {
        const ex = EXERCISES[it.id];
        if (!ex || !it.sets.length) return "";
        return `<li>${esc(ex.name)}: ${it.weight ? esc(it.weight) + " " + state.unit + " · " : ""}${it.sets.map(esc).join(", ")}</li>`;
      }).join("");
      return { date: h.date, html: `<details class="card hist">
        <summary class="row between">
          <span><strong>Day ${esc(h.day)}</strong> · ${fmtDate(h.date)}</span>
          <span class="muted">${h.durationMin} min</span>
        </summary>
        <ul>${items}</ul>
        <button class="btn small danger" data-action="del-hist" data-i="${idx}">Delete</button>
      </details>` };
    });
    const walkEntries = state.walks.map((w, idx) => ({ date: w.date, html: `<div class="card row between">
        <span>🚶 <strong>Walk</strong> · ${fmtDate(w.date)}</span>
        <span class="row"><span class="muted">${esc(w.minutes)} min${w.km ? " · " + esc(w.km) + " km" : ""}</span>
        <button class="btn small danger" data-action="del-walk" data-i="${idx}">✕</button></span>
      </div>` }));
    const list = workoutEntries.concat(walkEntries)
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .map((e) => e.html).join("");
    return `
      ${playerCard()}
      ${RPG.inventoryCard(stats)}
      <div class="card">
        <div class="stats">
          <div class="stat"><strong>${total}</strong><span>Workouts</span></div>
          <div class="stat"><strong>${stats.prs}</strong><span>PRs</span></div>
          <div class="stat"><strong>${stats.xp}</strong><span>Total XP</span></div>
        </div>
        <p class="muted" style="margin-bottom:0">🚶 ${walkMinutesThisWeek()} / ${state.walkGoal} walking minutes this week · best streak ${stats.bestStreak} wk</p>
      </div>
      <div class="card">
        <h3>Badges <span class="muted">${stats.badges.length}/${Game.BADGES.length}</span></h3>
        <div class="badges">
          ${Game.BADGES.map((b) => {
            const on = stats.badges.includes(b.id);
            return `<div class="badge-tile ${on ? "unlocked" : ""}" title="${esc(b.desc)}">
              <span>${on ? b.icon : "🔒"}</span><b>${esc(b.name)}</b><small>${esc(b.desc)}</small></div>`;
          }).join("")}
        </div>
      </div>
      <h3 style="margin:16px 4px 8px">History</h3>
      ${list || `<div class="card muted">No workouts yet. Your completed sessions and walks will appear here.</div>`}`;
  }

  function programView() {
    return `
      <div class="card stack">
        <h2>Your plan</h2>
        <p>3 full-body sessions a week (A → B → C), about 20–30 minutes each. Rest at least one day between sessions.</p>
        <ul>
          <li><strong>Weeks 1–2:</strong> 2 sets per exercise — learn the movements with light weights.</li>
          <li><strong>Week 3+:</strong> 3 sets per exercise.</li>
          <li><strong>Progression:</strong> when you hit the top of the rep range on every set, add a little weight next time.</li>
          <li><strong>Effort:</strong> finish each set feeling you could do 1–3 more good reps.</li>
          <li><strong>Low bending:</strong> keep dumbbells on the bench/chair between sets. Mat exercises are always last.</li>
          <li><strong>Walkpad:</strong> use it for the warm-up, and aim for ${state.walkGoal} min of walking across the week (e.g. 20–30 min on rest days or at your desk). Walking helps recovery, heart health and fat loss without tiring your muscles for lifting.</li>
        </ul>
      </div>
      ${DAYS.map((d) => `<div class="card">
        <h3>${esc(PROGRAM[d].title)}</h3>
        ${PROGRAM[d].items.map((it) => {
          const ex = EXERCISES[it.id];
          return `<div class="list-item">
            <div><div>${esc(ex.name)}</div><span class="muted">${it.type === "check" ? "" : targetText(it, "2–3")}</span></div>
            <button class="btn small ghost" data-action="howto" data-ex="${it.id}">How to</button>
          </div>`;
        }).join("")}
      </div>`).join("")}
      <div class="card muted">This is general fitness guidance, not medical advice. If you have any heart, joint or back concerns, check with your doctor first. Stop if anything feels sharp or painful.</div>`;
  }

  function settingsView() {
    return `
      <div class="card stack">
        <h2>Settings</h2>
        <div class="row between"><label>Rest between sets</label>
          <select data-field="restSeconds">
            ${[45, 60, 75, 90, 120].map((s) => `<option value="${s}" ${s === state.restSeconds ? "selected" : ""}>${s} s</option>`).join("")}
          </select></div>
        <div class="row between"><label>Weight unit</label>
          <select data-field="unit">
            ${["kg", "lb"].map((u) => `<option ${u === state.unit ? "selected" : ""}>${u}</option>`).join("")}
          </select></div>
        <div class="row between"><label>Weekly walking goal</label>
          <select data-field="walkGoal">
            ${[60, 90, 120, 150, 200, 300].map((m) => `<option value="${m}" ${m === state.walkGoal ? "selected" : ""}>${m} min</option>`).join("")}
          </select></div>
        <div class="row between"><label>Program start date</label>
          <input type="text" style="width:130px" value="${esc(state.startDate || "not started")}" disabled></div>
        <label class="row between"><span>Sound effects</span>
          <input type="checkbox" class="switch" data-field="sound" ${state.sound ? "checked" : ""}></label>
        <label class="row between"><span>Vibration</span>
          <input type="checkbox" class="switch" data-field="vibrate" ${state.vibrate ? "checked" : ""}></label>
      </div>
      <div class="card stack">
        <h3>Backup</h3>
        <p class="muted">Your data is stored only on this phone. Export a backup now and then.</p>
        <button class="btn wide ghost" data-action="export">Export backup</button>
        <label class="btn wide ghost" style="display:block;text-align:center">Import backup
          <input type="file" accept="application/json" data-field="import" hidden></label>
      </div>
      <div class="card stack">
        <button class="btn wide danger" data-action="reset">Reset all data</button>
      </div>`;
  }

  // ---------- events ----------
  function onTick(i, si) {
    const cur = state.current;
    const def = PROGRAM[cur.day].items[i];
    const it = cur.items[i];
    const s = it.sets[si];
    const xpBefore = Game.sessionXP(cur, PROGRAM, stats.best);
    const bossBefore = stats.rpg.week;
    const wasDone = isItemDone(it);
    s.done = !s.done;
    save();
    render();

    const btn = $(`.tick[data-i="${i}"][data-s="${si}"]`);
    if (!s.done) { Game.sound("untick"); return; }

    const r = btn.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    btn.classList.add("pop");
    Game.burst(x, y, 10, 55);
    Game.floatText(x, r.top - 4, `+${Game.sessionXP(cur, PROGRAM, stats.best) - xpBefore} XP`);
    Game.sound("tick", si);
    Game.buzz(25);
    hitBoss(stats.rpg.week.dmg - bossBefore.dmg, bossBefore, stats.rpg.week, "Finish your workout to claim the epic chest");

    const weight = parseFloat(it.weight);
    const best = stats.best[it.id];
    if (best > 0 && weight > best && !prToasted.has(it.id)) {
      prToasted.add(it.id);
      Game.toast(`📈 <b>New PR!</b> ${esc(EXERCISES[it.id].name)} — ${weight} ${state.unit}`, "gold");
      setTimeout(() => Game.sound("badge"), 250);
    }

    if (!wasDone && isItemDone(it)) {
      const card = $(`[data-card="${i}"]`);
      card.classList.add("just-done");
      const cr = card.getBoundingClientRect();
      setTimeout(() => {
        Game.burst(cr.left + cr.width / 2, cr.top + cr.height / 2, 24, 140);
        Game.sound("exercise");
        Game.buzz([30, 40, 70]);
      }, 120);
      if (cur.items.every(isItemDone)) {
        setTimeout(() => {
          Game.toast("🎉 <b>All exercises done!</b> Tap Finish to claim your XP", "green");
          Game.confetti(1500);
        }, 400);
      }
    }
    if (def.type !== "check" && !cur.items.every(isItemDone)) startRest();
  }

  // Boss takes damage: shake its sprite and float the damage number.
  function hitBoss(dmg, before, after, claimMsg) {
    const img = $(".boss-tiny, .boss-spr");
    if (!img || dmg <= 0 || before.down) return;
    const r = img.getBoundingClientRect();
    img.classList.add("hit");
    setTimeout(() => Game.floatText(r.left + r.width / 2, r.top, `-${dmg}`, "dmg"), 120);
    setTimeout(() => Game.sound("hit"), 90);
    if (after.down) {
      setTimeout(() => {
        Game.sound("boss");
        Game.buzz([60, 40, 60, 40, 200]);
        Game.confetti(1800);
        Game.toast(`💥 <b>${esc(after.boss.name)} defeated!</b> ${claimMsg}`, "gold");
      }, 350);
    }
  }

  function announceGains(before, after) {
    if (after.lvl.level > before.lvl.level) {
      Game.toast(`⬆️ <b>Level up!</b> You're now level ${after.lvl.level} — ${esc(after.lvl.title)}`, "gold");
      Game.confetti(2000);
    }
    Game.BADGES.filter((b) => after.badges.includes(b.id) && !before.badges.includes(b.id))
      .forEach((b, k) => setTimeout(() => {
        Game.toast(`${b.icon} <b>Badge unlocked:</b> ${esc(b.name)}`, "gold");
        Game.sound("badge");
      }, 600 + k * 700));
  }

  $("#lvl-chip").addEventListener("click", () => { tab = "history"; render(); window.scrollTo(0, 0); });

  document.querySelector(".tabs").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tab]");
    if (!b) return;
    tab = b.dataset.tab;
    render();
    window.scrollTo(0, 0);
  });

  $("#view").addEventListener("click", (e) => {
    const el = e.target.closest("[data-action]");
    if (!el) return;
    const { action } = el.dataset;
    const cur = state.current;
    switch (action) {
      case "pick-day": state.nextDay = el.dataset.day; save(); render(); break;
      case "start": startWorkout(el.dataset.day); break;
      case "howto": showHowTo(el.dataset.ex); break;
      case "tick": onTick(+el.dataset.i, +el.dataset.s); break;
      case "wstep": {
        const it = cur.items[+el.dataset.i];
        const step = state.unit === "kg" ? 1 : 2.5;
        const v = Math.max(0, (parseFloat(it.weight) || 0) + step * +el.dataset.d);
        it.weight = v ? String(v) : "";
        save();
        const input = $(`input[data-field="weight"][data-i="${el.dataset.i}"]`);
        if (input) input.value = it.weight;
        break;
      }
      case "finish": finishWorkout(); break;
      case "cancel": cancelWorkout(); break;
      case "del-hist":
        if (confirm("Delete this workout from history?")) { state.history.splice(+el.dataset.i, 1); save(); render(); }
        break;
      case "log-walk": {
        const minutes = Math.round(parseFloat($("#walk-min").value));
        const km = parseFloat($("#walk-km").value);
        if (!(minutes > 0)) { alert("Enter how many minutes you walked."); break; }
        const before = stats;
        const r = el.getBoundingClientRect();
        state.walks.push({ date: new Date().toISOString(), minutes, km: km > 0 ? km : null });
        save();
        render();
        Game.burst(r.left + r.width / 2, r.top + r.height / 2, 16, 80);
        Game.floatText(r.left + r.width / 2, r.top, `+${minutes} XP`);
        Game.sound("exercise");
        Game.buzz([30, 40, 60]);
        hitBoss(stats.rpg.week.dmg - before.rpg.week.dmg, before.rpg.week, stats.rpg.week, `+${RPG.BOSS_XP} XP and an epic chest added to your loot`);
        announceGains(before, stats);
        break;
      }
      case "del-walk":
        if (confirm("Delete this walk?")) { state.walks.splice(+el.dataset.i, 1); save(); render(); }
        break;
      case "export": exportData(); break;
      case "reset":
        if (confirm("Delete ALL workouts and settings? This cannot be undone.")) { state = defaults(); save(); render(); }
        break;
    }
  });

  $("#view").addEventListener("input", (e) => {
    const el = e.target;
    const f = el.dataset.field;
    if (f === "weight") { state.current.items[+el.dataset.i].weight = el.value; save(); }
    else if (f === "reps") { state.current.items[+el.dataset.i].sets[+el.dataset.s].reps = el.value; save(); }
  });

  $("#view").addEventListener("change", (e) => {
    const el = e.target;
    const f = el.dataset.field;
    if (f === "restSeconds") { state.restSeconds = +el.value; save(); }
    else if (f === "unit") { state.unit = el.value; save(); }
    else if (f === "walkGoal") { state.walkGoal = +el.value; save(); }
    else if (f === "sound" || f === "vibrate") {
      state[f] = el.checked;
      save();
      Game.fx[f] = el.checked;
      if (el.checked) { Game.sound("tick", 2); Game.buzz(40); }
    }
    else if (f === "import" && el.files[0]) importData(el.files[0]);
  });

  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `myfit-backup-${todayISO()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function importData(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!Array.isArray(data.history)) throw new Error("bad file");
        if (!confirm(`Replace current data with backup (${data.history.length} workouts)?`)) return;
        state = Object.assign(defaults(), data);
        save();
        render();
        alert("Backup restored.");
      } catch {
        alert("That doesn't look like a MyFit backup file.");
      }
    };
    reader.readAsText(file);
  }

  // ---------- PWA ----------
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }

  render();
})();
