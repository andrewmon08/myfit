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
  state.history.push({ day: "A", items: [], date: iso });
  state.walks.push({ date: iso, minutes: 15 });
}
log(sunday + "T08:00:00");
let s = at("2026-12-14T08:00:00");
assert.equal(s.weekWorkouts, 1);
assert.equal(s.weekMinutes, 15);
assert.equal(s.rpg.week.dmg, 80);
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
