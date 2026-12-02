"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { MapPin } from "lucide-react";
import { countdownLabel, formatRange, tripPhase } from "@/lib/dates";
import type { Trip, UserProfile } from "@/lib/types";
import { Avatar, AvatarStack, emojiTileTint, VisibilityTag } from "./ui";

export function TripCard({
  trip,
  profiles,
  showOwner = false,
  index = 0,
}: {
  trip: Trip;
  profiles: Map<string, UserProfile>;
  showOwner?: boolean;
  index?: number;
}) {
  const phase = tripPhase(trip.startDate, trip.endDate);
  const owner = profiles.get(trip.ownerId);
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ type: "spring", stiffness: 380, damping: 32, delay: Math.min(index * 0.04, 0.3) }}
    >
      <Link
        href={`/trips/${trip.id}`}
        className="hover-wiggle group card flex h-full flex-col gap-4 p-4 transition-all duration-300 hover:-translate-y-1 hover:shadow-soft sm:p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <span
            className={`wiggle-target grid h-16 w-16 place-items-center rounded-[1.35rem] text-[2.2rem] ${emojiTileTint(trip.id)}`}
          >
            {trip.emoji}
          </span>
          <span
            className={`tag ${
              phase === "now"
                ? "bg-pink text-white"
                : phase === "upcoming"
                  ? "bg-pink-soft text-pink-deep"
                  : "bg-sand text-forest/70"
            }`}
          >
            {phase === "now" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />}
            {countdownLabel(trip.startDate, trip.endDate)}
          </span>
        </div>
        <div className="min-w-0">
          <h3 className="line-clamp-2 font-display text-[1.45rem] font-semibold leading-[1.1] text-forest">{trip.name}</h3>
          <p className="mt-1.5 text-sm text-muted">{formatRange(trip.startDate, trip.endDate)}</p>
        </div>
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-dashed border-sand-deep pt-3.5">
          {showOwner && owner ? (
            <span className="flex min-w-0 items-center gap-2">
              <Avatar profile={owner} size={24} />
              <span className="truncate text-[13px] font-semibold text-forest">{owner.displayName.split(" ")[0]}</span>
            </span>
          ) : (
            <span className="flex items-center gap-2">
              {trip.memberIds.length > 1 && <AvatarStack ids={trip.memberIds} profiles={profiles} size={24} max={3} />}
              <VisibilityTag v={trip.visibility} members={trip.memberIds.length} />
            </span>
          )}
          <span className="flex shrink-0 items-center gap-1 text-[13px] font-semibold text-forest-3">
            <MapPin size={14} /> {trip.placeCount}
          </span>
        </div>
      </Link>
    </motion.div>
  );
}

export function TripCardSkeleton() {
  return (
    <div className="card flex flex-col gap-4 p-5">
      <div className="skeleton h-16 w-16 !rounded-[1.35rem]" />
      <div className="skeleton h-6 w-3/4" />
      <div className="skeleton h-4 w-1/3" />
      <div className="skeleton mt-2 h-6 w-full" />
    </div>
  );
}
