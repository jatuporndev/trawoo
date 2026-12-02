"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  Copy,
  DoorOpen,
  Link2,
  MoreHorizontal,
  Pencil,
  Share2,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useSocial } from "@/lib/social";
import { useActivity, usePlaces, useProfiles, useTrip } from "@/lib/hooks";
import { deleteTrip, duplicateTrip, leaveTrip, updateTrip, type PlaceInput } from "@/lib/db";
import {
  countdownLabel,
  dayRange,
  daysBetween,
  formatDay,
  formatRange,
  timeAgo,
  today,
  tripLength,
  tripPhase,
} from "@/lib/dates";
import { extractUrl, isMapsUrl, resolvePlaceInput } from "@/lib/maps";
import type { Activity, Place, Trip, UserProfile } from "@/lib/types";
import { Itinerary, type DayGroup } from "./Itinerary";
import { PlaceEditor, type DayOption } from "./PlaceEditor";
import { TripEditor } from "./TripEditor";
import { ConfirmSheet, Sheet } from "./Sheet";
import { FriendPicker } from "./FriendPicker";
import { Avatar, AvatarStack, EmptyState, emojiTileTint, Spinner, VISIBILITY_META } from "./ui";
import { useToast } from "./Toast";

type MobileTab = "plan" | "overview" | "activity";

export function TripScreen({ id }: { id: string }) {
  const { user } = useAuth();
  const { trip, state } = useTrip(id);
  const { places, loaded } = usePlaces(id, state === "ready");
  const activity = useActivity(id, state === "ready");

  if (state === "loading") return <TripSkeleton />;
  if (!trip || !user)
    return (
      <div className="mx-auto max-w-lg px-5 pt-16">
        <EmptyState
          emoji="🫥"
          title="Trip not found"
          body="It may have been deleted, or it isn't shared with you."
          action={
            <Link href="/" className="btn btn-forest">
              Back to trips
            </Link>
          }
        />
      </div>
    );

  return <TripView trip={trip} places={places} placesLoaded={loaded} activity={activity} uid={user.uid} />;
}

function TripView({
  trip,
  places,
  placesLoaded,
  activity,
  uid,
}: {
  trip: Trip;
  places: Place[];
  placesLoaded: boolean;
  activity: Activity[];
  uid: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const isOwner = trip.ownerId === uid;
  const isMember = trip.memberIds.includes(uid);

  const people = useMemo(
    () => [...new Set([trip.ownerId, ...trip.memberIds, ...places.map((p) => p.createdBy), ...activity.map((a) => a.actorId)])],
    [trip, places, activity],
  );
  const profiles = useProfiles(people);
  const owner = profiles.get(trip.ownerId);

  const [tab, setTab] = useState<MobileTab>("plan");
  const [editingTrip, setEditingTrip] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [confirm, setConfirm] = useState<"delete" | "leave" | null>(null);
  const [placeSheet, setPlaceSheet] = useState<{ place: Place | null; prefill: Partial<PlaceInput> | null } | null>(null);

  // ---------- day groups ----------
  const days = dayRange(trip.startDate, trip.endDate);
  const groups: DayGroup[] = useMemo(() => {
    const g: DayGroup[] = days.map((d, i) => ({ id: d, title: `Day ${i + 1}`, sub: formatDay(d, { weekday: true }) }));
    const outside = [...new Set(places.map((p) => p.date).filter((d) => d && !days.includes(d)))].sort();
    outside.forEach((d) => g.push({ id: d, title: formatDay(d), sub: d < (days[0] ?? "") ? "before trip" : "" }));
    if (!g.length) return [{ id: "none", title: "Places", sub: "" }];
    g.push({ id: "none", title: "Anytime", sub: "ideas & maybes" });
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip.startDate, trip.endDate, places]);

  const dayOptions: DayOption[] = [
    { value: "", label: "Anytime" },
    ...days.map((d, i) => ({ value: d, label: `Day ${i + 1}`, sub: formatDay(d, { weekday: true }) })),
  ];

  const nextOrder = (date: string) => {
    const same = places.filter((p) => (p.date || "") === date);
    return same.length ? Math.max(...same.map((p) => p.order)) + 1024 : (places.length + 1) * 1024;
  };

  const openNew = (prefill: Partial<PlaceInput> | null) => setPlaceSheet({ place: null, prefill });

  const share = async () => {
    const url = `${window.location.origin}/trips/${trip.id}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `${trip.emoji} ${trip.name}`, url });
        return;
      } catch {
        /* fall back to copy */
      }
    }
    await navigator.clipboard.writeText(url);
    toast({ text: "Link copied", emoji: "🔗" });
  };

  const duplicate = async () => {
    toast({ text: "Copying…", emoji: "✨" });
    const newId = await duplicateTrip(trip, places, uid);
    router.push(`/trips/${newId}`);
  };

  const phase = tripPhase(trip.startDate, trip.endDate);
  const length = tripLength(trip.startDate, trip.endDate);

  const overview = (
    <Overview
      trip={trip}
      places={places}
      profiles={profiles}
      isOwner={isOwner}
      onInvite={() => setInviting(true)}
      onEdit={() => setEditingTrip(true)}
    />
  );
  const feed = <ActivityFeed items={activity} profiles={profiles} uid={uid} />;

  return (
    <div className="mx-auto max-w-6xl px-5 pt-2 md:px-10 md:pt-8">
      {/* Top row */}
      <div className="mb-5 flex items-center justify-between">
        <button onClick={() => (history.length > 1 ? router.back() : router.push("/"))} className="icon-btn -ml-2" aria-label="Back">
          <ArrowLeft size={21} />
        </button>
        <div className="flex items-center gap-1">
          <button className="icon-btn" onClick={share} aria-label="Share">
            <Share2 size={19} />
          </button>
          <TripMenu
            items={[
              isMember && { label: "Edit trip", Icon: Pencil, run: () => setEditingTrip(true) },
              isOwner && { label: "Invite friends", Icon: UserPlus, run: () => setInviting(true) },
              { label: "Copy link", Icon: Link2, run: async () => {
                  await navigator.clipboard.writeText(`${window.location.origin}/trips/${trip.id}`);
                  toast({ text: "Link copied", emoji: "🔗" });
                } },
              { label: isMember ? "Duplicate" : "Save a copy", Icon: Copy, run: duplicate },
              isMember && !isOwner && { label: "Leave trip", Icon: DoorOpen, run: () => setConfirm("leave"), danger: true },
              isOwner && { label: "Delete trip", Icon: Trash2, run: () => setConfirm("delete"), danger: true },
            ]}
          />
        </div>
      </div>

      {/* Header */}
      <motion.header initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mb-6 md:mb-10">
        <div className="flex items-start gap-4 md:gap-6">
          <motion.button
            whileHover={{ rotate: -6, scale: 1.04 }}
            whileTap={{ scale: 0.92 }}
            disabled={!isMember}
            onClick={() => setEditingTrip(true)}
            className={`grid h-20 w-20 shrink-0 place-items-center rounded-[1.7rem] text-[2.8rem] md:h-28 md:w-28 md:rounded-[2.2rem] md:text-[4rem] ${emojiTileTint(trip.id)}`}
            aria-label="Change emoji"
          >
            {trip.emoji}
          </motion.button>
          <div className="min-w-0 flex-1 pt-1">
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <span className={`tag ${phase === "now" ? "bg-pink text-white" : phase === "upcoming" ? "bg-pink-soft text-pink-deep" : "bg-sand text-forest/70"}`}>
                {countdownLabel(trip.startDate, trip.endDate)}
              </span>
              {(() => {
                const m = VISIBILITY_META[trip.visibility];
                return (
                  <span className="tag bg-moss text-forest">
                    <m.Icon size={12} strokeWidth={2.5} /> {m.short}
                  </span>
                );
              })()}
            </div>
            <h1 className="font-display text-[2.1rem] font-semibold leading-[1.02] text-forest md:text-6xl">{trip.name}</h1>
            <p className="mt-2 text-[15px] text-muted">
              {formatRange(trip.startDate, trip.endDate)}
              {length > 0 && ` · ${length} day${length > 1 ? "s" : ""}`}
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button onClick={() => (isOwner ? setInviting(true) : setTab("overview"))} className="flex items-center gap-2.5 rounded-full py-1 pl-1 pr-3 transition hover:bg-sand/60">
            <AvatarStack ids={trip.memberIds} profiles={profiles} size={30} />
            <span className="text-sm font-semibold text-forest">
              {trip.memberIds.length === 1 ? (isOwner ? "Just you" : owner?.displayName) : `${trip.memberIds.length} planning`}
            </span>
          </button>
          {isOwner && (
            <button className="btn btn-outline btn-sm" onClick={() => setInviting(true)}>
              <UserPlus size={15} /> Invite
            </button>
          )}
          {!isMember && owner && (
            <span className="text-sm text-muted">
              Shared by <span className="font-semibold text-forest">{owner.displayName}</span>
            </span>
          )}
        </div>
      </motion.header>

      {/* Viewer banner */}
      {!isMember && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl bg-butter/70 px-4 py-3">
          <span className="text-xl">👀</span>
          <p className="flex-1 text-sm font-medium text-forest">Like what you see? Make it yours.</p>
          <button className="btn btn-forest btn-sm" onClick={duplicate}>
            <Copy size={15} /> Save a copy
          </button>
        </div>
      )}

      {/* Mobile tabs */}
      <div className="sticky top-[3.6rem] z-20 -mx-5 mb-5 bg-cream/90 px-5 py-2 backdrop-blur-md md:hidden">
        <div className="grid grid-cols-3 rounded-full bg-sand/70 p-1">
          {(["plan", "overview", "activity"] as MobileTab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`relative h-9 rounded-full text-[13.5px] font-semibold capitalize transition-colors ${tab === t ? "text-cream" : "text-forest"}`}
            >
              {tab === t && <motion.span layoutId="trip-tab" className="absolute inset-0 rounded-full bg-forest" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
              <span className="relative">{t}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="md:grid md:grid-cols-[minmax(0,1fr)_20rem] md:gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
        {/* Plan */}
        <div className={tab === "plan" ? "block" : "hidden md:block"}>
          {isMember && <AddPlaceBar onResolved={openNew} />}
          {!placesLoaded ? (
            <div className="flex flex-col gap-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton h-[4.5rem] !rounded-[1.4rem]" />
              ))}
            </div>
          ) : places.length === 0 && !isMember ? (
            <EmptyState emoji="🗺️" title="Nothing planned yet" body="Check back soon." />
          ) : places.length === 0 && days.length === 0 ? (
            <EmptyState
              emoji="📍"
              title="Add your first place"
              body="Paste a Google Maps link above, or just type a name."
            />
          ) : (
            <Itinerary
              tripId={trip.id}
              places={places}
              groups={groups}
              canEdit={isMember}
              canLike
              showAuthors={trip.memberIds.length > 1}
              profiles={profiles}
              onOpen={(p) => setPlaceSheet({ place: p, prefill: null })}
              onAdd={(date) => openNew({ date })}
            />
          )}
        </div>

        {/* Side column */}
        <aside className={`${tab === "plan" ? "hidden md:block" : "block"}`}>
          <div className="flex flex-col gap-6 md:sticky md:top-8">
            <div className={tab === "overview" ? "block" : "hidden md:block"}>{overview}</div>
            <div className={tab === "activity" ? "block" : "hidden md:block"}>{feed}</div>
          </div>
        </aside>
      </div>

      <PlaceEditor
        open={!!placeSheet}
        onClose={() => setPlaceSheet(null)}
        tripId={trip.id}
        place={placeSheet?.place ?? null}
        prefill={placeSheet?.prefill ?? null}
        dayOptions={dayOptions}
        freeDates={days.length === 0}
        canEdit={isMember}
        nextOrder={nextOrder}
      />
      <TripEditor open={editingTrip} onClose={() => setEditingTrip(false)} trip={trip} />
      <InviteSheet open={inviting} onClose={() => setInviting(false)} trip={trip} uid={uid} />
      <ConfirmSheet
        open={confirm === "delete"}
        onClose={() => setConfirm(null)}
        title="Delete this trip?"
        body={`“${trip.name}” and its ${trip.placeCount} places will be gone for everyone.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          router.push("/");
          await deleteTrip(trip.id);
          toast({ text: "Trip deleted", emoji: "🗑️" });
        }}
      />
      <ConfirmSheet
        open={confirm === "leave"}
        onClose={() => setConfirm(null)}
        title="Leave this trip?"
        body="You won't be able to edit it anymore."
        confirmLabel="Leave"
        onConfirm={async () => {
          await leaveTrip(trip, uid);
          router.push("/");
          toast({ text: "You left the trip", emoji: "👋" });
        }}
      />
    </div>
  );
}

// ---------- Add place bar ----------
function AddPlaceBar({ onResolved }: { onResolved: (p: Partial<PlaceInput>) => void }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const submit = async (text = value) => {
    const t = text.trim();
    if (!t) {
      onResolved({});
      return;
    }
    const url = extractUrl(t);
    if (url && isMapsUrl(url)) {
      setBusy(true);
      const parsed = await resolvePlaceInput(t);
      setBusy(false);
      setValue("");
      if (parsed) {
        onResolved({ name: parsed.name, url: parsed.url, address: parsed.address, lat: parsed.lat, lng: parsed.lng });
        return;
      }
    }
    if (url) {
      toast({ text: "Only Google Maps links for now", emoji: "🗺️" });
      return;
    }
    setValue("");
    onResolved({ name: t });
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="mb-7 flex items-center gap-2 rounded-full bg-paper p-1.5 pl-5 shadow-soft ring-1 ring-sand focus-within:ring-2 focus-within:ring-forest"
    >
      <span className="text-lg">📍</span>
      <input
        className="min-w-0 flex-1 bg-transparent py-2 text-[15px] outline-none placeholder:text-[#9aa49c]"
        placeholder="Paste a Maps link or type a place"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onPaste={(e) => {
          const text = e.clipboardData.getData("text");
          if (extractUrl(text)) {
            e.preventDefault();
            setValue(text);
            submit(text);
          }
        }}
      />
      <button type="submit" className="btn btn-pink btn-sm !h-10 shrink-0" disabled={busy}>
        {busy ? <Spinner className="h-4 w-4" /> : "Add"}
      </button>
    </form>
  );
}

// ---------- Overview ----------
function Overview({
  trip,
  places,
  profiles,
  isOwner,
  onInvite,
  onEdit,
}: {
  trip: Trip;
  places: Place[];
  profiles: Map<string, UserProfile>;
  isOwner: boolean;
  onInvite: () => void;
  onEdit: () => void;
}) {
  const length = tripLength(trip.startDate, trip.endDate);
  const scheduled = places.filter((p) => p.date).length;
  const phase = tripPhase(trip.startDate, trip.endDate);
  const vis = VISIBILITY_META[trip.visibility];
  const todays = phase === "now" ? places.filter((p) => p.date === today()) : [];
  const countdown = phase === "upcoming" ? daysBetween(today(), trip.startDate) : null;

  return (
    <section className="card overflow-hidden">
      {countdown !== null && (
        <div className="flex items-center justify-between bg-forest px-5 py-4 text-cream">
          <span className="text-sm font-semibold text-cream/80">Takeoff in</span>
          <span className="font-display text-3xl font-semibold">
            {countdown}
            <span className="ml-1 text-base font-normal text-cream/70">day{countdown === 1 ? "" : "s"}</span>
          </span>
        </div>
      )}
      {phase === "now" && (
        <div className="bg-pink px-5 py-4 text-white">
          <p className="text-sm font-semibold text-white/85">Today’s plan</p>
          <p className="mt-0.5 font-display text-xl font-semibold leading-tight">
            {todays.length ? todays.map((p) => `${p.emoji || "📍"} ${p.name}`).slice(0, 3).join(" → ") : "Free day ✨"}
          </p>
        </div>
      )}
      <div className="grid grid-cols-3 divide-x divide-sand border-b border-sand">
        {[
          [length || "—", length === 1 ? "day" : "days"],
          [places.length, places.length === 1 ? "place" : "places"],
          [trip.memberIds.length, trip.memberIds.length === 1 ? "planner" : "planners"],
        ].map(([n, l]) => (
          <div key={String(l)} className="px-3 py-4 text-center">
            <div className="font-display text-[1.75rem] font-semibold leading-none text-forest">{n}</div>
            <div className="mt-1 text-xs font-semibold text-muted">{l}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-5 p-5">
        {trip.description && <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-forest/85">{trip.description}</p>}

        {places.length > 0 && length > 0 && (
          <div>
            <div className="mb-1.5 flex justify-between text-xs font-semibold text-muted">
              <span>Scheduled</span>
              <span>
                {scheduled}/{places.length}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-sand">
              <motion.div
                className="h-full rounded-full bg-pink"
                initial={{ width: 0 }}
                animate={{ width: `${(scheduled / places.length) * 100}%` }}
                transition={{ type: "spring", stiffness: 80, damping: 20 }}
              />
            </div>
          </div>
        )}

        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="label !mb-0">Crew</span>
            {isOwner && (
              <button onClick={onInvite} className="text-[13px] font-bold text-pink hover:underline">
                + Invite
              </button>
            )}
          </div>
          <div className="flex flex-col gap-2">
            {trip.memberIds.map((m) => {
              const p = profiles.get(m);
              return (
                <Link key={m} href={`/u/${m}`} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-1.5 transition hover:bg-cream">
                  <Avatar profile={p ?? { uid: m, displayName: "", photoURL: "" }} size={32} />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{p?.displayName ?? "…"}</span>
                  {m === trip.ownerId && <span className="tag bg-butter text-forest">Organizer</span>}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl bg-cream px-3.5 py-3">
          <span className="flex items-center gap-2.5 text-sm font-semibold text-forest">
            <vis.Icon size={16} />
            {trip.visibility === "private" && "Only the crew can see this"}
            {trip.visibility === "friends" && "Visible to all friends"}
            {trip.visibility === "selected" && `Visible to ${trip.viewerIds.length} friend${trip.viewerIds.length === 1 ? "" : "s"}`}
          </span>
          {isOwner && (
            <button onClick={onEdit} className="text-[13px] font-bold text-pink hover:underline">
              Change
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

// ---------- Activity ----------
function ActivityFeed({ items, profiles, uid }: { items: Activity[]; profiles: Map<string, UserProfile>; uid: string }) {
  return (
    <section>
      <h3 className="mb-3 font-display text-2xl font-semibold text-forest">Activity</h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted">Changes from the crew show up here.</p>
      ) : (
        <ol className="relative flex flex-col gap-4 before:absolute before:bottom-2 before:left-[15px] before:top-2 before:w-px before:bg-sand-deep">
          <AnimatePresence initial={false}>
            {items.map((a) => {
              const p = profiles.get(a.actorId);
              const name = a.actorId === uid ? "You" : (p?.displayName.split(" ")[0] ?? "Someone");
              return (
                <motion.li
                  key={a.id}
                  layout
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="relative flex items-start gap-3"
                >
                  <span className="relative">
                    <Avatar profile={p ?? { uid: a.actorId, displayName: "", photoURL: "" }} size={31} ring />
                    {a.emoji && (
                      <span className="absolute -bottom-1 -right-1.5 grid h-[18px] w-[18px] place-items-center rounded-full bg-paper text-[10px] ring-2 ring-cream">
                        {a.emoji}
                      </span>
                    )}
                  </span>
                  <p className="flex-1 pt-1 text-sm leading-snug text-forest/85">
                    <span className="font-semibold text-ink">{name}</span> {a.text}
                    <span className="ml-1.5 text-xs text-muted">{timeAgo(a.createdAt?.toDate())}</span>
                  </p>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ol>
      )}
    </section>
  );
}

// ---------- Invite ----------
function InviteSheet({ open, onClose, trip, uid }: { open: boolean; onClose: () => void; trip: Trip; uid: string }) {
  const { friendIds } = useSocial();
  const toast = useToast();
  const [selected, setSelected] = useState<string[]>(trip.memberIds);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setSelected(trip.memberIds);
  }, [open, trip.memberIds]);

  const candidates = [...new Set([...friendIds, ...trip.memberIds.filter((m) => m !== trip.ownerId)])];

  const save = async () => {
    setBusy(true);
    try {
      await updateTrip(trip, uid, {
        name: trip.name,
        emoji: trip.emoji,
        description: trip.description,
        startDate: trip.startDate,
        endDate: trip.endDate,
        visibility: trip.visibility,
        viewerIds: trip.viewerIds,
        memberIds: selected,
      });
      toast({ text: "Crew updated", emoji: "💌" });
      onClose();
    } catch {
      toast({ text: "Couldn't update the crew", emoji: "⚠️" });
    } finally {
      setBusy(false);
    }
  };

  const changed = selected.length !== trip.memberIds.length || selected.some((s) => !trip.memberIds.includes(s));

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Plan together"
      footer={
        <button className="btn btn-pink w-full" disabled={busy || !changed} onClick={save}>
          {busy ? "Saving…" : "Save crew"}
        </button>
      }
    >
      <p className="mb-4 text-[15px] text-muted">Friends in the crew can add, edit and reorder places.</p>
      <FriendPicker
        friendIds={candidates}
        selected={selected}
        onToggle={(id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))}
      />
    </Sheet>
  );
}

// ---------- Menu ----------
type MenuItem = { label: string; Icon: typeof Copy; run: () => void; danger?: boolean } | false;

function TripMenu({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button className="icon-btn" onClick={() => setOpen((o) => !o)} aria-label="More" aria-expanded={open}>
        <MoreHorizontal size={21} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -4 }}
            transition={{ type: "spring", stiffness: 600, damping: 34 }}
            style={{ transformOrigin: "top right" }}
            className="absolute right-0 top-11 z-50 w-52 overflow-hidden rounded-2xl bg-paper p-1.5 shadow-lift ring-1 ring-sand"
          >
            {items.filter(Boolean).map((it) => {
              const item = it as Exclude<MenuItem, false>;
              return (
                <button
                  key={item.label}
                  onClick={() => {
                    setOpen(false);
                    item.run();
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14.5px] font-semibold transition-colors hover:bg-cream ${
                    item.danger ? "text-pink-deep" : "text-forest"
                  }`}
                >
                  <item.Icon size={17} /> {item.label}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function TripSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-5 pt-14 md:px-10 md:pt-20">
      <div className="flex gap-5">
        <div className="skeleton h-20 w-20 !rounded-[1.7rem] md:h-28 md:w-28" />
        <div className="flex flex-1 flex-col gap-3 pt-2">
          <div className="skeleton h-5 w-24" />
          <div className="skeleton h-10 w-3/4" />
          <div className="skeleton h-4 w-40" />
        </div>
      </div>
      <div className="mt-10 flex flex-col gap-3 md:w-2/3">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-[4.5rem] !rounded-[1.4rem]" />
        ))}
      </div>
    </div>
  );
}
