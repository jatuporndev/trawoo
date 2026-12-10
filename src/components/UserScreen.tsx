"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { useSocial } from "@/lib/social";
import { fetchUserTrips, getProfile } from "@/lib/db";
import { useProfiles } from "@/lib/hooks";
import type { Trip, UserProfile } from "@/lib/types";
import { Avatar, EmptyState } from "./ui";
import { FriendButton, useFriendStatus } from "./FriendButton";
import { TripCard, TripCardSkeleton } from "./TripCard";
import { useT } from "@/lib/i18n";

export function UserScreen({ uid }: { uid: string }) {
  const { user } = useAuth();
  const { myTrips } = useSocial();
  const [profile, setProfile] = useState<UserProfile | null | undefined>(undefined);
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const status = useFriendStatus(uid);
  const { t } = useT();

  useEffect(() => {
    getProfile(uid).then(setProfile).catch(() => setProfile(null));
  }, [uid]);

  useEffect(() => {
    if (!user) return;
    if (uid === user.uid) {
      setTrips(myTrips.filter((x) => x.ownerId === uid));
      return;
    }
    setTrips(null);
    fetchUserTrips(uid, user.uid).then((shared) => {
      // plus trips you plan together
      const together = myTrips.filter((x) => x.memberIds.includes(uid));
      const map = new Map([...shared, ...together].map((x) => [x.id, x]));
      setTrips([...map.values()].sort((a, b) => (b.startDate || "0").localeCompare(a.startDate || "0")));
    });
  }, [uid, user, status, myTrips]);

  const profiles = useProfiles((trips ?? []).flatMap((x) => x.memberIds));

  if (profile === undefined)
    return (
      <div className="mx-auto max-w-4xl px-5 pt-10 md:px-10">
        <div className="skeleton h-16 w-16 !rounded-full" />
        <div className="skeleton mt-5 h-9 w-56" />
      </div>
    );

  if (profile === null)
    return (
      <div className="mx-auto max-w-lg px-5 pt-16">
        <EmptyState title={t("social.user.noOne")} body={t("social.user.notExist")} action={<Link href="/friends" className="btn btn-forest">{t("social.user.findFriends")}</Link>} />
      </div>
    );

  const first = profile.displayName.split(" ")[0];

  return (
    <div className="mx-auto max-w-5xl px-5 pt-4 md:px-10 md:pt-10">
      <header className="mb-8 flex flex-wrap items-center gap-x-4 gap-y-4">
        <Avatar profile={profile} size={64} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-[1.75rem] font-semibold leading-tight text-forest md:text-4xl">{profile.displayName}</h1>
          <p className="text-muted">@{profile.handle}</p>
        </div>
        <FriendButton uid={uid} name={profile.displayName} size="md" />
      </header>

      {status === "incoming" && (
        <div className="mb-8 rounded-2xl bg-pink-soft px-4 py-3 text-sm font-semibold text-pink-deep">
          {t("social.user.sentYouRequest", { name: first })}
        </div>
      )}

      <h2 className="mb-3 font-display text-xl font-semibold text-forest">
        {status === "me" ? t("social.user.yourTrips") : t("social.user.theirTrips", { name: first })}
      </h2>
      {trips === null ? (
        <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          <TripCardSkeleton />
          <TripCardSkeleton />
        </div>
      ) : trips.length ? (
        <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {trips.map((trip) => (
            <TripCard key={trip.id} trip={trip} profiles={profiles} />
          ))}
        </div>
      ) : (
        <EmptyState
          title={status === "friend" || status === "me" ? t("social.user.noShared") : t("social.user.friendsOnly")}
          body={status === "friend" || status === "me" ? undefined : t("social.user.becomeFriends", { name: first })}
        />
      )}
    </div>
  );
}
