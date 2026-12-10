"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useSocial } from "@/lib/social";
import { useProfiles } from "@/lib/hooks";
import { cachedFriendTrips, fetchFriendTrips } from "@/lib/db";
import { tripPhase, type TripPhase } from "@/lib/dates";
import type { Trip } from "@/lib/types";
import { TripCard, TripCardSkeleton } from "./TripCard";
import { EmptyState } from "./ui";
import { useCreateTrip } from "./AppShell";
import { useT, type MsgKey } from "@/lib/i18n";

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

export function HomeScreen() {
  const { user } = useAuth();
  const { myTrips, friendIds, ready } = useSocial();
  const createTrip = useCreateTrip();
  const { t } = useT();
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [friendTrips, setFriendTrips] = useState<Trip[] | null>(() =>
    user ? cachedFriendTrips(friendIds, user.uid) : null,
  );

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

  // Everything I can see: my own / crew trips first, then trips shared with me.
  const source = useMemo(() => {
    const map = new Map<string, Trip>();
    myTrips.forEach((t) => map.set(t.id, t));
    friendTrips?.forEach((t) => !map.has(t.id) && map.set(t.id, t));
    return [...map.values()];
  }, [myTrips, friendTrips]);
  const loading = !ready.trips && !source.length;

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

  return (
    <div className="mx-auto max-w-6xl px-5 pt-2 md:px-10 md:pt-10">
      {/* Tabs + search */}
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="relative self-start pb-1.5 font-display text-2xl font-semibold text-forest">
          {t("trip.home.title")}
          <span className="absolute left-0 -bottom-0.5 h-[3px] w-full rounded-full bg-pink" />
        </h1>
        {(source.length > 4 || q) && (
        <div className="relative sm:w-72">
          <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input
            className="field !py-2.5 !pl-11 !pr-10"
            placeholder={t("trip.home.search")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {q && (
            <button className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center text-muted" onClick={() => setQ("")} aria-label={t("trip.clear")}>
              <X size={17} />
            </button>
          )}
        </div>
        )}
      </div>

      <div className="scrollbar-none -mx-5 mb-4 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0">
        {(
          [
            ["all", "trip.home.all"],
            ["upcoming", "trip.home.upcoming"],
            ["undated", "trip.home.someday"],
            ["past", "trip.home.past"],
          ] as [Filter, MsgKey][]
        ).map(([f, label]) => (
          <button key={f} className="chip" data-active={filter === f} onClick={() => setFilter(f)}>
            {t(label)}
            <span className={filter === f ? "text-cream/60" : "text-muted"}>{counts[f]}</span>
          </button>
        ))}
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <TripCardSkeleton key={i} />
          ))}
        </div>
      ) : shown.length ? (
        <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {shown.map((t) => (
            <TripCard key={t.id} trip={t} profiles={profiles} showOwner={!user || !t.memberIds.includes(user.uid)} />
          ))}
        </div>
      ) : q || filter !== "all" ? (
        <EmptyState title={t("trip.home.noMatch")} body={t("trip.home.noMatchBody")} />
      ) : (
        <EmptyState
          title={t("trip.home.empty")}
          action={
            <button className="btn btn-pink" onClick={createTrip}>
              {t("trip.home.plan")}
            </button>
          }
        />
      )}
    </div>
  );
}
