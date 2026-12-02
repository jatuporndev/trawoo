"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { Compass, Plus, UserRound, Users } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useSocial } from "@/lib/social";
import { Avatar, Splash, Wordmark } from "./ui";
import { TripEditor } from "./TripEditor";
import { Landing } from "./Landing";

const CreateTripContext = createContext<() => void>(() => {});
export const useCreateTrip = () => useContext(CreateTripContext);

const NAV = [
  { href: "/", label: "Trips", Icon: Compass },
  { href: "/friends", label: "Friends", Icon: Users },
  { href: "/profile", label: "You", Icon: UserRound },
];

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" || path.startsWith("/trips") : path.startsWith(href);
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, profile, loading } = useAuth();
  const { incoming } = useSocial();
  const path = usePathname();
  const [creating, setCreating] = useState(false);

  if (loading) return <Splash />;
  if (!user) return <Landing />;

  const badge = incoming.length;

  return (
    <CreateTripContext.Provider value={() => setCreating(true)}>
      <div className="min-h-dvh md:grid md:grid-cols-[15.5rem_1fr] lg:grid-cols-[17rem_1fr]">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-dvh flex-col border-r border-sand px-5 py-7 md:flex">
          <Link href="/" className="mb-10 px-2">
            <Wordmark size="text-[2.1rem]" />
          </Link>
          <button className="btn btn-pink mb-6 w-full" onClick={() => setCreating(true)}>
            <Plus size={18} strokeWidth={2.75} /> New trip
          </button>
          <nav className="flex flex-col gap-1">
            {NAV.map(({ href, label, Icon }) => {
              const on = isActive(path, href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={`relative flex items-center gap-3 rounded-2xl px-3.5 py-3 text-[15px] font-semibold transition-colors ${
                    on ? "text-cream" : "text-forest hover:bg-sand/70"
                  }`}
                >
                  {on && (
                    <motion.span
                      layoutId="side-pill"
                      className="absolute inset-0 rounded-2xl bg-forest"
                      transition={{ type: "spring", stiffness: 500, damping: 38 }}
                    />
                  )}
                  <Icon size={19} className="relative" />
                  <span className="relative">{label}</span>
                  {href === "/friends" && badge > 0 && (
                    <span className="relative ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-pink px-1.5 text-[11px] font-bold text-white">
                      {badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
          <div className="mt-auto flex items-center gap-3 rounded-2xl px-2 py-2">
            <Avatar profile={profile} size={38} />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-ink">{profile?.displayName}</div>
              <div className="truncate text-xs text-muted">@{profile?.handle}</div>
            </div>
          </div>
        </aside>

        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between bg-cream/85 px-5 pb-2.5 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-md md:hidden">
          <Link href="/">
            <Wordmark size="text-[1.75rem]" />
          </Link>
          <Link href="/profile" aria-label="Profile">
            <Avatar profile={profile} size={34} />
          </Link>
        </header>

        <main className="min-w-0 pb-32 md:pb-16">{children}</main>
      </div>

      {/* Mobile tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 md:hidden">
        <div className="mx-auto mb-[max(0.75rem,env(safe-area-inset-bottom))] flex w-[calc(100%-2rem)] max-w-sm items-center justify-between rounded-full bg-forest p-1.5 shadow-lift">
          {NAV.slice(0, 2).map((n) => (
            <TabLink key={n.href} {...n} on={isActive(path, n.href)} badge={n.href === "/friends" ? badge : 0} />
          ))}
          <motion.button
            whileTap={{ scale: 0.88 }}
            onClick={() => setCreating(true)}
            className="mx-1 grid h-12 w-12 shrink-0 place-items-center rounded-full bg-pink text-white shadow-[0_6px_18px_-6px_rgba(255,46,126,0.9)]"
            aria-label="New trip"
          >
            <Plus size={24} strokeWidth={2.75} />
          </motion.button>
          <TabLink {...NAV[2]} on={isActive(path, NAV[2].href)} badge={0} />
        </div>
      </nav>

      <TripEditor open={creating} onClose={() => setCreating(false)} />
    </CreateTripContext.Provider>
  );
}

function TabLink({
  href,
  label,
  Icon,
  on,
  badge,
}: {
  href: string;
  label: string;
  Icon: typeof Compass;
  on: boolean;
  badge: number;
}) {
  return (
    <Link
      href={href}
      className={`relative flex h-12 flex-1 items-center justify-center gap-1.5 rounded-full text-[13px] font-semibold transition-colors ${
        on ? "text-forest" : "text-cream/75"
      }`}
    >
      {on && (
        <motion.span
          layoutId="tab-pill"
          className="absolute inset-0 rounded-full bg-cream"
          transition={{ type: "spring", stiffness: 500, damping: 38 }}
        />
      )}
      <Icon size={18} className="relative" />
      <span className="relative">{label}</span>
      {badge > 0 && (
        <span className="absolute right-3 top-2 h-2.5 w-2.5 rounded-full bg-pink ring-2 ring-forest" />
      )}
    </Link>
  );
}
