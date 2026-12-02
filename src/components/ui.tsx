"use client";

import type { ReactNode } from "react";
import { Lock, Users, UserCheck } from "lucide-react";
import type { UserProfile, Visibility } from "@/lib/types";

export function Wordmark({ className = "", size = "text-2xl" }: { className?: string; size?: string }) {
  return (
    <span className={`font-display font-bold ${size} leading-none tracking-[-0.03em] text-forest ${className}`}>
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
      <Wordmark size="text-5xl" />
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-10 text-center">
      <h3 className="font-display text-xl font-semibold text-forest">{title}</h3>
      {body && <p className="mt-1.5 max-w-xs text-[15px] text-muted">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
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

/** Google Maps pin in its brand colours. Used only on links that open Google Maps. */
export function GoogleMapsIcon({ size = 18, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size * 0.7} height={size} viewBox="0 0 92.3 132.3" className={className} aria-hidden>
      <path fill="#1a73e8" d="M60.2 2.2C55.8.8 51 0 46.1 0 32 0 19.3 6.4 10.8 16.5l21.8 18.3L60.2 2.2z" />
      <path fill="#ea4335" d="M10.8 16.5C4.1 24.5 0 34.9 0 46.1c0 8.7 1.7 15.7 4.6 22l28-33.3-21.8-18.3z" />
      <path fill="#4285f4" d="M46.2 28.5c9.8 0 17.7 7.9 17.7 17.7 0 4.3-1.6 8.3-4.2 11.4 0 0 13.9-16.6 27.5-32.7-5.6-10.8-15.3-19-27-22.7L32.6 34.8c3.3-3.8 8.1-6.3 13.6-6.3" />
      <path fill="#fbbc04" d="M46.2 63.8c-9.8 0-17.7-7.9-17.7-17.7 0-4.3 1.5-8.3 4.1-11.3l-28 33.3c4.8 10.6 12.8 19.2 21 29.9l34.1-40.5c-3.3 3.9-8.1 6.3-13.5 6.3" />
      <path fill="#34a853" d="M59.1 109.2c15.4-24.1 33.3-35 33.3-63 0-7.7-1.9-14.9-5.2-21.3L25.6 98c2.6 3.4 5.3 7.3 7.9 11.3 9.4 14.5 6.8 23.1 12.8 23.1s3.4-8.7 12.8-23.2" />
    </svg>
  );
}
