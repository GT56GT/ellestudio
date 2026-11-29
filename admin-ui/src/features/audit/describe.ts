import { n, people } from "@/lib/format";
import type { AuditEntry } from "@/lib/types";

const methods: Record<string, string> = { login_widget: "in a browser", mini_app: "in Telegram" };

// The action kinds the server writes, with the words the filter shows. Sentence case.
export const ACTIONS: { value: string; label: string }[] = [
  { value: "login", label: "Signed in" },
  { value: "login_refused", label: "Sign-in refused" },
  { value: "logout", label: "Signed out" },
  { value: "session_revoked", label: "Device signed out" },
  { value: "sessions_revoked", label: "Other devices signed out" },
  { value: "bonus_given", label: "Bonus given" },
  { value: "allowance_reset", label: "Allowance reset" },
  { value: "user_banned", label: "User banned" },
  { value: "user_unbanned", label: "Ban lifted" },
  { value: "group_blocked", label: "Group blocked" },
  { value: "group_unblocked", label: "Group unblocked" },
  { value: "group_settings", label: "Group settings changed" },
  { value: "limits_changed", label: "Limits changed" },
  { value: "voice_paused", label: "Voice work paused" },
  { value: "voice_resumed", label: "Voice work resumed" },
  { value: "broadcast_queued", label: "Announcement sent" },
  { value: "broadcast_cancelled", label: "Announcement cancelled" },
  { value: "delete_requested", label: "Deletion requested" },
];

// What an action was about, in words.
function target(e: AuditEntry) {
  const [kind, id] = e.target.split(":");
  return kind === "user" ? `user ${id}` : kind === "group" ? `group ${id}` : e.target;
}

// describe turns an audit entry into a sentence. An action with no sentence of its own gets a
// plain line naming it, so a new kind on the server never leaves a blank row.
export function describe(e: AuditEntry): string {
  const d = e.detail ?? {};
  const who = (d.name as string) || `Admin ${e.admin_id}`;
  switch (e.action) {
    case "login":
      return `${who} signed in ${methods[d.method as string] ?? ""}`.trim();
    case "login_refused":
      return `${who} (${e.admin_id}) tried to sign in but isn't an admin`;
    case "logout":
      return `Admin ${e.admin_id} signed out`;
    case "session_revoked":
      return `Admin ${e.admin_id} signed out a device`;
    case "sessions_revoked":
      return `Admin ${e.admin_id} signed out ${d.count === 1 ? "1 other device" : `${d.count ?? "all"} other devices`}`;
    case "bonus_given":
      return `Admin ${e.admin_id} gave ${target(e)} ${typeof d.amount === "number" ? n(d.amount) : d.amount} bonus characters`;
    case "allowance_reset":
      return `Admin ${e.admin_id} reset ${target(e)}'s allowance for today`;
    case "user_banned":
      return `Admin ${e.admin_id} banned ${target(e)} ${d.days ? `for ${d.days} ${d.days === 1 ? "day" : "days"}` : "until lifted"}`;
    case "user_unbanned":
      return `Admin ${e.admin_id} lifted the ban on ${target(e)}`;
    case "group_blocked":
      return `Admin ${e.admin_id} blocked ${(d.title as string) || target(e)}`;
    case "group_unblocked":
      return `Admin ${e.admin_id} unblocked ${(d.title as string) || target(e)}`;
    case "group_settings":
      return `Admin ${e.admin_id} changed the settings of ${(d.title as string) || target(e)}`;
    case "limits_changed":
      return `Admin ${e.admin_id} changed Ellie's limits`;
    case "voice_paused":
      return `Admin ${e.admin_id} paused voice work`;
    case "voice_resumed":
      return `Admin ${e.admin_id} resumed voice work`;
    case "broadcast_queued":
      return `Admin ${e.admin_id} sent an announcement to ${typeof d.recipients === "number" ? people(d.recipients) : "everyone"}`;
    case "broadcast_cancelled":
      return `Admin ${e.admin_id} cancelled an announcement`;
    case "delete_requested":
      return `Admin ${e.admin_id} deleted ${e.target.startsWith("dict:") ? "dictionary" : "voice"} ${(d.name as string) || e.target.split(":")[1]}`;
    default:
      return `Admin ${e.admin_id}: ${e.action} ${e.target}`.trim();
  }
}
