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
    walkGoal: 150
  });

  let state = load();
  let tab = "today";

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
      return item.type === "time"
        ? "💪 You hit the top last time — go a little heavier."
        : "💪 You hit the top of the range — add a little weight (+1–2 " + state.unit + ").";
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
    state.history.push({
      day: cur.day,
      date: new Date().toISOString(),
      durationMin: Math.round((Date.now() - cur.startedAt) / 60000),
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
    stopRest();
    save();
    render();
    window.scrollTo(0, 0);
    alert("Workout saved! Great job 🎉");
  }

  function cancelWorkout() {
    if (!confirm("Discard this workout?")) return;
    state.current = null;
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
      if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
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
    $("#week-badge").textContent = state.startDate ? `Week ${week} · ${workoutsThisWeek()}/3 this week` : "Let's start!";
    document.querySelectorAll(".tabs button").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    const view = $("#view");
    if (tab === "today") view.innerHTML = state.current ? workoutView() : startView();
    else if (tab === "history") view.innerHTML = historyView();
    else if (tab === "program") view.innerHTML = programView();
    else view.innerHTML = settingsView();
  }

  function startView() {
    const day = state.nextDay;
    const p = PROGRAM[day];
    return `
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
        <button class="btn wide" data-action="start" data-day="${day}">Start workout</button>
      </div>
      <div class="card">
        <h3>This week</h3>
        <div class="progress"><div style="width:${Math.min(100, (workoutsThisWeek() / 3) * 100)}%"></div></div>
        <p class="muted">${workoutsThisWeek()} of 3 workouts. Rest at least 1 day between sessions (e.g. Mon / Wed / Fri).</p>
      </div>
      ${walkCard()}`;
  }

  function walkCard() {
    const mins = walkMinutesThisWeek();
    return `<div class="card stack">
        <h3>🚶 Walkpad</h3>
        <div class="progress"><div style="width:${Math.min(100, (mins / state.walkGoal) * 100)}%"></div></div>
        <p class="muted">${mins} of ${state.walkGoal} min this week. Walk on rest days or while working — every bit counts.</p>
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
        return `<div class="card ${itemDone ? "done" : ""}">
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
      return `<div class="card ${itemDone ? "done" : ""}">
        <div class="ex-head">
          <div class="ex-title">
            <h3>${esc(ex.name)}</h3>
            <span class="muted">${esc(ex.muscles)}</span> ${bendTag}
            <div class="target">${targetText(def, it.sets.length)}</div>
          </div>
          <button class="btn small ghost" data-action="howto" data-ex="${it.id}">How to</button>
        </div>
        <div class="last">${lastText}</div>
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

    return `
      <div class="card">
        <div class="row between"><h2>${esc(p.title)}</h2></div>
        <div class="progress"><div style="width:${(done / cur.items.length) * 100}%"></div></div>
        <p class="muted">${done}/${cur.items.length} exercises done · rest ${state.restSeconds}s between sets · leave reps blank = hit the top of range</p>
      </div>
      ${cards}
      <button class="btn wide" data-action="finish">Finish workout</button>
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
      <div class="card">
        <div class="stats">
          <div class="stat"><strong>${total}</strong><span>Workouts</span></div>
          <div class="stat"><strong>${workoutsThisWeek()}</strong><span>This week</span></div>
          <div class="stat"><strong>${weekStreak()}</strong><span>Week streak</span></div>
        </div>
        <p class="muted" style="margin-bottom:0">🚶 ${walkMinutesThisWeek()} / ${state.walkGoal} walking minutes this week</p>
      </div>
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
      case "tick": {
        const it = cur.items[+el.dataset.i];
        const s = it.sets[+el.dataset.s];
        s.done = !s.done;
        save();
        render();
        if (s.done && PROGRAM[cur.day].items[+el.dataset.i].type !== "check") startRest();
        break;
      }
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
        state.walks.push({ date: new Date().toISOString(), minutes, km: km > 0 ? km : null });
        save();
        render();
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
