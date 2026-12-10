"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, QrCode, ScanLine, Search, Share2, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useSocial } from "@/lib/social";
import { useProfiles } from "@/lib/hooks";
import { acceptFriendRequest, removeFriendRequest, searchUsers, unfriend } from "@/lib/db";
import type { UserProfile } from "@/lib/types";
import { Avatar, EmptyState, Spinner } from "./ui";
import { FriendButton } from "./FriendButton";
import { ConfirmSheet } from "./Sheet";
import { useToast } from "./Toast";
import { QrSheet, type QrTab } from "./QrSheet";
import { useT } from "@/lib/i18n";

export function FriendsScreen() {
  const { user, profile } = useAuth();
  const { friendIds, incoming, outgoing, ready } = useSocial();
  const toast = useToast();
  const { t } = useT();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<UserProfile[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [removing, setRemoving] = useState<UserProfile | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrTab, setQrTab] = useState<QrTab>("code");
  const openQr = (tab: QrTab) => {
    setQrTab(tab);
    setQrOpen(true);
  };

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
    const timer = setTimeout(async () => {
      try {
        setResults(await searchUsers(term, user.uid));
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [q, user]);

  const inviteUrl = typeof window !== "undefined" && user ? `${window.location.origin}/u/${user.uid}` : "";

  const shareInvite = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: t("social.invite.shareTitle"), url: inviteUrl });
        return;
      } catch {
        /* copy instead */
      }
    }
    await navigator.clipboard.writeText(inviteUrl);
    toast({ text: t("social.invite.copied") });
  };

  const sortedFriends = [...friendIds].sort((a, b) =>
    (profiles.get(a)?.displayName ?? "").localeCompare(profiles.get(b)?.displayName ?? ""),
  );

  return (
    <div className="mx-auto max-w-3xl px-5 pt-4 md:px-10 md:pt-10">
      <div className="mb-4 flex items-center justify-between gap-3 md:mb-6">
        <h1 className="font-display text-3xl font-semibold leading-none text-forest md:text-5xl">{t("social.friends.title")}</h1>
        <button className="btn btn-outline btn-sm shrink-0" onClick={() => openQr("scan")}>
          <ScanLine size={16} /> {t("social.friends.scan")}
        </button>
      </div>

      {/* Search */}
      <div className="relative mb-3">
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
        <input
          className="field !py-3 !pl-12 !pr-11"
          placeholder={t("social.friends.searchPlaceholder")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoCapitalize="off"
          autoCorrect="off"
        />
        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted">
          {searching ? (
            <Spinner className="h-4 w-4" />
          ) : q ? (
            <button onClick={() => setQ("")} aria-label={t("social.friends.clear")}>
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
            className="card mb-8 p-1.5"
          >
            {results.length === 0 && !searching ? (
              <p className="px-3 py-5 text-center text-sm text-muted">
                {t("social.friends.noResults")}
              </p>
            ) : (
              results.map((p) => <PersonRow key={p.uid} p={p} action={<FriendButton uid={p.uid} name={p.displayName} />} />)
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Invite link */}
      {!results && (
        <div className="mb-8 flex items-center gap-3 rounded-2xl bg-sand/60 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-semibold text-forest">{t("social.friends.shareInvite")}</p>
            <p className="truncate text-[13px] text-muted">{t("social.friends.inviteHint", { handle: profile?.handle ?? "" })}</p>
          </div>
          <button className="btn btn-outline btn-sm shrink-0 !px-2.5" onClick={() => openQr("code")} aria-label={t("social.friends.showMyQr")}>
            <QrCode size={17} />
          </button>
          <button className="btn btn-forest btn-sm shrink-0" onClick={shareInvite}>
            {typeof navigator !== "undefined" && "share" in navigator ? <Share2 size={15} /> : <Copy size={15} />} {t("social.friends.share")}
          </button>
        </div>
      )}

      {/* Requests */}
      <AnimatePresence initial={false}>
        {incoming.length > 0 && (
          <motion.section initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-8 overflow-hidden">
            <h2 className="mb-2.5 flex items-center gap-2 font-display text-xl font-semibold text-forest">
              {t("social.friends.requests")} <span className="tag bg-pink text-white">{incoming.length}</span>
            </h2>
            <div className="card p-1.5">
              {incoming.map((r) => {
                const p = profiles.get(r.from);
                return (
                  <PersonRow
                    key={r.id}
                    p={p ?? { uid: r.from, displayName: "…", handle: "", photoURL: "", nameLower: "" }}
                    action={
                      <div className="flex gap-1.5">
                        <button
                          className="icon-btn bg-sand/60"
                          aria-label={t("social.friends.decline")}
                          onClick={() => removeFriendRequest(r.from, r.to)}
                        >
                          <X size={17} />
                        </button>
                        <button
                          className="btn btn-pink btn-sm"
                          onClick={async () => {
                            await acceptFriendRequest(user!.uid, r.from);
                            toast({ text: t("social.friends.nowFriends", { name: p?.displayName.split(" ")[0] ?? t("social.friends.them") }) });
                          }}
                        >
                          <Check size={16} /> {t("social.friends.accept")}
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
        <h2 className="mb-2.5 font-display text-xl font-semibold text-forest">
          {t("social.friends.yourFriends")} <span className="text-forest/35">{friendIds.length || ""}</span>
        </h2>
        {!ready.friends ? (
          <div className="flex flex-col gap-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-16" />
            ))}
          </div>
        ) : friendIds.length === 0 ? (
          <EmptyState title={t("social.friends.emptyTitle")} body={t("social.friends.emptyBody")} />
        ) : (
          <div className="card p-1.5">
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
                      {t("social.friends.remove")}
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
          <h2 className="mb-2.5 font-display text-xl font-semibold text-forest">{t("social.friends.sentRequests")}</h2>
          <div className="card p-1.5">
            {outgoing.map((r) => {
              const p = profiles.get(r.to);
              return (
                <PersonRow
                  key={r.id}
                  p={p ?? { uid: r.to, displayName: "…", handle: "", photoURL: "", nameLower: "" }}
                  action={
                    <button className="btn btn-outline btn-sm" onClick={() => removeFriendRequest(r.from, r.to)}>
                      {t("common.cancel")}
                    </button>
                  }
                />
              );
            })}
          </div>
        </section>
      )}

      <QrSheet
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        tab={qrTab}
        onTab={setQrTab}
        inviteUrl={inviteUrl}
        onShare={shareInvite}
      />

      <ConfirmSheet
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={t("social.friends.removeTitle", { name: removing?.displayName.split(" ")[0] ?? "" })}
        body={t("social.friends.removeBody")}
        confirmLabel={t("social.friends.remove")}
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
