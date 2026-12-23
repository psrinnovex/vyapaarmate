import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { test } from "node:test";
import { ACCESS_AREAS, accessLine, accessOf, pageOpens, PERMISSIONS, READY_ROLES, roleName, teamCan, teamRefusal, TEAMS, toggleAccess, type Permission, wholeAccess } from "./team";

const ready = (name: string) => accessOf(name);

test("an account with no role is an Admin; a role nobody can find is no access", () => {
  assert.equal(roleName(null), "Admin");
  assert.equal(accessOf(null), "all");
  assert.equal(accessOf("Admin"), "all");
  assert.deepEqual(accessOf("Admin", ["shops.see"]), "all", "a saved list can't take access from Admins");
  assert.deepEqual(accessOf("Night shift"), []);
  assert.equal(teamCan(accessOf("Night shift"), "support.see"), false);
});

test("a saved list replaces the ready-made one, without names that no longer exist", () => {
  assert.deepEqual(accessOf("Support agent", ["shops.see", "made.up"]), ["shops.see"]);
  assert.deepEqual(accessOf("Support agent", []), []);
});

test("doing something always brings seeing it, and taking seeing away takes the doing", () => {
  assert.deepEqual(wholeAccess(["billing.refund"]), ["billing.see", "billing.refund"]);
  assert.deepEqual(toggleAccess(["shops.see"], "support.assign", true), ["support.see", "support.assign", "shops.see"]);
  assert.deepEqual(toggleAccess(["support.see", "support.assign", "shops.see"], "support.see", false), ["shops.see"]);
  assert.deepEqual(toggleAccess(["support.see", "support.assign"], "support.assign", false), ["support.see"]);
});

test("the ready-made roles: known teams, whole lists, names used once, and nothing kept for Admins", () => {
  assert.equal(new Set(READY_ROLES.map((r) => r.name)).size, READY_ROLES.length);
  for (const role of READY_ROLES) {
    assert.notEqual(role.name, "Admin");
    assert.ok(TEAMS.includes(role.team), role.team);
    assert.deepEqual([...role.access], wholeAccess(role.access), `${role.name} sees all that it does, in order`);
  }
  for (const team of TEAMS) assert.ok(READY_ROLES.some((r) => r.team === team), `${team} has a role`);
});

test("support: agents answer, leads also assign, approve and hide, neither touches money", () => {
  for (const action of ["ticket.reply", "ticket.status", "note.add", "case.ack", "case.link", "prereg.contacted"]) assert.equal(teamCan(ready("Support agent"), action), true, action);
  for (const action of ["case.assign", "shop.review", "item.hide", "ops.issue", "shop.update"]) {
    assert.equal(teamCan(ready("Support agent"), action), false, action);
    assert.equal(teamCan(ready("Support lead"), action), true, action);
  }
  for (const action of ["shop.suspend", "coupon.add", "billing.refund", "fees.adjust", "billing.see", "audit.see"]) assert.equal(teamCan(ready("Support lead"), action), false, action);
});

test("finance sees money and not the support inbox; an engineer sees health and not customers", () => {
  assert.equal(teamCan(ready("Accountant"), "billing.record"), true);
  assert.equal(teamCan(ready("Accountant"), "billing.refund"), false);
  assert.equal(teamCan(ready("Finance manager"), "billing.refund"), true);
  assert.equal(teamCan(ready("Finance manager"), "support.see"), false);
  assert.equal(teamCan(ready("Engineer"), "ops.issue"), true);
  assert.equal(teamCan(ready("Engineer"), "orders.see"), false);
});

test("a viewer sees every part and changes nothing", () => {
  const viewer = ready("Viewer");
  for (const area of ACCESS_AREAS) assert.equal(teamCan(viewer, area.permits[0].key), true, area.name);
  assert.deepEqual(PERMISSIONS.filter((p) => teamCan(viewer, p)), ACCESS_AREAS.map((a) => a.permits[0].key as Permission));
  assert.equal(teamCan(viewer, "note.add"), false);
});

test("the team, its roles, payment keys and anything unlisted stay with Admins, whatever is ticked", () => {
  const everything = [...PERMISSIONS];
  for (const action of ["team.invite", "team.role", "team.remove", "team.roles", "platform.payments", "order.status", "item.price", "shop.open", "constructor"]) {
    assert.equal(teamCan(everything, action), false, action);
    assert.equal(teamCan("all", action), true, action);
    assert.match(teamRefusal(action), /Only an Admin/, action);
  }
  assert.match(teamRefusal("shop.suspend"), /Your role on the VyapaarMate team doesn't include this/);
});

test("a role in one line", () => {
  assert.equal(accessLine(["support.see", "support.reply", "support.assign", "shops.see", "orders.see"]), "Support (answer, assign), Shops (see only), Orders and payments");
  assert.equal(accessLine([]), "Nothing yet");
});

test("the console's pages open by role, and every page without a rule is meant for everyone", () => {
  const agent = accessOf("Support agent");
  for (const open of ["/admin", "/admin/team", "/admin/support/t_1", "/admin/shops/sri-sai?x=1", "/admin/pre-registrations", "/admin/complaints#top"]) assert.equal(pageOpens(agent, open), true, open);
  for (const shut of ["/admin/plans", "/admin/coupons", "/admin/settings", "/admin/audit", "/admin/breach", "/admin/health?shop=s_1", "/admin/approvals/s_1"]) assert.equal(pageOpens(agent, shut), false, shut);
  assert.equal(pageOpens(["shops.see"], "/admin/pilot"), false, "the pilot page needs shops and orders");
  assert.equal(pageOpens([], "/admin/shopsomething"), true, "only whole names match");
  const pages = readdirSync("app/admin/(main)", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  assert.deepEqual(pages.filter((p) => pageOpens([], `/admin/${p}`)), ["team"]);
});
