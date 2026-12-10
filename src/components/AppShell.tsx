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
import { useT, type MsgKey } from "@/lib/i18n";

const CreateTripContext = createContext<() => void>(() => {});
export const useCreateTrip = () => useContext(CreateTripContext);

const NAV: { href: string; label: MsgKey; Icon: typeof Compass }[] = [
  { href: "/", label: "social.nav.trips", Icon: Compass },
  { href: "/friends", label: "social.nav.friends", Icon: Users },
  { href: "/profile", label: "social.nav.you", Icon: UserRound },
];

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" || path.startsWith("/trips") : path.startsWith(href);
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, profile, loading } = useAuth();
  const { incoming } = useSocial();
  const path = usePathname();
  const [creating, setCreating] = useState(false);
  const { t } = useT();

  if (loading) return <Splash />;
  if (!user) return <Landing />;

  const badge = incoming.length;

  return (
    <CreateTripContext.Provider value={() => setCreating(true)}>
      <div className="min-h-dvh md:grid md:grid-cols-[15.5rem_1fr] lg:grid-cols-[17rem_1fr] print:block">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-dvh flex-col border-r border-sand px-5 py-7 md:flex print:!hidden">
          <Link href="/" className="mb-10 px-2">
            <Wordmark size="text-[2.1rem]" />
          </Link>
          <button className="btn btn-pink mb-6 w-full" onClick={() => setCreating(true)}>
            <Plus size={18} strokeWidth={2.75} /> {t("social.nav.newTrip")}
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
                  <span className="relative">{t(label)}</span>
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
        {!path.startsWith("/trips") && (
          <header className="px-5 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] md:hidden print:hidden">
            <Link href="/">
              <Wordmark size="text-[1.6rem]" />
            </Link>
          </header>
        )}

        <main className="min-w-0 pb-24 md:pb-16">{children}</main>
      </div>

      {/* Mobile tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-sand bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm md:hidden print:hidden">
        <div className="mx-auto grid h-16 max-w-md grid-cols-4">
          {NAV.slice(0, 2).map((n) => (
            <TabLink key={n.href} {...n} on={isActive(path, n.href)} badge={n.href === "/friends" ? badge : 0} />
          ))}
          <button
            onClick={() => setCreating(true)}
            className="flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-forest active:opacity-70"
          >
            <span className="grid h-7 w-10 place-items-center rounded-lg bg-pink text-white">
              <Plus size={18} strokeWidth={2.75} />
            </span>
            {t("social.nav.new")}
          </button>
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
  label: MsgKey;
  Icon: typeof Compass;
  on: boolean;
  badge: number;
}) {
  const { t } = useT();
  return (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold active:opacity-70 ${
        on ? "text-forest" : "text-forest/45"
      }`}
    >
      <span className="relative grid h-7 place-items-center">
        <Icon size={22} strokeWidth={on ? 2.4 : 2} />
        {badge > 0 && <span className="absolute -right-1.5 top-0 h-2.5 w-2.5 rounded-full bg-pink ring-2 ring-paper" />}
      </span>
      {t(label)}
    </Link>
  );
}
