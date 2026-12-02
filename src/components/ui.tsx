"use client";

import type { ReactNode } from "react";
import { motion } from "motion/react";
import { Lock, Users, UserCheck } from "lucide-react";
import type { UserProfile, Visibility } from "@/lib/types";

export function Wordmark({ className = "", size = "text-2xl" }: { className?: string; size?: string }) {
  return (
    <span className={`font-display-wonk font-black ${size} leading-none tracking-tight text-forest ${className}`}>
      trawoo<span className="text-pink">!</span>
    </span>
  );
}

const AVATAR_TINTS = ["bg-pink-soft text-pink-deep", "bg-moss text-forest", "bg-butter text-forest", "bg-sky text-forest"];

function tint(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_TINTS[h % AVATAR_TINTS.length];
}

export function Avatar({
  profile,
  size = 36,
  ring = false,
  className = "",
}: {
  profile?: Pick<UserProfile, "uid" | "displayName" | "photoURL"> | null;
  size?: number;
  ring?: boolean;
  className?: string;
}) {
  const initial = (profile?.displayName || "?").trim().charAt(0).toUpperCase();
  const style = { width: size, height: size, fontSize: size * 0.42 };
  const ringCls = ring ? "ring-[2.5px] ring-paper" : "";
  if (profile?.photoURL) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={profile.photoURL}
        alt={profile.displayName}
        referrerPolicy="no-referrer"
        className={`shrink-0 rounded-full object-cover ${ringCls} ${className}`}
        style={style}
      />
    );
  }
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full font-bold ${tint(profile?.uid ?? "x")} ${ringCls} ${className}`}
      style={style}
      aria-label={profile?.displayName}
    >
      {profile ? initial : ""}
    </span>
  );
}

export function AvatarStack({
  ids,
  profiles,
  size = 28,
  max = 4,
}: {
  ids: string[];
  profiles: Map<string, UserProfile>;
  size?: number;
  max?: number;
}) {
  const shown = ids.slice(0, max);
  const extra = ids.length - shown.length;
  return (
    <div className="flex items-center">
      {shown.map((id, i) => (
        <span key={id} style={{ marginLeft: i ? -size * 0.32 : 0, zIndex: max - i }} className="relative">
          <Avatar profile={profiles.get(id) ?? { uid: id, displayName: "", photoURL: "" }} size={size} ring />
        </span>
      ))}
      {extra > 0 && (
        <span
          className="relative grid place-items-center rounded-full bg-forest text-[11px] font-bold text-cream ring-[2.5px] ring-paper"
          style={{ width: size, height: size, marginLeft: -size * 0.32 }}
        >
          +{extra}
        </span>
      )}
    </div>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-block h-5 w-5 animate-spin rounded-full border-[2.5px] border-current border-r-transparent ${className}`}
      aria-label="Loading"
    />
  );
}

export function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.15 }}
        className="flex flex-col items-center gap-4"
      >
        <Wordmark size="text-5xl" />
        <motion.span
          className="text-2xl"
          animate={{ y: [0, -6, 0], rotate: [0, 8, 0] }}
          transition={{ repeat: Infinity, duration: 1.4, ease: "easeInOut" }}
        >
          ✈️
        </motion.span>
      </motion.div>
    </div>
  );
}

export function EmptyState({
  emoji,
  title,
  body,
  action,
}: {
  emoji: string;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center rounded-3xl border-2 border-dashed border-sand-deep px-6 py-12 text-center"
    >
      <motion.div
        className="mb-4 text-5xl"
        animate={{ rotate: [0, -6, 6, 0] }}
        transition={{ repeat: Infinity, repeatDelay: 2.5, duration: 0.6 }}
      >
        {emoji}
      </motion.div>
      <h3 className="font-display text-2xl font-semibold text-forest">{title}</h3>
      {body && <p className="mt-1.5 max-w-xs text-[15px] text-muted">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </motion.div>
  );
}

export const VISIBILITY_META: Record<Visibility, { label: string; short: string; Icon: typeof Lock }> = {
  private: { label: "Only me", short: "Private", Icon: Lock },
  friends: { label: "All friends", short: "Friends", Icon: Users },
  selected: { label: "Pick friends", short: "Selected", Icon: UserCheck },
};

export function VisibilityTag({ v, members = 1 }: { v: Visibility; members?: number }) {
  const m = VISIBILITY_META[v];
  const label = v === "private" && members > 1 ? "Crew only" : m.short;
  return (
    <span className="tag bg-moss text-forest">
      <m.Icon size={12} strokeWidth={2.5} />
      {label}
    </span>
  );
}

const TILE_TINTS = ["bg-pink-soft", "bg-moss", "bg-butter", "bg-sky", "bg-sand"];

export function emojiTileTint(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 17 + c.charCodeAt(0)) >>> 0;
  return TILE_TINTS[h % TILE_TINTS.length];
}
