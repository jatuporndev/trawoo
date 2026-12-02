"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { useAuth } from "@/lib/auth";
import { useSocial } from "@/lib/social";
import { fetchUserTrips, getProfile } from "@/lib/db";
import { useProfiles } from "@/lib/hooks";
import type { Trip, UserProfile } from "@/lib/types";
import { Avatar, EmptyState } from "./ui";
import { FriendButton, useFriendStatus } from "./FriendButton";
import { TripCard, TripCardSkeleton } from "./TripCard";

export function UserScreen({ uid }: { uid: string }) {
  const { user } = useAuth();
  const { myTrips } = useSocial();
  const [profile, setProfile] = useState<UserProfile | null | undefined>(undefined);
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const status = useFriendStatus(uid);

  useEffect(() => {
    getProfile(uid).then(setProfile).catch(() => setProfile(null));
  }, [uid]);

  useEffect(() => {
    if (!user) return;
    if (uid === user.uid) {
      setTrips(myTrips.filter((t) => t.ownerId === uid));
      return;
    }
    setTrips(null);
    fetchUserTrips(uid, user.uid).then((shared) => {
      // plus trips you plan together
      const together = myTrips.filter((t) => t.memberIds.includes(uid));
      const map = new Map([...shared, ...together].map((t) => [t.id, t]));
      setTrips([...map.values()].sort((a, b) => (b.startDate || "0").localeCompare(a.startDate || "0")));
    });
  }, [uid, user, status, myTrips]);

  const profiles = useProfiles((trips ?? []).flatMap((t) => t.memberIds));

  if (profile === undefined)
    return (
      <div className="mx-auto max-w-4xl px-5 pt-10 md:px-10">
        <div className="skeleton h-24 w-24 !rounded-full" />
        <div className="skeleton mt-5 h-9 w-56" />
      </div>
    );

  if (profile === null)
    return (
      <div className="mx-auto max-w-lg px-5 pt-16">
        <EmptyState emoji="🫥" title="No one here" body="This profile doesn't exist." action={<Link href="/friends" className="btn btn-forest">Find friends</Link>} />
      </div>
    );

  const first = profile.displayName.split(" ")[0];

  return (
    <div className="mx-auto max-w-5xl px-5 pt-4 md:px-10 md:pt-10">
      <motion.header initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-10 flex flex-col items-start gap-5 sm:flex-row sm:items-center">
        <Avatar profile={profile} size={96} />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-4xl font-semibold leading-tight text-forest md:text-5xl">{profile.displayName}</h1>
          <p className="text-muted">@{profile.handle}</p>
        </div>
        <FriendButton uid={uid} name={profile.displayName} size="md" />
      </motion.header>

      {status === "incoming" && (
        <div className="mb-8 rounded-2xl bg-pink-soft px-4 py-3 text-sm font-semibold text-pink-deep">
          {first} wants to be friends 💌
        </div>
      )}

      <h2 className="mb-4 font-display text-2xl font-semibold text-forest">
        {status === "me" ? "Your trips" : `${first}’s trips`}
      </h2>
      {trips === null ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <TripCardSkeleton />
          <TripCardSkeleton />
        </div>
      ) : trips.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {trips.map((t, i) => (
            <TripCard key={t.id} trip={t} profiles={profiles} index={i} />
          ))}
        </div>
      ) : (
        <EmptyState
          emoji={status === "friend" || status === "me" ? "🌙" : "🔒"}
          title={status === "friend" || status === "me" ? "No shared trips yet" : "Trips are for friends"}
          body={status === "friend" || status === "me" ? undefined : `Become friends to see what ${first} is planning.`}
        />
      )}
    </div>
  );
}
