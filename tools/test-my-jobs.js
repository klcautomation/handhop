/* Node unit test: My Jobs filter includes only jobs assigned to the signed-in
   user and strictly excludes leads, declined leads, unassigned jobs, and
   other crew members' jobs. */
"use strict";
const C = require("../app/js/core.js");
const me = "user-jacob";
const other = "user-other";

function job(partial) {
  return Object.assign({
    id: "j",
    customerName: "Pat",
    date: "2026-12-05",
    start: "09:00",
    status: "scheduled",
    assignedTo: me
  }, partial);
}

const pool = [
  job({ id: "mine-sched", customerName: "A Soon", date: "2026-12-04", start: "14:00", status: "scheduled", assignedTo: me }),
  job({ id: "mine-today", customerName: "B Today", date: "2026-12-03", start: "08:00", status: "on_the_way", assignedTo: me }),
  job({ id: "mine-progress", customerName: "C Progress", date: "2026-12-03", start: "11:00", status: "in_progress", assignedTo: me }),
  job({ id: "mine-done", customerName: "D Done", date: "2026-12-01", start: "10:00", status: "done", assignedTo: me }),
  job({ id: "mine-cancel", customerName: "E Cancelled", date: "2026-12-02", start: "09:00", status: "cancelled", assignedTo: me }),
  job({ id: "lead-new", customerName: "F Lead", date: "2026-12-03", status: "new", assignedTo: me }),
  job({ id: "lead-declined", customerName: "G Declined", date: "2026-12-02", status: "declined", assignedTo: me }),
  job({ id: "unassigned", customerName: "H Open", date: "2026-12-03", status: "scheduled", assignedTo: "" }),
  job({ id: "unassigned-null", customerName: "I Open", date: "2026-12-03", status: "scheduled", assignedTo: null }),
  job({ id: "other-crew", customerName: "J Other", date: "2026-12-03", start: "07:00", status: "scheduled", assignedTo: other }),
  job({ id: "other-done", customerName: "K Other Done", date: "2026-12-01", status: "done", assignedTo: other }),
  job({ id: "public-looking", customerName: "L Public", date: "2026-12-03", status: "new", assignedTo: null })
];

let failed = 0;
function assert(cond, msg) {
  if (!cond) { failed += 1; console.error("FAIL: " + msg); }
  else console.log("ok  " + msg);
}
function ids(rows) { return rows.map((j) => j.id); }
function same(a, b) { return a.length === b.length && a.every((x, i) => x === b[i]); }

const active = C.filterMyJobs(pool, me, "active");
const done = C.filterMyJobs(pool, me, "done");
const all = C.filterMyJobs(pool, me, "all");
const defaulted = C.filterMyJobs(pool, me);
const emptyUser = C.filterMyJobs(pool, "", "all");
const missingUser = C.filterMyJobs(pool, null, "all");
const emptyList = C.filterMyJobs([], me, "all");
const noList = C.filterMyJobs(null, me, "all");

assert(same(ids(active), ["mine-today", "mine-progress", "mine-sched"]),
  "active includes only my assigned non-lead jobs that are not done/cancelled, soonest first");
assert(same(ids(done), ["mine-done"]), "done includes only my completed assigned non-lead job");
assert(same(ids(all), ["mine-done", "mine-cancel", "mine-today", "mine-progress", "mine-sched"]),
  "all includes every assigned non-lead job for me, soonest first, including done and cancelled");
assert(same(ids(defaulted), ids(active)), "omitted filter defaults to active");

const banned = new Set(["lead-new", "lead-declined", "unassigned", "unassigned-null", "other-crew", "other-done", "public-looking"]);
const included = new Set(ids(active).concat(ids(done), ids(all)));
for (const id of banned) {
  assert(!included.has(id), "excludes " + id);
}
assert(included.size === 5, "exactly 5 of my assigned non-lead jobs appear across filters");
for (const row of active.concat(done, all)) {
  assert(row.assignedTo === me, row.id + " is assigned to the signed-in user");
  assert(!C.isLead(row), row.id + " is not a lead");
  assert(row.status !== "new" && row.status !== "declined", row.id + " is not a lead/declined status");
}

assert(active.every((j) => j.status !== "done" && j.status !== "cancelled"), "active excludes done and cancelled");
assert(done.every((j) => j.status === "done"), "done filter is done-only");
assert(emptyUser.length === 0 && missingUser.length === 0, "no user id yields no jobs");
assert(emptyList.length === 0 && noList.length === 0, "empty or missing list yields no jobs");
assert(C.isAssignedJob(pool[0], me) === true, "isAssignedJob accepts my scheduled job");
assert(C.isAssignedJob(job({ status: "new", assignedTo: me }), me) === false, "isAssignedJob rejects a lead even if assigned");
assert(C.isAssignedJob(job({ assignedTo: other }), me) === false, "isAssignedJob rejects another crew member's job");
assert(C.isAssignedJob(job({ assignedTo: "" }), me) === false, "isAssignedJob rejects unassigned jobs");

if (failed) {
  console.error("\n" + failed + " assertion(s) failed");
  process.exit(1);
}
if (!failed) console.log("\nAll My Jobs filter assertions passed.");
