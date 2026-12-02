"use client";

import { useState } from "react";
import { Check, Clock, UserPlus } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useSocial } from "@/lib/social";
import { acceptFriendRequest, removeFriendRequest, sendFriendRequest } from "@/lib/db";
import { useToast } from "./Toast";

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
  const [busy, setBusy] = useState(false);
  const sz = size === "sm" ? "btn-sm" : "";

  if (!user || status === "me") return null;

  const run = async (fn: () => Promise<unknown>, ok: string, emoji: string) => {
    setBusy(true);
    try {
      await fn();
      toast({ text: ok, emoji });
    } catch (e) {
      console.error(e);
      toast({ text: "Something went wrong", emoji: "⚠️" });
    } finally {
      setBusy(false);
    }
  };

  if (status === "friend")
    return (
      <span className={`btn ${sz} btn-ghost pointer-events-none !text-forest-3`}>
        <Check size={16} /> Friends
      </span>
    );

  if (status === "outgoing")
    return (
      <button
        className={`btn ${sz} btn-outline`}
        disabled={busy}
        onClick={() => run(() => removeFriendRequest(user.uid, uid), "Request canceled", "↩️")}
      >
        <Clock size={15} /> Requested
      </button>
    );

  if (status === "incoming")
    return (
      <button
        className={`btn ${sz} btn-pink`}
        disabled={busy}
        onClick={() => run(() => acceptFriendRequest(user.uid, uid), `You and ${name.split(" ")[0]} are friends`, "🎉")}
      >
        <Check size={16} /> Accept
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
            if (r === "accepted") toast({ text: "They’d already asked — you’re friends!", emoji: "🎉" });
          },
          "Request sent",
          "💌",
        )
      }
    >
      <UserPlus size={15} /> Add
    </button>
  );
}
