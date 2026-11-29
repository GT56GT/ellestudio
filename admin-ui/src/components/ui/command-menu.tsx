"use client";

// EasyUI `command-menu`, restyled to the role tokens. The docs-site catalog and GitHub
// entries it shipped with are gone: the caller passes the commands, and may add commands
// that depend on what was typed (`extra`).
import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CornerDownLeft, Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { motionTransitions } from "@/lib/motion-tokens";

export interface CommandItem {
  id: string;
  title: string;
  icon?: React.ReactNode;
  onSelect: () => void;
}

export interface CommandMenuProps {
  isOpen: boolean;
  onClose: () => void;
  items: CommandItem[];
  /** Commands that depend on the query, shown first (e.g. "Open user 123"). */
  extra?: (query: string) => CommandItem[];
  placeholder?: string;
}

export function CommandMenu({ isOpen, onClose, items, extra, placeholder = "Type a command or a user ID" }: CommandMenuProps) {
  const [query, setQuery] = React.useState("");
  const [selected, setSelected] = React.useState(0);
  const reduce = useReducedMotion();
  const listId = React.useId();

  React.useEffect(() => {
    if (!isOpen) {
      setQuery("");
      setSelected(0);
    }
  }, [isOpen]);

  const shown = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...(extra?.(query.trim()) ?? []), ...items.filter((i) => i.title.toLowerCase().includes(q))];
  }, [items, extra, query]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelected((s) => (s + 1) % (shown.length || 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelected((s) => (s - 1 + shown.length) % (shown.length || 1));
    } else if (e.key === "Enter" && shown[selected]) {
      e.preventDefault();
      shown[selected].onSelect();
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-20" role="dialog" aria-modal="true" aria-label="Command menu">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-fg/30"
          />
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: -8 }}
            transition={reduce ? { duration: 0 } : motionTransitions.springSnappy}
            className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-surface shadow-overlay"
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="size-5 shrink-0 text-muted" aria-hidden />
              <input
                autoFocus
                role="combobox"
                aria-expanded="true"
                aria-controls={listId}
                aria-activedescendant={shown[selected] ? `${listId}-${shown[selected].id}` : undefined}
                aria-label="Search commands"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelected(0);
                }}
                onKeyDown={onKeyDown}
                placeholder={placeholder}
                className="h-12 w-full bg-transparent text-base text-fg outline-hidden placeholder:text-muted"
              />
              <kbd className="rounded-sm border border-line px-1 font-sans text-xs text-muted">Esc</kbd>
            </div>

            <div id={listId} role="listbox" className="max-h-80 overflow-y-auto p-2">
              {shown.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted">Nothing matches "{query}"</p>
              ) : (
                shown.map((item, i) => (
                  <div
                    key={item.id}
                    id={`${listId}-${item.id}`}
                    role="option"
                    aria-selected={i === selected}
                    tabIndex={-1}
                    onClick={() => {
                      item.onSelect();
                      onClose();
                    }}
                    onMouseEnter={() => setSelected(i)}
                    className={cn(
                      "flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-sm px-3 text-base",
                      i === selected ? "bg-page text-fg" : "text-muted",
                    )}
                  >
                    <span className="flex items-center gap-3 [&>svg]:size-5">
                      {item.icon}
                      {item.title}
                    </span>
                    {i === selected && <CornerDownLeft className="size-4 text-muted" aria-hidden />}
                  </div>
                ))
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
