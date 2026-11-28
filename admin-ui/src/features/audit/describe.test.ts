import { describe as suite, expect, it } from "vitest";
import type { AuditEntry } from "@/lib/types";
import { ACTIONS, describe } from "./describe";

function entry(action: string, extra: Partial<AuditEntry> = {}): AuditEntry {
  return { id: 1, at: "2026-11-01T10:00:00Z", admin_id: 42, action, target: "", detail: {}, ip: "", ...extra };
}

// Every sentence the old Audit page wrote, one row per action key and variant.
const cases: [string, AuditEntry, string][] = [
  ["login in a browser", entry("login", { detail: { method: "login_widget", name: "Angel" } }), "Angel signed in in a browser"],
  ["login in Telegram", entry("login", { detail: { method: "mini_app", name: "Angel" } }), "Angel signed in in Telegram"],
  ["login with an unknown method", entry("login", { detail: { name: "Angel" } }), "Angel signed in"],
  ["login with no name", entry("login", { detail: { method: "mini_app" } }), "Admin 42 signed in in Telegram"],
  ["login_refused", entry("login_refused", { admin_id: 9, detail: { name: "Mallory" } }), "Mallory (9) tried to sign in but isn't an admin"],
  ["login_refused with no name", entry("login_refused", { admin_id: 9 }), "Admin 9 (9) tried to sign in but isn't an admin"],
  ["logout", entry("logout"), "Admin 42 signed out"],
  ["session_revoked", entry("session_revoked"), "Admin 42 signed out a device"],
  ["sessions_revoked with a count", entry("sessions_revoked", { detail: { count: 3 } }), "Admin 42 signed out 3 other devices"],
  ["bonus_given groups the thousands", entry("bonus_given", { target: "user:7", detail: { amount: 2000 } }), "Admin 42 gave user 7 2,000 bonus characters"],
  ["sessions_revoked with one", entry("sessions_revoked", { detail: { count: 1 } }), "Admin 42 signed out 1 other device"],
  ["sessions_revoked with none", entry("sessions_revoked", { detail: { count: 0 } }), "Admin 42 signed out 0 other devices"],
  ["sessions_revoked with no count", entry("sessions_revoked"), "Admin 42 signed out all other devices"],
  ["bonus_given", entry("bonus_given", { target: "user:7", detail: { amount: 500 } }), "Admin 42 gave user 7 500 bonus characters"],
  ["allowance_reset", entry("allowance_reset", { target: "user:7" }), "Admin 42 reset user 7's allowance for today"],
  ["user_banned for days", entry("user_banned", { target: "user:7", detail: { days: 3 } }), "Admin 42 banned user 7 for 3 days"],
  ["user_banned for one day", entry("user_banned", { target: "user:7", detail: { days: 1 } }), "Admin 42 banned user 7 for 1 day"],
  ["user_banned until lifted", entry("user_banned", { target: "user:7", detail: { days: 0 } }), "Admin 42 banned user 7 until lifted"],
  ["user_unbanned", entry("user_unbanned", { target: "user:7" }), "Admin 42 lifted the ban on user 7"],
  ["group_blocked with a title", entry("group_blocked", { target: "group:-100", detail: { title: "Book club" } }), "Admin 42 blocked Book club"],
  ["group_blocked with no title", entry("group_blocked", { target: "group:-100" }), "Admin 42 blocked group -100"],
  ["group_unblocked", entry("group_unblocked", { target: "group:-100", detail: { title: "Book club" } }), "Admin 42 unblocked Book club"],
  ["group_settings", entry("group_settings", { target: "group:-100", detail: { title: "Book club" } }), "Admin 42 changed the settings of Book club"],
  ["group_settings with no title", entry("group_settings", { target: "group:-100" }), "Admin 42 changed the settings of group -100"],
  ["limits_changed", entry("limits_changed", { target: "limits" }), "Admin 42 changed Ellie's limits"],
  ["voice_paused", entry("voice_paused", { target: "voice" }), "Admin 42 paused voice work"],
  ["voice_resumed", entry("voice_resumed", { target: "voice" }), "Admin 42 resumed voice work"],
  ["broadcast_queued", entry("broadcast_queued", { detail: { recipients: 120 } }), "Admin 42 sent an announcement to 120 people"],
  ["broadcast_queued to one person", entry("broadcast_queued", { detail: { recipients: 1 } }), "Admin 42 sent an announcement to 1 person"],
  ["broadcast_queued with no count", entry("broadcast_queued"), "Admin 42 sent an announcement to everyone"],
  ["broadcast_cancelled", entry("broadcast_cancelled"), "Admin 42 cancelled an announcement"],
  ["delete_requested for a voice by name", entry("delete_requested", { target: "voice:abc", detail: { name: "Warm narrator" } }), "Admin 42 deleted voice Warm narrator"],
  ["delete_requested for a voice by id", entry("delete_requested", { target: "voice:abc" }), "Admin 42 deleted voice abc"],
  ["delete_requested for a dictionary", entry("delete_requested", { target: "dict:xyz", detail: { name: "Place names" } }), "Admin 42 deleted dictionary Place names"],
  ["an action it has no sentence for", entry("future_thing", { target: "x:1" }), "Admin 42: future_thing x:1"],
  ["an unknown action with no target", entry("future_thing"), "Admin 42: future_thing"],
];

suite("describe", () => {
  it.each(cases)("%s", (_name, e, sentence) => {
    expect(describe(e)).toBe(sentence);
  });

  it("does not fail when the server sends a null detail", () => {
    for (const action of ACTIONS.map((a) => a.value)) {
      expect(() => describe(entry(action, { detail: null }))).not.toThrow();
    }
    expect(describe(entry("logout", { detail: null }))).toBe("Admin 42 signed out");
  });

  it("has a sentence for every action the server writes", () => {
    const keys = ACTIONS.map((a) => a.value);
    for (const k of ["login", "login_refused", "logout", "session_revoked", "sessions_revoked", "bonus_given", "allowance_reset", "user_banned", "user_unbanned", "group_blocked", "group_unblocked", "group_settings", "limits_changed", "voice_paused", "voice_resumed", "broadcast_queued", "broadcast_cancelled", "delete_requested"]) {
      expect(keys).toContain(k);
      expect(describe(entry(k, { target: "user:1" }))).not.toMatch(/^Admin 42: /);
    }
  });
});
