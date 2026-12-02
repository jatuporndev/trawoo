"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, LogOut, Pencil, Share2, UserRound, Users } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useSocial } from "@/lib/social";
import { HANDLE_RE, updateProfile } from "@/lib/db";
import type { UserProfile } from "@/lib/types";
import { Avatar } from "./ui";
import { ConfirmSheet, Sheet } from "./Sheet";
import { useToast } from "./Toast";

export function ProfileScreen() {
  const { user, profile, signOut } = useAuth();
  const { friendIds, incoming } = useSocial();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  if (!profile || !user) return null;

  const shareInvite = async () => {
    const url = `${window.location.origin}/u/${user.uid}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Plan trips with me on trawoo!", url });
        return;
      } catch {
        /* copy instead */
      }
    }
    await navigator.clipboard.writeText(url);
    toast({ text: "Invite link copied" });
  };

  return (
    <div className="mx-auto max-w-xl px-5 pt-2 md:px-10 md:pt-10">
      <button
        onClick={() => setEditing(true)}
        className="mb-6 flex w-full items-center gap-4 rounded-2xl text-left active:opacity-70"
      >
        <Avatar profile={profile} size={60} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-2xl font-semibold leading-tight text-forest">
            {profile.displayName}
          </span>
          <span className="block truncate text-[15px] text-muted">@{profile.handle}</span>
        </span>
      </button>

      <Group>
        <Row Icon={Pencil} label="Edit profile" onClick={() => setEditing(true)} />
        <Row Icon={UserRound} label="View your public page" href={`/u/${user.uid}`} />
      </Group>

      <Group>
        <Row
          Icon={Users}
          label="Friends"
          href="/friends"
          value={
            incoming.length > 0 ? (
              <span className="tag bg-pink text-white">{incoming.length} new</span>
            ) : (
              String(friendIds.length)
            )
          }
        />
        <Row Icon={Share2} label="Share invite link" onClick={shareInvite} chevron={false} />
      </Group>

      <Group>
        <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-3">
          <span className="text-[15px] text-forest">Signed in as</span>
          <span className="truncate text-[15px] text-muted">{user.email}</span>
        </div>
        <Row Icon={LogOut} label="Sign out" onClick={() => setSigningOut(true)} danger chevron={false} />
      </Group>

      <EditProfileSheet open={editing} onClose={() => setEditing(false)} uid={user.uid} profile={profile} />
      <ConfirmSheet
        open={signingOut}
        onClose={() => setSigningOut(false)}
        title="Sign out?"
        confirmLabel="Sign out"
        onConfirm={signOut}
      />
    </div>
  );
}

function Group({ children }: { children: ReactNode }) {
  return <div className="card mb-5 divide-y divide-sand overflow-hidden">{children}</div>;
}

function Row({
  Icon,
  label,
  value,
  href,
  onClick,
  danger = false,
  chevron = true,
}: {
  Icon: typeof Pencil;
  label: string;
  value?: ReactNode;
  href?: string;
  onClick?: () => void;
  danger?: boolean;
  chevron?: boolean;
}) {
  const body = (
    <>
      <Icon size={19} className={danger ? "text-pink-deep" : "text-forest/70"} />
      <span className={`flex-1 text-[15px] font-medium ${danger ? "text-pink-deep" : "text-forest"}`}>{label}</span>
      {value !== undefined && <span className="text-[15px] text-muted">{value}</span>}
      {chevron && <ChevronRight size={18} className="text-forest/30" />}
    </>
  );
  const cls = "flex min-h-12 w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-cream active:bg-cream";
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <button onClick={onClick} className={cls}>
      {body}
    </button>
  );
}

function EditProfileSheet({
  open,
  onClose,
  uid,
  profile,
}: {
  open: boolean;
  onClose: () => void;
  uid: string;
  profile: UserProfile;
}) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setName(profile.displayName);
    setHandle(profile.handle);
    setError("");
  }, [open, profile]);

  const dirty = name.trim() !== profile.displayName || handle.trim().toLowerCase() !== profile.handle;
  const handleOk = HANDLE_RE.test(handle.trim().toLowerCase());

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await updateProfile(uid, profile, { displayName: name, handle });
      toast({ text: "Profile saved" });
      onClose();
    } catch (e) {
      setError((e as Error).message || "Couldn't save");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Edit profile"
      footer={
        <button className="btn btn-pink w-full" disabled={!dirty || !handleOk || busy || !name.trim()} onClick={save}>
          {busy ? "Saving…" : "Save"}
        </button>
      }
    >
      <div className="flex flex-col gap-5 pt-2">
        <div>
          <label className="label" htmlFor="name">
            Name
          </label>
          <input id="name" className="field" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="handle">
            Username
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-semibold text-muted">@</span>
            <input
              id="handle"
              className="field !pl-9"
              value={handle}
              maxLength={20}
              autoCapitalize="off"
              autoCorrect="off"
              onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
            />
          </div>
          <p className={`mt-1.5 text-xs ${handleOk && !error ? "text-muted" : "font-semibold text-pink-deep"}`}>
            {error || (handleOk ? "Friends can find you with this." : "3–20 letters, numbers or underscores.")}
          </p>
        </div>
      </div>
    </Sheet>
  );
}
