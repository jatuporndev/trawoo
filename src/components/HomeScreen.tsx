"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, Search, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useSocial } from "@/lib/social";
import { useProfiles } from "@/lib/hooks";
import { fetchFriendTrips } from "@/lib/db";
import { countdownLabel, formatRange, tripLength, tripPhase, type TripPhase } from "@/lib/dates";
import type { Trip } from "@/lib/types";
import { TripCard, TripCardSkeleton } from "./TripCard";
import { AvatarStack, EmptyState } from "./ui";
import { useCreateTrip } from "./AppShell";

type Tab = "mine" | "friends";
type Filter = "all" | "upcoming" | "past" | "undated";

const PHASE_RANK: Record<TripPhase, number> = { now: 0, upcoming: 1, undated: 2, past: 3 };

function sortTrips(list: Trip[]) {
  return [...list].sort((a, b) => {
    const pa = tripPhase(a.startDate, a.endDate);
    const pb = tripPhase(b.startDate, b.endDate);
    if (pa !== pb) return PHASE_RANK[pa] - PHASE_RANK[pb];
    if (pa === "upcoming") return a.startDate.localeCompare(b.startDate);
    if (pa === "past") return b.startDate.localeCompare(a.startDate);
    return (b.updatedAt?.toMillis() ?? Date.now()) - (a.updatedAt?.toMillis() ?? Date.now());
  });
}

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "Still up";
  if (h < 12) return "Morning";
  if (h < 18) return "Hey";
  return "Evening";
}

export function HomeScreen() {
  const { user, profile } = useAuth();
  const { myTrips, friendIds, ready } = useSocial();
  const createTrip = useCreateTrip();
  const [tab, setTab] = useState<Tab>("mine");
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [friendTrips, setFriendTrips] = useState<Trip[] | null>(null);

  const friendKey = friendIds.join(",");
  useEffect(() => {
    if (!user || !ready.friends) return;
    let alive = true;
    fetchFriendTrips(friendIds, user.uid).then((t) => alive && setFriendTrips(t));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, friendKey, ready.friends]);

  const source = tab === "mine" ? myTrips : (friendTrips ?? []);
  const loading = tab === "mine" ? !ready.trips : friendTrips === null;

  const people = useMemo(
    () => [...new Set(source.flatMap((t) => [t.ownerId, ...t.memberIds]))],
    [source],
  );
  const profiles = useProfiles(people);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return sortTrips(
      source.filter((t) => {
        const p = tripPhase(t.startDate, t.endDate);
        if (filter === "upcoming" && !(p === "upcoming" || p === "now")) return false;
        if (filter === "past" && p !== "past") return false;
        if (filter === "undated" && p !== "undated") return false;
        if (!s) return true;
        const owner = profiles.get(t.ownerId)?.displayName.toLowerCase() ?? "";
        return t.name.toLowerCase().includes(s) || t.description.toLowerCase().includes(s) || owner.includes(s);
      }),
    );
  }, [source, filter, q, profiles]);

  const nextUp = useMemo(
    () => sortTrips(myTrips).find((t) => ["now", "upcoming"].includes(tripPhase(t.startDate, t.endDate))),
    [myTrips],
  );
  const nextUpProfiles = useProfiles(nextUp?.memberIds ?? []);

  const counts = useMemo(() => {
    const c = { all: source.length, upcoming: 0, past: 0, undated: 0 };
    source.forEach((t) => {
      const p = tripPhase(t.startDate, t.endDate);
      if (p === "upcoming" || p === "now") c.upcoming++;
      else if (p === "past") c.past++;
      else c.undated++;
    });
    return c;
  }, [source]);

  const firstName = profile?.displayName.split(" ")[0] ?? "";

  return (
    <div className="mx-auto max-w-6xl px-5 pt-4 md:px-10 md:pt-10">
      {/* Greeting */}
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-7">
        <p className="text-[15px] font-semibold text-forest-3">
          {greeting()}, {firstName} ✌️
        </p>
        <h1 className="mt-1 font-display text-[2.6rem] font-semibold leading-[1] text-forest md:text-6xl">
          Where to <span className="font-display-wonk font-medium text-pink">next?</span>
        </h1>
      </motion.div>

      {/* Next up hero */}
      {nextUp && tab === "mine" && !q && filter === "all" && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
          <Link
            href={`/trips/${nextUp.id}`}
            className="group relative mb-8 flex items-center gap-5 overflow-hidden rounded-[2rem] bg-forest p-5 text-cream shadow-soft transition-transform duration-300 hover:-translate-y-0.5 sm:p-7"
          >
            <span className="pointer-events-none absolute -right-6 -top-10 select-none text-[11rem] leading-none opacity-[0.13] transition-transform duration-500 group-hover:rotate-12 group-hover:scale-110">
              {nextUp.emoji}
            </span>
            <span className="grid h-20 w-20 shrink-0 place-items-center rounded-[1.6rem] bg-cream/10 text-[2.8rem] sm:h-24 sm:w-24 sm:text-[3.4rem]">
              {nextUp.emoji}
            </span>
            <div className="relative min-w-0 flex-1">
              <span className="tag mb-2 bg-pink text-white">
                {tripPhase(nextUp.startDate, nextUp.endDate) === "now" ? "Happening now · " : "Next up · "}
                {countdownLabel(nextUp.startDate, nextUp.endDate)}
              </span>
              <h2 className="truncate font-display text-[1.75rem] font-semibold leading-tight sm:text-4xl">{nextUp.name}</h2>
              <p className="mt-1 text-sm text-cream/70">
                {formatRange(nextUp.startDate, nextUp.endDate)} · {tripLength(nextUp.startDate, nextUp.endDate)} days ·{" "}
                {nextUp.placeCount} places
              </p>
            </div>
            <div className="relative hidden flex-col items-end gap-3 sm:flex">
              <AvatarStack ids={nextUp.memberIds} profiles={nextUpProfiles} size={32} />
              <span className="grid h-11 w-11 place-items-center rounded-full bg-cream text-forest transition-transform group-hover:rotate-45">
                <ArrowUpRight size={20} />
              </span>
            </div>
          </Link>
        </motion.div>
      )}

      {/* Tabs + search */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-6">
          {(["mine", "friends"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`relative pb-1.5 font-display text-2xl font-semibold transition-colors ${
                tab === t ? "text-forest" : "text-forest/35 hover:text-forest/60"
              }`}
            >
              {t === "mine" ? "My trips" : "Friends’"}
              {tab === t && (
                <motion.span layoutId="home-tab" className="absolute inset-x-0 -bottom-0.5 h-[3px] rounded-full bg-pink" />
              )}
            </button>
          ))}
        </div>
        <div className="relative sm:w-72">
          <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input
            className="field !rounded-full !py-2.5 !pl-11 !pr-10 text-[15px]"
            placeholder={tab === "mine" ? "Search trips" : "Search trips or friends"}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {q && (
            <button className="absolute right-3 top-1/2 -translate-y-1/2 text-muted" onClick={() => setQ("")} aria-label="Clear">
              <X size={17} />
            </button>
          )}
        </div>
      </div>

      <div className="scrollbar-none -mx-5 mb-6 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0">
        {(
          [
            ["all", "All"],
            ["upcoming", "Upcoming"],
            ["undated", "Someday"],
            ["past", "Past"],
          ] as [Filter, string][]
        ).map(([f, label]) => (
          <button key={f} className="chip" data-active={filter === f} onClick={() => setFilter(f)}>
            {label}
            <span className={filter === f ? "text-cream/60" : "text-muted"}>{counts[f]}</span>
          </button>
        ))}
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <TripCardSkeleton key={i} />
          ))}
        </div>
      ) : shown.length ? (
        <motion.div layout className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence mode="popLayout">
            {shown.map((t, i) => (
              <TripCard key={t.id} trip={t} profiles={profiles} showOwner={tab === "friends"} index={i} />
            ))}
          </AnimatePresence>
        </motion.div>
      ) : q || filter !== "all" ? (
        <EmptyState emoji="🔍" title="Nothing here" body="Try another search or filter." />
      ) : tab === "mine" ? (
        <EmptyState
          emoji="🧳"
          title="No trips yet"
          body="Start one — even if it’s just a dream."
          action={
            <button className="btn btn-pink" onClick={createTrip}>
              Plan a trip
            </button>
          }
        />
      ) : friendIds.length === 0 ? (
        <EmptyState
          emoji="👯"
          title="Travel’s better together"
          body="Add friends to see where they’re headed."
          action={
            <Link href="/friends" className="btn btn-forest">
              Find friends
            </Link>
          }
        />
      ) : (
        <EmptyState emoji="🌙" title="All quiet" body="Your friends haven’t shared any trips yet." />
      )}
    </div>
  );
}
