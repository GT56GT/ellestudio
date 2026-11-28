import { AudioLines, LayoutDashboard, Megaphone, MessagesSquare, MonitorSmartphone, ScrollText, Settings, Users, type LucideIcon } from "lucide-react";

export interface NavItem {
  path: string;
  label: string;
  lede: string;
  icon: LucideIcon;
  /** Shown in the phone dock; the rest go in the More sheet. */
  dock: boolean;
}

export const NAV: NavItem[] = [
  { path: "/", label: "Overview", lede: "How Ellie is doing right now and over the last month.", icon: LayoutDashboard, dock: true },
  { path: "/users", label: "Users", lede: "Everyone who has used Ellie, newest activity first.", icon: Users, dock: true },
  { path: "/groups", label: "Groups", lede: "Chats Ellie reads in, busiest today first.", icon: MessagesSquare, dock: true },
  { path: "/voices", label: "Voices", lede: "Voices and dictionaries people made through Ellie, newest first.", icon: AudioLines, dock: true },
  { path: "/broadcasts", label: "Announcements", lede: "Send a message to everyone who uses Ellie.", icon: Megaphone, dock: false },
  { path: "/settings", label: "Settings", lede: "Change Ellie's limits live, or pause voice work in an emergency.", icon: Settings, dock: false },
  { path: "/audit", label: "Audit log", lede: "Every sign-in and admin action, newest first.", icon: ScrollText, dock: false },
  { path: "/sessions", label: "Sessions", lede: "Where you're signed in to this panel.", icon: MonitorSmartphone, dock: false },
];

// activeSection returns the NAV path a route belongs to (/users/42 is in /users).
export function activeSection(path: string): string {
  const hit = NAV.find((n) => n.path !== "/" && (path === n.path || path.startsWith(`${n.path}/`)));
  return hit ? hit.path : "/";
}

export function navItem(path: string): NavItem {
  const section = activeSection(path);
  return NAV.find((n) => n.path === section) ?? NAV[0];
}

// isKnownPath is false for routes the panel has no page for; those render the not-found page.
export function isKnownPath(path: string): boolean {
  return NAV.some((n) => n.path === path) || /^\/users\/-?\d+$/.test(path);
}
