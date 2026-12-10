"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, UserRound } from "lucide-react";
import type { SplitInput } from "@/lib/db";
import { sharers } from "@/lib/split";
import type { UserProfile } from "@/lib/types";
import { Avatar } from "./ui";
import { useT } from "@/lib/i18n";

type T = ReturnType<typeof useT>["t"];

export function firstName(t: T, profiles: Map<string, UserProfile>, uid: string, me: string) {
  if (uid === me) return t("common.you");
  return profiles.get(uid)?.displayName.split(" ")[0] || t("common.someone");
}

/** "Split with everyone" · "Split 3 ways" · "Just Mint" */
export function splitLabel(t: T, split: SplitInput, crew: string[], profiles: Map<string, UserProfile>, me: string) {
  const who = sharers(split, crew);
  const everyone = !split.splitWith.length || crew.every((c) => who.includes(c));
  if (who.length === 1) return t("money.split.just", { name: who[0] === me ? t("common.youLower") : firstName(t, profiles, who[0], me) });
  return everyone ? t("money.split.withEveryone") : t("money.split.ways", { n: who.length });
}

const MENU_W = 208; // px, the payer menu

/**
 * Who paid one cost: their avatar as a small button, and a menu of the crew
 * under (or over) it. Picking someone saves straight away; there's no Done.
 * Used when adding a cost, on each logged cost, and on the Split costs sheet.
 */
export function PayerButton({
  value,
  crew,
  profiles,
  me,
  onChange,
  disabled = false,
  allowNone = false,
  heading,
}: {
  value: string; // "" = nobody yet
  crew: string[];
  profiles: Map<string, UserProfile>;
  me: string;
  onChange: (uid: string) => void;
  disabled?: boolean;
  allowNone?: boolean; // offer "Not sure yet" ("" = nobody); it's left out of the split until set
  heading?: string; // menu title; "Who paid?" by default
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  // Anyone already on this cost stays pickable, even if they've left the crew.
  const people = [...new Set([...crew, value])].filter(Boolean);
  const name = value ? firstName(t, profiles, value, me) : "";

  // The menu is portalled to <body> (the sheet's transform would trap a fixed
  // element), so place it from the button: below if it fits, else above.
  useLayoutEffect(() => {
    if (!open || !button.current) return;
    const r = button.current.getBoundingClientRect();
    const height = 44 * (people.length + (allowNone ? 1 : 0)) + 40;
    // Line up with the button's right edge, but never past either side of the screen
    const left = Math.min(Math.max(8, r.right - MENU_W), window.innerWidth - MENU_W - 8);
    setPos(window.innerHeight - r.bottom > height + 12 ? { left, top: r.bottom + 6 } : { left, bottom: window.innerHeight - r.top + 6 });
  }, [open, people.length, allowNone]);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e.type === "keydown" && (e as KeyboardEvent).key !== "Escape") return;
      if (e.type === "pointerdown" && (menu.current?.contains(e.target as Node) || button.current?.contains(e.target as Node))) return;
      setOpen(false);
    };
    const away = () => setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    window.addEventListener("resize", away);
    window.addEventListener("scroll", away, true);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
      window.removeEventListener("resize", away);
      window.removeEventListener("scroll", away, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={value ? t("money.paidByName", { name }) : t("money.whoPaid")}
        title={value ? t("money.paidByName", { name }) : t("money.whoPaid")}
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 shrink-0 items-center gap-0.5 rounded-full border border-sand-deep bg-paper pl-1 pr-1.5 transition-colors hover:border-forest-3 disabled:opacity-50"
      >
        {value ? (
          <Avatar profile={profiles.get(value) ?? { uid: value, displayName: "", photoURL: "" }} size={26} />
        ) : (
          <NoPayer size={26} />
        )}
        <ChevronDown size={13} strokeWidth={2.5} className="text-forest/50" />
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={menu}
            role="menu"
            style={{ position: "fixed", left: pos.left, top: pos.top, bottom: pos.bottom, width: MENU_W }}
            className="z-[80] overflow-hidden rounded-[12px] border border-sand bg-paper py-1 shadow-lift"
          >
            <p className="px-3 pb-1 pt-1.5 text-[12px] font-semibold text-muted">{heading ?? t("money.whoPaid")}</p>
            {people.map((uid) => (
              <button
                key={uid}
                type="button"
                role="menuitemradio"
                aria-checked={uid === value}
                className="flex min-h-11 w-full items-center gap-2.5 px-3 text-left transition-colors hover:bg-cream"
                onClick={() => {
                  setOpen(false);
                  if (uid !== value) onChange(uid);
                }}
              >
                <Avatar profile={profiles.get(uid) ?? { uid, displayName: "", photoURL: "" }} size={24} />
                <span className="min-w-0 flex-1 truncate text-[14px] text-ink">
                  {firstName(t, profiles, uid, me)}
                  {!crew.includes(uid) && <span className="ml-1.5 text-[12px] text-muted">{t("money.split.leftTrip")}</span>}
                </span>
                {uid === value && <Check size={15} strokeWidth={2.75} className="shrink-0 text-forest" />}
              </button>
            ))}
            {allowNone && (
              <button
                type="button"
                role="menuitemradio"
                aria-checked={!value}
                className="flex min-h-11 w-full items-center gap-2.5 border-t border-sand px-3 text-left transition-colors hover:bg-cream"
                onClick={() => {
                  setOpen(false);
                  if (value) onChange("");
                }}
              >
                <NoPayer size={24} />
                <span className="min-w-0 flex-1 truncate text-[14px] text-ink">{t("money.payer.notSure")}</span>
                {!value && <Check size={15} strokeWidth={2.75} className="shrink-0 text-forest" />}
              </button>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

/** The empty avatar for "nobody yet": same size and shape as a real one. */
function NoPayer({ size }: { size: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-full bg-sand text-forest/45" style={{ width: size, height: size }}>
      <UserRound size={Math.round(size * 0.55)} strokeWidth={2.25} />
    </span>
  );
}
