const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
process.env.TZ = "Pacific/Auckland";

let now;
class Clock extends Date {
  constructor(...args) { super(...(args.length ? args : [now])); }
  static now() { return now; }
}
const ctx = vm.createContext({ Date: Clock });
ctx.window = ctx;
for (const file of ["exercises.js", "gamify.js", "sprites.js", "rpg.js"]) {
  vm.runInContext(fs.readFileSync(file, "utf8"), ctx, { filename: file });
}
const { Game } = ctx;
const sunday = "2026-12-13";
const state = {
  startDate: sunday, hardcoreFrom: Date.parse(sunday + "T08:00:00"),
  history: [], walks: [], walkGoal: 30
};
function at(date) {
  now = Date.parse(date);
  return Game.computeStats(JSON.parse(JSON.stringify(state)));
}
function log(date) {
  const iso = new Date(date).toISOString();
  state.history.push({ day: "A", items: [{ id: "warmup", done: true, sets: [] }], date: iso });
  state.walks.push({ date: iso, minutes: 15 });
}
log(sunday + "T08:00:00");
let s = at("2026-12-14T08:00:00");
assert.equal(s.weekWorkouts, 1);
assert.equal(s.weekMinutes, 15);
assert.equal(s.rpg.week.dmg, 55);
assert.equal(s.rpg.week.daysLeft, 6);
state.startDate = "2026-12-12"; // Legacy UTC date for Sunday morning in Auckland.
assert.equal(at("2026-12-14T08:00:00").rpg.week.boss.index, 0);
state.startDate = sunday;
log("2026-12-14T09:00:00");
log("2026-12-19T23:59:59");
s = at("2026-12-19T23:59:59");
assert.equal(s.rpg.week.daysLeft, 1);
assert.equal(s.rpg.deaths.length, 0);
assert.ok(s.badges.includes("week3") && s.badges.includes("walkweek"));
assert.equal(s.streak, 1);
const reset = "2026-12-20T00:00:00";
s = at(reset);
assert.equal(s.rpg.deaths[0].at, Date.parse(reset));
assert.equal(s.weekWorkouts + s.weekMinutes + s.rpg.week.dmg, 0);
assert.equal(s.rpg.week.daysLeft, 7);
state.walks.push({ date: "2026-12-19T23:59:59", minutes: 500 });
s = at(reset);
assert.equal(s.rpg.deaths.length, 0);
assert.equal(s.rpg.kills, 1);
assert.equal(s.rpg.week.boss.index, 1);
log(reset);
log("2026-12-21T08:00:00");
s = at("2026-12-21T09:00:00");
assert.equal(s.streak, 2);
assert.equal(s.bestStreak, 2);
assert.equal(s.weekMinutes, 30);
for (const date of ["2026-04-05", "2026-09-27"]) {
  const next = Game.weekKey(date, 1);
  assert.equal(new Date(next).getHours(), 0);
  assert.equal(new Date(next).getDay(), 0);
  assert.equal(Game.weeksSince(date, next), 1);
}
console.log("Sunday rollover checks passed");

// Use actual program definitions, including timed carries and bodyweight moves.
function workout(day, count, reps = 10, weight = 5) {
  return {
    date: "2026-12-21T07:00:00", day, plannedSets: count, unit: "kg",
    items: vm.runInContext("PROGRAM", ctx)[day].items.map((def) => ({
      id: def.id, done: true, weight,
      sets: def.type === "check" ? [] : Array(count).fill(def.type === "time" ? reps * 3 : reps)
    }))
  };
}
function battle(history, current = null, unit = "kg") {
  return Game.computeStats({ ...state, unit, history, current, walks: [], hardcoreFrom: null, startDate: reset }).rpg;
}
function damage(...history) {
  return battle(history).loot[history.length - 1].damage;
}
function live(session) {
  return { ...session, items: session.items.map((it) => ({
    ...it, sets: (it.id === "warmup" ? [""] : it.sets).map((reps) => ({ reps, done: true }))
  })) };
}
for (const day of ["A", "B", "C"]) {
  for (const count of [2, 3]) {
    const h = workout(day, count);
    assert.equal(damage(h), 500);
    assert.equal(battle([], live(h)).week.live, 450);
    assert.equal(damage(h, workout(day, count, 12)), 550);
    assert.equal(damage(h, workout(day, count, 10, 6)), 575);
    assert.equal(damage(h, workout(day, count, 15, 8)), 600);
    assert.equal(damage(h, workout(day, count, 5, 1)), 450);
    assert.equal(damage(h, workout(day, count, 10, 0)), 450);
    assert.equal(damage(workout(day, count, 10, 0), workout(day, count, 12, 0)), 550);
    h.items[1].sets.push(999);
    assert.equal(damage(h), 500);
    assert.equal(battle([], live(h)).week.live, 450);
    h.items[1].sets = [10];
    h.items[1].done = false;
    assert.ok(damage(h) < 450);
    assert.equal(damage(h), battle([], live(h)).week.live);
  }
}
const base = workout("A", 2);
const same = workout("A", 3);
assert.equal(damage(base, same), 500);
assert.equal(damage(workout("A", 2, 20), base, base, base, same), 500);
assert.equal(damage(workout("A", 2, 8), base, workout("A", 2, 12), same), 500);
const pounds = workout("A", 2, 10, 5 / 0.45359237);
pounds.unit = "lb";
assert.equal(damage(base, pounds), 500);
assert.equal(battle([base], live(pounds), "lb").week.live, 450);
const old = workout("A", 2);
delete old.plannedSets;
delete old.unit;
assert.equal(damage(old), 500);
assert.equal(damage({ ...base, items: [] }), 0);

const campaign = { ...state, startDate: sunday, history: [], walks: [] };
for (const [i, hp] of [1000, 1150, 1300, 1650, 1350, 1400, 1500, 1800, 1100].entries()) {
  now = Game.weekKey(sunday, i) + 3600000;
  const date = new Date(now).toISOString();
  for (const day of ["A", "B", "C"]) campaign.history.push({ ...workout(day, i < 2 ? 2 : 3), date });
  const before = Game.computeStats(campaign).rpg.week;
  assert.equal(before.hp, hp);
  assert.equal(before.dmg, 1500);
  assert.equal(before.left, Math.max(0, hp - 1500));
  campaign.walks.push({ date, minutes: 150 });
  const after = Game.computeStats(campaign).rpg;
  assert.equal(after.week.dmg, 1800);
  assert.equal(after.kills, i + 1);
  assert.equal(after.deaths.length, 0);
}
console.log("Performance, live damage and boss cycle checks passed");

// A sustainable run through every challenge tier, across local DST changes.
const journey = { ...campaign, history: [], walks: [] };
const stamp = (week, day) => {
  const date = new Date(Game.weekKey(sunday, week));
  date.setDate(date.getDate() + day);
  date.setHours(12);
  return date.toISOString();
};
function addWeek(i) {
  for (const [day, offset] of [["A", 1], ["B", 3], ["C", 5]]) {
    journey.history.push({ ...workout(day, 3), date: stamp(i, offset) });
  }
  for (const offset of [2, 6]) journey.walks.push({ date: stamp(i, offset), minutes: 75 });
  now = Date.parse(stamp(i, 6));
}
const caps = [1500, 1550, 1600, 1800, 1650, 1700, 1750, 1800];
const rotations = new Set();
for (let i = 0; i < 104; i++) {
  addWeek(i);
  const r = Game.computeStats(journey).rpg;
  const cycle = Math.floor(i / 8);
  assert.equal(r.week.boss.cycle, cycle);
  assert.equal(r.bestCycle, Math.floor((i + 1) / 8));
  assert.equal(r.kills, i + 1);
  assert.equal(r.deaths.length, 0);
  assert.equal(r.week.dmg, 1800);
  if (cycle >= 5) assert.equal(r.week.hp, caps[i % 8]);
  if (cycle < 6) assert.equal(r.week.goals.length, 0);
  else if (cycle < 10) assert.equal(r.week.goals[0].kind, cycle - 6);
  else if (cycle === 10) assert.equal(r.week.goals.length, 4);
  else rotations.add(r.week.goals.map((g) => g.kind).join(","));
}
assert.equal(rotations.size, 10);

// NG+10: damage alone cannot grant the kill, bonus XP or the epic chest.
journey.history.length = 80 * 3;
journey.walks.length = 80 * 2;
addWeek(80);
const lastWalk = journey.walks.at(-1);
lastWalk.date = stamp(80, 2);
const blocked = Game.computeStats(journey).rpg;
assert.equal(blocked.week.left, 0);
assert.equal(blocked.week.down, false);
assert.equal(blocked.week.downSaved, false);
assert.equal(blocked.kills, 80);
assert.equal(blocked.week.goals[3].count, 1);
now = Game.weekKey(sunday, 81);
const lost = Game.computeStats(journey).rpg;
assert.equal(lost.bestCycle, 10);
assert.equal(lost.deaths.length, 1);
assert.equal(lost.week.hp, 1000);
assert.equal(lost.week.boss.cycle, 0);
assert.equal(lost.kills, 0);
assert.equal(battle([], null).bestCycle, 0);
assert.equal(Game.computeStats({ ...journey, history: [], walks: [], startDate: new Date(now).toISOString(), bestCycle: 10 }).rpg.bestCycle, 10);
now = Date.parse(stamp(80, 6));
lastWalk.date = stamp(80, 6);
assert.equal(Game.computeStats(journey).rpg.kills, 81);
for (const [kind, change] of [
  [0, (h) => { h.date = stamp(80, 3); }],
  [1, (h) => Object.assign(h, workout("A", 3), { date: h.date })],
  [2, (h) => { h.items[0].done = false; }]
]) {
  const copy = JSON.parse(JSON.stringify(journey));
  change(copy.history.at(-1));
  const w = Game.computeStats(copy).rpg.week;
  assert.equal(w.left, 0);
  assert.equal(w.goals[kind].count, 2);
  assert.equal(w.down, false);
}
console.log("104-week New Game+ run, challenge gates, death and record checks passed");
