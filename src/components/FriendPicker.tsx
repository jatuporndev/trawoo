"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { Check } from "lucide-react";
import { useProfiles } from "@/lib/hooks";
import { Avatar } from "./ui";
import { useT } from "@/lib/i18n";

export function FriendPicker({
  friendIds,
  selected,
  onToggle,
  disabledIds = [],
  disabledNote = "",
}: {
  friendIds: string[];
  selected: string[];
  onToggle: (id: string) => void;
  disabledIds?: string[];
  disabledNote?: string;
}) {
  const profiles = useProfiles(friendIds);
  const { t } = useT();

  if (!friendIds.length) {
    return (
      <div className="rounded-2xl bg-paper p-4 text-sm text-muted shadow-[inset_0_0_0_1px_var(--color-sand)]">
        {t("social.picker.none")}{" "}
        <Link href="/friends" className="font-semibold text-pink underline-offset-2 hover:underline">
          {t("social.picker.addSome")}
        </Link>
      </div>
    );
  }

  const sorted = [...friendIds].sort((a, b) =>
    (profiles.get(a)?.displayName ?? "").localeCompare(profiles.get(b)?.displayName ?? ""),
  );

  return (
    <div className="flex max-h-64 flex-col gap-1 overflow-y-auto rounded-2xl bg-paper p-1.5 shadow-[inset_0_0_0_1px_var(--color-sand)]">
      {sorted.map((id) => {
        const p = profiles.get(id);
        const on = selected.includes(id);
        const disabled = disabledIds.includes(id);
        return (
          <button
            key={id}
            type="button"
            disabled={disabled}
            onClick={() => onToggle(id)}
            className={`flex items-center gap-3 rounded-xl px-2.5 py-2 text-left transition ${
              on ? "bg-moss" : "hover:bg-cream"
            } disabled:opacity-50`}
          >
            <Avatar profile={p ?? { uid: id, displayName: "", photoURL: "" }} size={34} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold text-ink">{p?.displayName ?? "…"}</span>
              <span className="block truncate text-xs text-muted">
                {disabled ? disabledNote : p ? `@${p.handle}` : ""}
              </span>
            </span>
            <motion.span
              animate={{ scale: on ? 1 : 0.85 }}
              className={`grid h-6 w-6 place-items-center rounded-full transition-colors ${
                on ? "bg-pink text-white" : "shadow-[inset_0_0_0_1.5px_var(--color-sand-deep)]"
              }`}
            >
              {on && <Check size={14} strokeWidth={3} />}
            </motion.span>
          </button>
        );
      })}
    </div>
  );
}
