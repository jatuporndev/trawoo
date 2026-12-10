"use client";

import { useState } from "react";
import { Check, Clock, UserPlus } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useSocial } from "@/lib/social";
import { acceptFriendRequest, removeFriendRequest, sendFriendRequest } from "@/lib/db";
import { useToast } from "./Toast";
import { useT } from "@/lib/i18n";

export type FriendStatus = "me" | "friend" | "outgoing" | "incoming" | "none";

export function useFriendStatus(uid: string): FriendStatus {
  const { user } = useAuth();
  const { friendIds, incoming, outgoing } = useSocial();
  if (uid === user?.uid) return "me";
  if (friendIds.includes(uid)) return "friend";
  if (outgoing.some((r) => r.to === uid)) return "outgoing";
  if (incoming.some((r) => r.from === uid)) return "incoming";
  return "none";
}

export function FriendButton({ uid, name, size = "sm" }: { uid: string; name: string; size?: "sm" | "md" }) {
  const { user } = useAuth();
  const status = useFriendStatus(uid);
  const toast = useToast();
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const sz = size === "sm" ? "btn-sm" : "";

  if (!user || status === "me") return null;

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast({ text: ok });
    } catch (e) {
      console.error(e);
      toast({ text: t("common.somethingWrong") });
    } finally {
      setBusy(false);
    }
  };

  if (status === "friend")
    return (
      <span className={`btn ${sz} btn-ghost pointer-events-none !text-forest-3`}>
        <Check size={16} /> {t("social.friendBtn.friends")}
      </span>
    );

  if (status === "outgoing")
    return (
      <button
        className={`btn ${sz} btn-outline`}
        disabled={busy}
        onClick={() => run(() => removeFriendRequest(user.uid, uid), t("social.friendBtn.canceled"))}
      >
        <Clock size={15} /> {t("social.friendBtn.requested")}
      </button>
    );

  if (status === "incoming")
    return (
      <button
        className={`btn ${sz} btn-pink`}
        disabled={busy}
        onClick={() => run(() => acceptFriendRequest(user.uid, uid), t("social.friends.nowFriends", { name: name.split(" ")[0] }))}
      >
        <Check size={16} /> {t("social.friends.accept")}
      </button>
    );

  return (
    <button
      className={`btn ${sz} btn-forest`}
      disabled={busy}
      onClick={() =>
        run(
          async () => {
            const r = await sendFriendRequest(user.uid, uid);
            if (r === "accepted") toast({ text: t("social.friendBtn.autoAccepted") });
          },
          t("social.friendBtn.sent"),
        )
      }
    >
      <UserPlus size={15} /> {t("common.add")}
    </button>
  );
}
