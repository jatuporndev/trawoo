"use client";

import Link from "next/link";
import { countdownLabel, formatRange, tripPhase } from "@/lib/dates";
import type { Trip, UserProfile } from "@/lib/types";
import { useT } from "@/lib/i18n";
import { Avatar, AvatarStack, VisibilityTag } from "./ui";

export function TripCard({
  trip,
  profiles,
  showOwner = false,
}: {
  trip: Trip;
  profiles: Map<string, UserProfile>;
  showOwner?: boolean;
}) {
  const { t } = useT();
  const phase = tripPhase(trip.startDate, trip.endDate);
  const owner = profiles.get(trip.ownerId);
  return (
    <Link href={`/trips/${trip.id}`} className="card flex items-start gap-3.5 p-3.5 transition-colors hover:bg-cream active:bg-cream">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-sand/60 text-[1.7rem] emoji">{trip.emoji}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 font-display text-[1.2rem] font-semibold leading-tight text-forest">{trip.name}</h3>
          <span
            className={`tag mt-0.5 shrink-0 ${
              phase === "now"
                ? "bg-pink text-white"
                : phase === "upcoming"
                  ? "bg-pink-soft text-pink-deep"
                  : "bg-sand text-forest/70"
            }`}
          >
            {countdownLabel(trip.startDate, trip.endDate)}
          </span>
        </div>
        <p className="mt-0.5 text-sm text-muted">
          {formatRange(trip.startDate, trip.endDate)} · {t(trip.placeCount === 1 ? "trip.placeCount_one" : "trip.placeCount_other", { n: trip.placeCount })}
        </p>
        <div className="mt-2 flex items-center gap-2">
          {showOwner && owner ? (
            <>
              <Avatar profile={owner} size={22} />
              <span className="truncate text-[13px] font-semibold text-forest">{owner.displayName.split(" ")[0]}</span>
            </>
          ) : (
            <>
              {trip.memberIds.length > 1 && <AvatarStack ids={trip.memberIds} profiles={profiles} size={22} max={3} />}
              <VisibilityTag v={trip.visibility} members={trip.memberIds.length} />
            </>
          )}
        </div>
      </div>
    </Link>
  );
}

export function TripCardSkeleton() {
  return (
    <div className="card flex gap-3.5 p-3.5">
      <div className="skeleton h-12 w-12 shrink-0 !rounded-xl" />
      <div className="flex flex-1 flex-col gap-2 py-0.5">
        <div className="skeleton h-5 w-2/3" />
        <div className="skeleton h-4 w-1/2" />
        <div className="skeleton h-5 w-20" />
      </div>
    </div>
  );
}
