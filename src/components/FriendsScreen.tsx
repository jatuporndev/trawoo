"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, Search, Share2, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useSocial } from "@/lib/social";
import { useProfiles } from "@/lib/hooks";
import { acceptFriendRequest, removeFriendRequest, searchUsers, unfriend } from "@/lib/db";
import type { UserProfile } from "@/lib/types";
import { Avatar, EmptyState, Spinner } from "./ui";
import { FriendButton } from "./FriendButton";
import { ConfirmSheet } from "./Sheet";
import { useToast } from "./Toast";

export function FriendsScreen() {
  const { user, profile } = useAuth();
  const { friendIds, incoming, outgoing, ready } = useSocial();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<UserProfile[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [removing, setRemoving] = useState<UserProfile | null>(null);

  const ids = useMemo(
    () => [...friendIds, ...incoming.map((r) => r.from), ...outgoing.map((r) => r.to)],
    [friendIds, incoming, outgoing],
  );
  const profiles = useProfiles(ids);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2 || !user) {
      setResults(null);
      return;
    }
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        setResults(await searchUsers(term, user.uid));
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [q, user]);

  const inviteUrl = typeof window !== "undefined" && user ? `${window.location.origin}/u/${user.uid}` : "";

  const shareInvite = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Plan trips with me on trawoo!", url: inviteUrl });
        return;
      } catch {
        /* copy instead */
      }
    }
    await navigator.clipboard.writeText(inviteUrl);
    toast({ text: "Invite link copied", emoji: "🔗" });
  };

  const sortedFriends = [...friendIds].sort((a, b) =>
    (profiles.get(a)?.displayName ?? "").localeCompare(profiles.get(b)?.displayName ?? ""),
  );

  return (
    <div className="mx-auto max-w-3xl px-5 pt-4 md:px-10 md:pt-10">
      <h1 className="mb-6 font-display text-[2.6rem] font-semibold leading-none text-forest md:text-6xl">
        Your <span className="font-display-wonk font-medium text-pink">people</span>
      </h1>

      {/* Search */}
      <div className="relative mb-3">
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
        <input
          className="field !rounded-full !py-3.5 !pl-12 !pr-11"
          placeholder="Name, @username or email"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoCapitalize="off"
          autoCorrect="off"
        />
        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted">
          {searching ? (
            <Spinner className="h-4 w-4" />
          ) : q ? (
            <button onClick={() => setQ("")} aria-label="Clear">
              <X size={18} />
            </button>
          ) : null}
        </span>
      </div>

      <AnimatePresence>
        {results && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="card mb-8 p-2"
          >
            {results.length === 0 && !searching ? (
              <p className="px-3 py-5 text-center text-sm text-muted">
                No one found. Try their exact email, or send your invite link.
              </p>
            ) : (
              results.map((p) => <PersonRow key={p.uid} p={p} action={<FriendButton uid={p.uid} name={p.displayName} />} />)
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Invite link */}
      {!results && (
        <div className="mb-9 flex items-center gap-4 rounded-3xl bg-forest p-4 text-cream sm:p-5">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-cream/10 text-2xl">💌</span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-lg font-semibold leading-tight">Invite your crew</p>
            <p className="truncate text-[13px] text-cream/65">Anyone with your link can add you · @{profile?.handle}</p>
          </div>
          <button className="btn btn-pink btn-sm shrink-0" onClick={shareInvite}>
            {typeof navigator !== "undefined" && "share" in navigator ? <Share2 size={15} /> : <Copy size={15} />} Share
          </button>
        </div>
      )}

      {/* Requests */}
      <AnimatePresence initial={false}>
        {incoming.length > 0 && (
          <motion.section initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-9 overflow-hidden">
            <h2 className="mb-3 flex items-center gap-2 font-display text-2xl font-semibold text-forest">
              Requests <span className="tag bg-pink text-white">{incoming.length}</span>
            </h2>
            <div className="card p-2">
              {incoming.map((r) => {
                const p = profiles.get(r.from);
                return (
                  <PersonRow
                    key={r.id}
                    p={p ?? { uid: r.from, displayName: "…", handle: "", photoURL: "", nameLower: "" }}
                    action={
                      <div className="flex gap-1.5">
                        <button
                          className="icon-btn !h-9 !w-9 bg-sand/60"
                          aria-label="Decline"
                          onClick={() => removeFriendRequest(r.from, r.to)}
                        >
                          <X size={17} />
                        </button>
                        <button
                          className="btn btn-pink btn-sm"
                          onClick={async () => {
                            await acceptFriendRequest(user!.uid, r.from);
                            toast({ text: `You and ${p?.displayName.split(" ")[0] ?? "them"} are friends`, emoji: "🎉" });
                          }}
                        >
                          <Check size={16} /> Accept
                        </button>
                      </div>
                    }
                  />
                );
              })}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Friends */}
      <section className="mb-9">
        <h2 className="mb-3 font-display text-2xl font-semibold text-forest">
          Friends <span className="text-forest/35">{friendIds.length || ""}</span>
        </h2>
        {!ready.friends ? (
          <div className="flex flex-col gap-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-16" />
            ))}
          </div>
        ) : friendIds.length === 0 ? (
          <EmptyState emoji="👯" title="No friends yet" body="Search above or share your invite link." />
        ) : (
          <div className="card p-2">
            {sortedFriends.map((id) => {
              const p = profiles.get(id);
              if (!p) return <div key={id} className="skeleton m-1 h-14" />;
              return (
                <PersonRow
                  key={id}
                  p={p}
                  href={`/u/${id}`}
                  action={
                    <button className="btn btn-ghost btn-sm !text-muted" onClick={() => setRemoving(p)}>
                      Remove
                    </button>
                  }
                />
              );
            })}
          </div>
        )}
      </section>

      {outgoing.length > 0 && (
        <section className="mb-9">
          <h2 className="mb-3 font-display text-xl font-semibold text-forest/60">Sent</h2>
          <div className="card p-2">
            {outgoing.map((r) => {
              const p = profiles.get(r.to);
              return (
                <PersonRow
                  key={r.id}
                  p={p ?? { uid: r.to, displayName: "…", handle: "", photoURL: "", nameLower: "" }}
                  action={
                    <button className="btn btn-outline btn-sm" onClick={() => removeFriendRequest(r.from, r.to)}>
                      Cancel
                    </button>
                  }
                />
              );
            })}
          </div>
        </section>
      )}

      <ConfirmSheet
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={`Remove ${removing?.displayName.split(" ")[0] ?? ""}?`}
        body="You'll stop seeing each other's friends-only trips."
        confirmLabel="Remove"
        onConfirm={async () => {
          if (removing && user) await unfriend(user.uid, removing.uid);
        }}
      />
    </div>
  );
}

function PersonRow({ p, action, href }: { p: UserProfile; action?: React.ReactNode; href?: string }) {
  const body = (
    <>
      <Avatar profile={p} size={42} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-ink">{p.displayName}</span>
        {p.handle && <span className="block truncate text-[13px] text-muted">@{p.handle}</span>}
      </span>
    </>
  );
  return (
    <div className="flex items-center gap-3 rounded-2xl px-2.5 py-2 transition-colors hover:bg-cream">
      {href ? (
        <Link href={href} className="flex min-w-0 flex-1 items-center gap-3">
          {body}
        </Link>
      ) : (
        <span className="flex min-w-0 flex-1 items-center gap-3">{body}</span>
      )}
      {action}
    </div>
  );
}
