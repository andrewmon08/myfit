// XP, levels, badges and celebration effects.
(() => {
  "use strict";

  const XP = { set: 10, exercise: 20, workout: 100, pr: 25, walkMin: 1 };
  const TITLES = [
    "Couch Starter", "Getting Moving", "Rookie Lifter", "Consistent", "Iron Apprentice",
    "Strong-ish", "Dumbbell Devotee", "Iron Regular", "Powerhouse", "Beast Mode", "Legend"
  ];
  // XP needed to go from level L to L+1.
  const xpToNext = (L) => 150 + (L - 1) * 50;

  function levelFromXP(xp) {
    let level = 1;
    let rest = xp;
    while (rest >= xpToNext(level)) { rest -= xpToNext(level); level++; }
    return { level, into: rest, need: xpToNext(level), title: TITLES[Math.min(level - 1, TITLES.length - 1)] };
  }

  // Local Sunday midnight. Calendar arithmetic keeps midnight across DST.
  function weekKey(value = Date.now(), offset = 0) {
    const d = new Date(typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? value + "T00:00:00" : value);
    d.setDate(d.getDate() - d.getDay() + 7 * offset);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  function trainingStart(state) {
    // Older saves used the UTC date. Recover the local day when the first
    // session timestamp matches that UTC date without rewriting the log.
    const first = state.history[0]?.date || state.current?.startedAt;
    if (first && typeof state.startDate === "string" && state.startDate.length === 10) {
      const d = new Date(first);
      if (Number.isFinite(d.getTime()) && d.toISOString().startsWith(state.startDate)) return d;
    }
    return state.startDate;
  }

  function weeksSince(start, value = Date.now()) {
    return Math.round((weekKey(value) - weekKey(start)) / (7 * 864e5));
  }

  // Walk the history once, computing XP, PRs and stats used by badges.
  function computeStats(state) {
    const best = {};
    let xp = 0, prs = 0, perfect = 0;
    const weeks = {};
    for (const h of state.history) {
      xp += XP.workout;
      if (h.items.every((it) => it.done)) perfect++;
      for (const it of h.items) {
        xp += it.sets.length * XP.set + (it.done ? XP.exercise : 0);
        const w = parseFloat(it.weight);
        if (w > 0 && it.sets.length) {
          if (best[it.id] > 0 && w > best[it.id]) { prs++; xp += XP.pr; }
          best[it.id] = Math.max(best[it.id] || 0, w);
        }
      }
      const k = weekKey(h.date);
      weeks[k] = (weeks[k] || 0) + 1;
    }
    const walkWeeks = {};
    let walkTotal = 0;
    for (const w of state.walks) {
      const m = +w.minutes || 0;
      walkTotal += m;
      xp += m * XP.walkMin;
      const k = weekKey(w.date);
      walkWeeks[k] = (walkWeeks[k] || 0) + m;
    }
    // Best run of consecutive weeks with 2+ workouts.
    let bestStreak = 0;
    const keys = Object.keys(weeks).map(Number).sort((a, b) => a - b);
    let run = 0, prev = null;
    for (const k of keys) {
      if (weeks[k] < 2) { run = 0; prev = k; continue; }
      run = prev !== null && weeks[prev] >= 2 && weekKey(prev, 1) === k ? run + 1 : 1;
      bestStreak = Math.max(bestStreak, run);
      prev = k;
    }
    const current = weekKey();
    let cursor = weeks[current] >= 2 ? current : weekKey(current, -1);
    let streak = 0;
    while (weeks[cursor] >= 2) {
      streak++;
      cursor = weekKey(cursor, -1);
    }
    const s = {
      weekWorkouts: weeks[current] || 0,
      weekMinutes: walkWeeks[current] || 0,
      streak,
      xp, prs, perfect, best,
      workouts: state.history.length,
      maxWeek: Math.max(0, ...Object.values(weeks)),
      bestStreak,
      walkTotal,
      bestWalkWeek: Math.max(0, ...Object.values(walkWeeks)),
      walkGoal: state.walkGoal
    };
    s.lvl = levelFromXP(xp);
    s.badges = BADGES.filter((b) => b.test(s)).map((b) => b.id);
    return s;
  }

  const BADGES = [
    { id: "first", icon: "🥇", name: "First Step", desc: "Finish your first workout", test: (s) => s.workouts >= 1 },
    { id: "perfect", icon: "✅", name: "Perfectionist", desc: "Tick every exercise in a workout", test: (s) => s.perfect >= 1 },
    { id: "week3", icon: "📅", name: "Full Week", desc: "3 workouts in one week", test: (s) => s.maxWeek >= 3 },
    { id: "pr1", icon: "📈", name: "Getting Stronger", desc: "Lift a heavier weight than before", test: (s) => s.prs >= 1 },
    { id: "walkweek", icon: "🚶", name: "Walker", desc: "Hit your weekly walking goal", test: (s) => s.bestWalkWeek >= s.walkGoal },
    { id: "w10", icon: "🔟", name: "Ten Down", desc: "10 workouts", test: (s) => s.workouts >= 10 },
    { id: "streak4", icon: "🔥", name: "Month Strong", desc: "4 weeks in a row with 2+ workouts", test: (s) => s.bestStreak >= 4 },
    { id: "pr10", icon: "🚀", name: "PR Machine", desc: "10 personal records", test: (s) => s.prs >= 10 },
    { id: "w25", icon: "🏅", name: "Committed", desc: "25 workouts", test: (s) => s.workouts >= 25 },
    { id: "walk1000", icon: "🗺️", name: "Long Haul", desc: "1,000 minutes walked", test: (s) => s.walkTotal >= 1000 },
    { id: "lvl5", icon: "⭐", name: "Level 5", desc: "Reach level 5", test: (s) => s.lvl.level >= 5 },
    { id: "streak12", icon: "💎", name: "Habit Formed", desc: "12 weeks in a row with 2+ workouts", test: (s) => s.bestStreak >= 12 },
    { id: "w50", icon: "🏆", name: "Half Century", desc: "50 workouts", test: (s) => s.workouts >= 50 },
    { id: "lvl10", icon: "👑", name: "Level 10", desc: "Reach level 10", test: (s) => s.lvl.level >= 10 }
  ];

  // XP earned so far in the in-progress workout (finish bonus not included).
  function sessionXP(cur, program, best) {
    let xp = 0;
    cur.items.forEach((it, i) => {
      const def = program[cur.day].items[i];
      const done = it.sets.filter((s) => s.done).length;
      if (def.type !== "check") xp += done * XP.set;
      if (done === it.sets.length) xp += XP.exercise;
      const w = parseFloat(it.weight);
      if (done && w > 0 && best[it.id] > 0 && w > best[it.id]) xp += XP.pr;
    });
    return xp;
  }

  // ---------- effects ----------
  const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fx = { sound: true, vibrate: true };
  const COLORS = ["#4fd16a", "#5cc8ff", "#ffc93c", "#ff9a3c", "#e5404f", "#fff6dc", "#b48cff"];

  function layer() {
    let el = document.getElementById("fx-layer");
    if (!el) {
      el = document.createElement("div");
      el.id = "fx-layer";
      document.body.appendChild(el);
    }
    return el;
  }

  function burst(x, y, count = 12, spread = 70) {
    if (reduceMotion()) return;
    const L = layer();
    for (let i = 0; i < count; i++) {
      const p = document.createElement("span");
      p.className = "particle";
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const dist = spread * (0.6 + Math.random() * 0.6);
      p.style.left = x + "px";
      p.style.top = y + "px";
      p.style.background = COLORS[i % COLORS.length];
      p.style.setProperty("--dx", Math.cos(angle) * dist + "px");
      p.style.setProperty("--dy", Math.sin(angle) * dist + "px");
      L.appendChild(p);
      setTimeout(() => p.remove(), 700);
    }
  }

  function floatText(x, y, text, cls = "") {
    const L = layer();
    const t = document.createElement("span");
    t.className = "float-text " + cls;
    t.textContent = text;
    t.style.left = x + "px";
    t.style.top = y + "px";
    L.appendChild(t);
    setTimeout(() => t.remove(), 1100);
  }

  function toast(html, cls = "") {
    let box = document.getElementById("toasts");
    if (!box) {
      box = document.createElement("div");
      box.id = "toasts";
      document.body.appendChild(box);
    }
    const t = document.createElement("div");
    t.className = "toast " + cls;
    t.innerHTML = html;
    box.appendChild(t);
    setTimeout(() => t.classList.add("out"), 2600);
    setTimeout(() => t.remove(), 3000);
  }

  function confetti(duration = 2500) {
    if (reduceMotion()) return;
    const c = document.createElement("canvas");
    c.className = "confetti";
    c.width = innerWidth * devicePixelRatio;
    c.height = innerHeight * devicePixelRatio;
    document.body.appendChild(c);
    const ctx = c.getContext("2d");
    ctx.scale(devicePixelRatio, devicePixelRatio);
    const pieces = Array.from({ length: 140 }, () => ({
      x: Math.random() * innerWidth,
      y: -20 - Math.random() * innerHeight * 0.5,
      s: 6 + 2 * Math.floor(Math.random() * 3),
      vy: 2 + Math.random() * 3,
      vx: -1.5 + Math.random() * 3,
      color: COLORS[Math.floor(Math.random() * COLORS.length)]
    }));
    const start = performance.now();
    const snap = (v) => Math.round(v / 4) * 4; // chunky pixel-grid movement
    (function frame(now) {
      const t = now - start;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.globalAlpha = t > duration - 600 ? Math.max(0, (duration - t) / 600) : 1;
      for (const p of pieces) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.03;
        ctx.fillStyle = p.color;
        ctx.fillRect(snap(p.x), snap(p.y), p.s, p.s);
      }
      if (t < duration) requestAnimationFrame(frame);
      else c.remove();
    })(start);
  }

  let audio = null;
  function tone(freq, start, dur, type = "sine", vol = 0.15) {
    const t0 = audio.currentTime + start;
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(audio.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }
  // step = which set (0,1,2) so each tick climbs in pitch.
  function sound(kind, step = 0) {
    if (!fx.sound) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
      // 8-bit chiptune: square/triangle waves, short notes.
      const scale = [523.25, 659.25, 783.99, 1046.5];
      if (kind === "tick") {
        // "coin" blip, pitched up per set
        const f = scale[Math.min(step, 3)];
        tone(f * 1.5, 0, 0.06, "square", 0.06);
        tone(f * 2, 0.06, 0.16, "square", 0.06);
      } else if (kind === "untick") tone(196, 0, 0.12, "square", 0.05);
      else if (kind === "exercise") scale.forEach((f, i) => tone(f, i * 0.06, 0.1, "square", 0.06));
      else if (kind === "finish") {
        // power-up fanfare
        [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.09, 0.12, "square", 0.06));
        tone(1046.5, 0.5, 0.5, "square", 0.07);
        tone(523.25, 0.5, 0.5, "triangle", 0.12);
      } else if (kind === "badge") [987.77, 1318.5, 1975.5].forEach((f, i) => tone(f, i * 0.08, 0.14, "square", 0.06));
      else if (kind === "hit") { tone(180, 0, 0.06, "square", 0.05); tone(120, 0.05, 0.08, "square", 0.04); }
      else if (kind === "chest") [523.25, 783.99, 1046.5, 1318.5, 1567.98, 2093].forEach((f, i) => tone(f, i * 0.05, 0.12, "square", 0.05));
      else if (kind === "boss") [392, 329.63, 261.63, 196].forEach((f, i) => tone(f, i * 0.1, 0.14, "square", 0.07));
    } catch { /* audio unavailable */ }
  }

  function buzz(pattern) {
    if (fx.vibrate && navigator.vibrate) navigator.vibrate(pattern);
  }

  function countUp(el, to, ms = 1200) {
    const start = performance.now();
    (function step(now) {
      const p = Math.min(1, (now - start) / ms);
      el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(step);
    })(start);
  }

  // Full-screen end-of-workout celebration.
  function celebrate({ before, after, durationMin, prCount, extra }) {
    const gained = after.xp - before.xp;
    const levelUp = after.lvl.level > before.lvl.level;
    const newBadges = BADGES.filter((b) => after.badges.includes(b.id) && !before.badges.includes(b.id));
    const ov = document.createElement("div");
    ov.className = "celebrate";
    ov.innerHTML = `
      <div class="celebrate-card">
        <div class="trophy">🏆</div>
        <h2>Workout complete!</h2>
        <p class="muted">${durationMin} min · ${after.workouts} workout${after.workouts === 1 ? "" : "s"} total</p>
        <div class="xp-big">+<span id="xp-count">0</span> XP</div>
        ${prCount ? `<p class="pr-line">📈 ${prCount} new personal record${prCount > 1 ? "s" : ""}!</p>` : ""}
        <div class="lvl-row"><strong>Lv ${after.lvl.level}</strong> <span class="muted">${after.lvl.title}</span></div>
        <div class="xpbar big"><div id="cel-bar" style="width:${levelUp ? 0 : (before.lvl.into / before.lvl.need) * 100}%"></div></div>
        <p class="muted">${after.lvl.into} / ${after.lvl.need} XP to level ${after.lvl.level + 1}</p>
        ${levelUp ? `<div class="levelup">⬆️ LEVEL UP! ⬆️</div>` : ""}
        ${extra ? extra.html : ""}
        ${newBadges.length ? `<h3>New badge${newBadges.length > 1 ? "s" : ""}!</h3>
          <div class="badges">${newBadges.map((b) => `<div class="badge-tile unlocked pop-in"><span>${b.icon}</span><b>${b.name}</b></div>`).join("")}</div>` : ""}
        <button class="btn wide" id="cel-close">Nice! 💪</button>
      </div>`;
    document.body.appendChild(ov);
    sound("finish");
    buzz([80, 60, 80, 60, 200]);
    confetti(3200);
    countUp(ov.querySelector("#xp-count"), gained);
    setTimeout(() => { ov.querySelector("#cel-bar").style.width = (after.lvl.into / after.lvl.need) * 100 + "%"; }, 300);
    if (newBadges.length) setTimeout(() => sound("badge"), 900);
    if (extra && extra.init) extra.init(ov);
    ov.querySelector("#cel-close").addEventListener("click", () => {
      ov.classList.add("out");
      setTimeout(() => ov.remove(), 300);
    });
  }

  window.Game = { trainingStart, weekKey, weeksSince, XP, BADGES, computeStats, sessionXP, levelFromXP, fx, burst, floatText, toast, confetti, sound, buzz, celebrate };
})();
