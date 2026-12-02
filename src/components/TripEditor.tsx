"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useAuth } from "@/lib/auth";
import { useSocial } from "@/lib/social";
import { createTrip, updateTrip, type TripInput } from "@/lib/db";
import { suggestEmoji, TRIP_EMOJI_SUGGESTIONS } from "@/lib/emoji-data";
import { addDays, tripLength } from "@/lib/dates";
import type { Trip, Visibility } from "@/lib/types";
import { Sheet } from "./Sheet";
import { EmojiField, EmojiPanel } from "./EmojiPicker";
import { FriendPicker } from "./FriendPicker";
import { VISIBILITY_META } from "./ui";
import { useToast } from "./Toast";

const empty = (): TripInput => ({
  name: "",
  emoji: "",
  description: "",
  startDate: "",
  endDate: "",
  visibility: "friends",
  viewerIds: [],
  memberIds: [],
});

export function TripEditor({ open, onClose, trip }: { open: boolean; onClose: () => void; trip?: Trip | null }) {
  const { user } = useAuth();
  const { friendIds } = useSocial();
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = useState<TripInput>(empty);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [emojiTouched, setEmojiTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  const isOwner = !trip || trip.ownerId === user?.uid;

  useEffect(() => {
    if (!open) return;
    setEmojiOpen(false);
    setBusy(false);
    if (trip) {
      setForm({
        name: trip.name,
        emoji: trip.emoji,
        description: trip.description,
        startDate: trip.startDate,
        endDate: trip.endDate,
        visibility: trip.visibility,
        viewerIds: trip.viewerIds,
        memberIds: trip.memberIds,
      });
      setEmojiTouched(true);
    } else {
      setForm(empty());
      setEmojiTouched(false);
      setTimeout(() => nameRef.current?.focus(), 350);
    }
  }, [open, trip]);

  const set = <K extends keyof TripInput>(k: K, v: TripInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  // Auto-suggest an emoji from the name until the user picks one.
  const onName = (name: string) => {
    setForm((f) => {
      const next = { ...f, name };
      if (!emojiTouched) next.emoji = suggestEmoji(name) ?? "";
      return next;
    });
  };

  const toggle = (k: "viewerIds" | "memberIds", id: string) =>
    setForm((f) => ({ ...f, [k]: f[k].includes(id) ? f[k].filter((x) => x !== id) : [...f[k], id] }));

  const save = async () => {
    if (!user || !form.name.trim()) {
      nameRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const input = { ...form, emoji: form.emoji || "✈️" };
      if (trip) {
        await updateTrip(trip, user.uid, input);
        toast({ text: "Saved", emoji: "✅" });
        onClose();
      } else {
        const id = await createTrip(user.uid, input);
        toast({ text: "Trip created — add your first place", emoji: input.emoji });
        onClose();
        router.push(`/trips/${id}`);
      }
    } catch (e) {
      console.error(e);
      toast({ text: "Couldn't save. Try again?", emoji: "⚠️" });
      setBusy(false);
    }
  };

  const days = tripLength(form.startDate, form.endDate);
  const crew = form.memberIds.filter((m) => m !== (trip?.ownerId ?? user?.uid));

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={trip ? "Edit trip" : "New trip"}
      footer={
        <button className="btn btn-pink w-full" onClick={save} disabled={busy || !form.name.trim()}>
          {busy ? "Saving…" : trip ? "Save changes" : "Create trip"}
        </button>
      }
    >
      <div className="flex flex-col gap-6 pt-2">
        {/* Emoji + name */}
        <div>
          <div className="flex items-center gap-3">
            <EmojiField
              value={form.emoji}
              placeholder="✈️"
              onChange={(e) => set("emoji", e)}
              open={emojiOpen}
              setOpen={setEmojiOpen}
            />
            <input
              ref={nameRef}
              className="field !py-3.5 font-display !text-xl font-semibold"
              placeholder="Tokyo with the gang"
              value={form.name}
              maxLength={80}
              onChange={(e) => onName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && save()}
            />
          </div>
          <EmojiPanel
            open={emojiOpen}
            onPick={(e) => {
              set("emoji", e);
              setEmojiTouched(true);
              setEmojiOpen(false);
            }}
          />
          {!emojiOpen && !trip && !form.emoji && (
            <div className="scrollbar-none mt-3 flex gap-1.5 overflow-x-auto">
              {TRIP_EMOJI_SUGGESTIONS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => {
                    set("emoji", e);
                    setEmojiTouched(true);
                  }}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-xl transition hover:scale-110 hover:bg-sand"
                >
                  {e}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Dates */}
        <div>
          <div className="flex items-baseline justify-between">
            <span className="label">When</span>
            {days > 0 && (
              <span className="text-xs font-bold text-pink">
                {days} day{days > 1 ? "s" : ""}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="date"
              className="field"
              aria-label="Start date"
              value={form.startDate}
              onChange={(e) => {
                const s = e.target.value;
                setForm((f) => ({
                  ...f,
                  startDate: s,
                  endDate: !f.endDate || f.endDate < s ? (s ? addDays(s, 2) : "") : f.endDate,
                }));
              }}
            />
            <input
              type="date"
              className="field"
              aria-label="End date"
              value={form.endDate}
              min={form.startDate || undefined}
              onChange={(e) => set("endDate", e.target.value)}
            />
          </div>
          {!form.startDate && <p className="mt-1.5 text-xs text-muted">Optional — leave empty for a someday trip.</p>}
        </div>

        {/* Description */}
        <div>
          <span className="label">The vibe</span>
          <textarea
            className="field"
            rows={2}
            maxLength={2000}
            placeholder="Ramen crawl, onsen day, zero alarms."
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
          />
        </div>

        {isOwner && (
          <>
            {/* Crew */}
            <div>
              <div className="flex items-baseline justify-between">
                <span className="label">Plan together</span>
                {crew.length > 0 && <span className="text-xs font-bold text-forest-3">{crew.length} invited</span>}
              </div>
              <p className="-mt-0.5 mb-2.5 text-[13px] text-muted">Friends you add can edit the itinerary.</p>
              <FriendPicker friendIds={friendIds} selected={form.memberIds} onToggle={(id) => toggle("memberIds", id)} />
            </div>

            {/* Visibility */}
            <div>
              <span className="label">Who can see it</span>
              <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-sand/70 p-1.5">
                {(Object.keys(VISIBILITY_META) as Visibility[]).map((v) => {
                  const m = VISIBILITY_META[v];
                  const on = form.visibility === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => set("visibility", v)}
                      className={`relative flex flex-col items-center gap-1 rounded-xl py-2.5 text-[13px] font-semibold transition-colors ${
                        on ? "text-cream" : "text-forest hover:bg-paper/60"
                      }`}
                    >
                      {on && (
                        <motion.span
                          layoutId="vis-pill"
                          className="absolute inset-0 rounded-xl bg-forest"
                          transition={{ type: "spring", stiffness: 500, damping: 36 }}
                        />
                      )}
                      <m.Icon size={18} className="relative" />
                      <span className="relative">{m.label}</span>
                    </button>
                  );
                })}
              </div>
              <AnimatePresence initial={false}>
                {form.visibility === "selected" && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="pt-3">
                      <FriendPicker
                        friendIds={friendIds}
                        selected={form.viewerIds}
                        onToggle={(id) => toggle("viewerIds", id)}
                        disabledIds={form.memberIds}
                        disabledNote="Already in the crew"
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <p className="mt-2 text-[13px] text-muted">
                {form.visibility === "private" && "Just you and your crew."}
                {form.visibility === "friends" && "Every friend can peek and save ideas."}
                {form.visibility === "selected" && `${form.viewerIds.length} friend${form.viewerIds.length === 1 ? "" : "s"} can view.`}
              </p>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
