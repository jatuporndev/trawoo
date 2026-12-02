"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { LogOut } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useSocial } from "@/lib/social";
import { HANDLE_RE, updateProfile } from "@/lib/db";
import { tripPhase } from "@/lib/dates";
import { Avatar } from "./ui";
import { useToast } from "./Toast";

export function ProfileScreen() {
  const { user, profile, signOut } = useAuth();
  const { myTrips, friendIds } = useSocial();
  const toast = useToast();
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (profile) {
      setName(profile.displayName);
      setHandle(profile.handle);
    }
  }, [profile]);

  if (!profile || !user) return null;

  const dirty = name.trim() !== profile.displayName || handle.trim().toLowerCase() !== profile.handle;
  const handleOk = HANDLE_RE.test(handle.trim().toLowerCase());

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await updateProfile(user.uid, profile, { displayName: name, handle });
      toast({ text: "Profile saved", emoji: "✨" });
    } catch (e) {
      setError((e as Error).message || "Couldn't save");
    } finally {
      setBusy(false);
    }
  };

  const places = myTrips.reduce((n, t) => n + t.placeCount, 0);
  const done = myTrips.filter((t) => tripPhase(t.startDate, t.endDate) === "past").length;

  return (
    <div className="mx-auto max-w-2xl px-5 pt-4 md:px-10 md:pt-10">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-8 flex flex-col items-center text-center">
        <Avatar profile={profile} size={104} />
        <h1 className="mt-4 font-display text-4xl font-semibold text-forest">{profile.displayName}</h1>
        <Link href={`/u/${user.uid}`} className="text-muted hover:text-forest">
          @{profile.handle}
        </Link>
      </motion.div>

      <div className="mb-10 grid grid-cols-4 gap-2">
        {[
          [myTrips.length, "trips"],
          [done, "done"],
          [places, "places"],
          [friendIds.length, "friends"],
        ].map(([n, l]) => (
          <div key={String(l)} className="card py-4 text-center">
            <div className="font-display text-3xl font-semibold leading-none text-forest">{n}</div>
            <div className="mt-1 text-xs font-semibold text-muted">{l}</div>
          </div>
        ))}
      </div>

      <section className="card mb-6 flex flex-col gap-5 p-5">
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
          <p className={`mt-1.5 text-xs ${handleOk ? "text-muted" : "font-semibold text-pink-deep"}`}>
            {error || "Friends can find you with this."}
          </p>
        </div>
        <button className="btn btn-pink self-start" disabled={!dirty || !handleOk || busy || !name.trim()} onClick={save}>
          {busy ? "Saving…" : "Save"}
        </button>
      </section>

      <div className="flex items-center justify-between px-1">
        <span className="truncate text-sm text-muted">{user.email}</span>
        <button className="btn btn-ghost btn-sm" onClick={signOut}>
          <LogOut size={16} /> Sign out
        </button>
      </div>
    </div>
  );
}
