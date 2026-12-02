"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Search, X } from "lucide-react";
import { ALL_EMOJIS, EMOJI_CATEGORIES } from "@/lib/emoji-data";

const RECENT_KEY = "trawoo:recent-emoji";

function loadRecent(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]").slice(0, 16);
  } catch {
    return [];
  }
}

function pushRecent(e: string) {
  const next = [e, ...loadRecent().filter((x) => x !== e)].slice(0, 16);
  localStorage.setItem(RECENT_KEY, JSON.stringify(next));
}

export function EmojiGrid({ onPick, allowClear = false }: { onPick: (e: string) => void; allowClear?: boolean }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("recent");
  const [recent, setRecent] = useState<string[]>([]);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const r = loadRecent();
    setRecent(r);
    if (!r.length) setCat(EMOJI_CATEGORIES[0].id);
  }, []);

  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return null;
    return ALL_EMOJIS.filter((x) => x.k.includes(s)).slice(0, 64);
  }, [q]);

  const list = results
    ? results.map((x) => x.e)
    : cat === "recent"
      ? recent
      : (EMOJI_CATEGORIES.find((c) => c.id === cat)?.items.map((x) => x.e) ?? []);

  const pick = (e: string) => {
    pushRecent(e);
    onPick(e);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
        <input
          className="field !rounded-full !py-2.5 !pl-10 text-[15px]"
          placeholder="Search emoji"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {!results && (
        <div className="scrollbar-none -mx-1 flex gap-1 overflow-x-auto px-1">
          {[...(recent.length ? [{ id: "recent", icon: "🕘", label: "Recent" }] : []), ...EMOJI_CATEGORIES].map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setCat(c.id);
                scroller.current?.scrollTo({ top: 0 });
              }}
              className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors ${
                cat === c.id ? "bg-forest text-cream" : "text-forest hover:bg-sand"
              }`}
            >
              <span>{c.icon}</span>
              <span className="hidden sm:inline">{c.label}</span>
            </button>
          ))}
        </div>
      )}

      <div ref={scroller} className="grid h-[13.5rem] grid-cols-7 content-start gap-0.5 overflow-y-auto sm:grid-cols-9">
        {allowClear && !results && (
          <button
            type="button"
            onClick={() => onPick("")}
            className="grid aspect-square place-items-center rounded-xl text-muted transition hover:bg-sand"
            aria-label="No emoji"
          >
            <X size={18} />
          </button>
        )}
        {list.map((e) => (
          <button
            key={e}
            type="button"
            onClick={() => pick(e)}
            className="grid aspect-square place-items-center rounded-xl text-[1.6rem] transition hover:scale-110 hover:bg-sand active:scale-95"
          >
            {e}
          </button>
        ))}
        {list.length === 0 && (
          <p className="col-span-full py-8 text-center text-sm text-muted">No match — try “beach” or “food”.</p>
        )}
      </div>
    </div>
  );
}

/** Emoji tile button + inline picker that unfolds under the row. */
export function EmojiField({
  value,
  onChange,
  open,
  setOpen,
  size = "lg",
  placeholder = "📍",
  allowClear = false,
}: {
  value: string;
  onChange: (e: string) => void;
  open: boolean;
  setOpen: (o: boolean) => void;
  size?: "lg" | "md";
  placeholder?: string;
  allowClear?: boolean;
}) {
  const dim = size === "lg" ? "h-16 w-16 text-[2.25rem] rounded-[1.35rem]" : "h-12 w-12 text-2xl rounded-2xl";
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.9 }}
      onClick={() => setOpen(!open)}
      className={`relative grid shrink-0 place-items-center bg-paper shadow-[inset_0_0_0_1.5px_var(--color-sand-deep)] transition ${dim} ${
        open ? "!shadow-[inset_0_0_0_2px_var(--color-pink)]" : ""
      }`}
      aria-label="Choose emoji"
    >
      <AnimatePresence mode="popLayout">
        <motion.span
          key={value || "empty"}
          initial={{ scale: 0.3, rotate: -20, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          exit={{ scale: 0.3, opacity: 0 }}
          transition={{ type: "spring", stiffness: 600, damping: 22 }}
          className={value ? "" : "opacity-40 grayscale"}
        >
          {value || placeholder}
        </motion.span>
      </AnimatePresence>
      <span className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full bg-forest text-[10px] text-cream">
        ✎
      </span>
    </motion.button>
  );
}

export function EmojiPanel({
  open,
  onPick,
  allowClear,
}: {
  open: boolean;
  onPick: (e: string) => void;
  allowClear?: boolean;
}) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ type: "spring", stiffness: 380, damping: 36 }}
          className="overflow-hidden"
        >
          <div className="card mt-3 p-3">
            <EmojiGrid onPick={onPick} allowClear={allowClear} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
