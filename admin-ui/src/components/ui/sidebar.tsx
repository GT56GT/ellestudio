"use client";

// EasyUI `sidebar`, restyled to the role tokens and trimmed to what the panel needs:
// a flat list (no nested items) and no mobile drawer (phones get the dock instead).
import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { PanelLeft } from "lucide-react";
import { cn } from "@/lib/cn";

const EXPANDED = 240;
const COLLAPSED = 72;

export type SidebarItem = { id: string; label: string; icon?: React.ReactNode; badge?: string | number };

const SidebarContext = React.createContext({ collapsed: false });
/** Use inside `header` / `footer` to adapt to the icon-only state. */
export const useSidebar = () => React.useContext(SidebarContext);

export interface SidebarProps {
  items: SidebarItem[];
  activeId: string;
  onActiveChange: (id: string) => void;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  /** Controlled. When set, the toggle button and ⌘B are inert. */
  collapsed?: boolean;
  defaultCollapsed?: boolean;
  className?: string;
}

export function Sidebar({ items, activeId, onActiveChange, header, footer, collapsed: forced, defaultCollapsed = false, className }: SidebarProps) {
  const [own, setOwn] = React.useState(defaultCollapsed);
  const collapsed = forced ?? own;
  const toggle = forced === undefined ? () => setOwn((c) => !c) : undefined;
  const reduce = useReducedMotion();
  const uid = React.useId();
  const [tip, setTip] = React.useState<{ label: string; x: number; y: number } | null>(null);

  // ⌘B / Ctrl+B
  React.useEffect(() => {
    if (!toggle) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const spring = reduce ? { duration: 0 } : ({ type: "spring", stiffness: 420, damping: 36, mass: 0.8 } as const);

  const showTip = (e: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>, label: string) => {
    if (!collapsed) return setTip(null);
    const r = e.currentTarget.getBoundingClientRect();
    setTip({ label, x: r.right + 8, y: r.top + r.height / 2 });
  };

  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? COLLAPSED : EXPANDED }}
      transition={spring}
      className={cn("h-full shrink-0 overflow-hidden border-r border-line bg-surface", className)}
    >
      <SidebarContext.Provider value={{ collapsed }}>
        <div className="flex h-full flex-col">
          {header && <div className={cn("flex h-16 shrink-0 items-center overflow-hidden px-5", collapsed && "justify-center px-0")}>{header}</div>}

          <nav aria-label="Main" onMouseLeave={() => setTip(null)} className="flex-1 space-y-1 overflow-y-auto overflow-x-hidden p-3">
            {items.map((item) => {
              const active = item.id === activeId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onActiveChange(item.id)}
                  onMouseEnter={(e) => showTip(e, item.label)}
                  onFocus={(e) => showTip(e, item.label)}
                  onBlur={() => setTip(null)}
                  aria-label={collapsed ? item.label : undefined}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex h-11 w-full items-center gap-3 rounded-sm px-3 text-base outline-hidden transition-colors duration-120 focus-visible:ring-2 focus-visible:ring-brand",
                    active ? "font-label text-fg" : "text-muted hover:bg-page hover:text-fg",
                  )}
                >
                  {active && (
                    <motion.span layoutId={`${uid}-active`} transition={spring} className="absolute inset-0 rounded-sm bg-page">
                      <span className="absolute inset-y-2 left-0 w-1 rounded-full bg-brand" />
                    </motion.span>
                  )}
                  <span className="relative grid size-6 shrink-0 place-items-center">{item.icon}</span>
                  {!collapsed && <span className="relative flex-1 truncate whitespace-nowrap text-left">{item.label}</span>}
                  {!collapsed && item.badge !== undefined && <span className="relative rounded-full bg-page px-2 text-xs text-muted">{item.badge}</span>}
                </button>
              );
            })}
          </nav>

          {(footer || toggle) && (
            <div className="shrink-0 space-y-1 border-t border-line p-3">
              {footer}
              {toggle && (
                <button
                  type="button"
                  onClick={toggle}
                  aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                  className="flex h-11 w-full items-center gap-3 rounded-sm px-3 text-base text-muted outline-hidden transition-colors duration-120 hover:bg-page hover:text-fg focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <span className="grid size-6 shrink-0 place-items-center">
                    <PanelLeft className="size-5" />
                  </span>
                  {!collapsed && (
                    <>
                      <span className="flex-1 whitespace-nowrap text-left">Collapse</span>
                      <kbd className="rounded-sm border border-line px-1 font-sans text-xs text-muted">⌘B</kbd>
                    </>
                  )}
                </button>
              )}
            </div>
          )}
        </div>

        <AnimatePresence>
          {collapsed && tip && (
            <div key="tip" className="pointer-events-none fixed z-50 -translate-y-1/2" style={{ left: tip.x, top: tip.y }}>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.12 }}
                className="whitespace-nowrap rounded-sm border border-line bg-surface px-2 py-1 text-xs font-label text-fg shadow-overlay"
              >
                {tip.label}
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </SidebarContext.Provider>
    </motion.aside>
  );
}
