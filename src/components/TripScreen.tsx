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
  MapPin,
  MoreHorizontal,
  Pencil,
  Share2,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useSocial } from "@/lib/social";
import { useActivity, useExpenses, usePlaces, useProfiles, useTrip } from "@/lib/hooks";
import { deleteTrip, duplicateTrip, formatBaht, leaveTrip, updateTrip, type PlaceInput, fetchComments, syncCommentCount } from "@/lib/db";
import {
  countdownLabel,
  dayRange,
  formatDay,
  formatRange,
  timeAgo,
  today,
  tripLength,
  tripPhase,
} from "@/lib/dates";
import { extractUrl, isMapsUrl, resolvePlaceInput } from "@/lib/maps";
import type { Activity, Expense, Place, Trip, UserProfile, Comment } from "@/lib/types";
import { Itinerary, type DayGroup } from "./Itinerary";
import { PlaceEditor, type DayOption } from "./PlaceEditor";
import { TripEditor } from "./TripEditor";
import { ExpenseSheet } from "./ExpenseSheet";
import { ConfirmSheet, Sheet } from "./Sheet";
import { FriendPicker } from "./FriendPicker";
import { Avatar, AvatarStack, EmptyState, Spinner, VISIBILITY_META } from "./ui";
import { useToast } from "./Toast";

type MobileTab = "plan" | "overview" | "activity";

export function TripScreen({ id }: { id: string }) {
  const { user } = useAuth();
  // Trips from the Home list are already in memory: show them at once, then go live.
  const { myTrips } = useSocial();
  const { trip, state } = useTrip(id, myTrips.find((t) => t.id === id));
  const { places, loaded } = usePlaces(id, state === "ready");
  const activity = useActivity(id, state === "ready");
  const expenses = useExpenses(id, state === "ready");

  if (state === "loading") return <TripSkeleton />;
  if (!trip || !user)
    return (
      <div className="mx-auto max-w-lg px-5 pt-16">
        <EmptyState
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

  return <TripView trip={trip} places={places} placesLoaded={loaded} activity={activity.items} moreActivity={activity.hasMore ? activity.loadMore : undefined} loadingActivity={activity.loadingMore} expenses={expenses} uid={user.uid} />;
}

function TripView({
  trip,
  places,
  placesLoaded,
  activity,
  moreActivity,
  loadingActivity,
  expenses,
  uid,
}: {
  trip: Trip;
  places: Place[];
  placesLoaded: boolean;
  activity: Activity[];
  moreActivity?: () => void;
  loadingActivity: boolean;
  expenses: Expense[];
  uid: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const isOwner = trip.ownerId === uid;
  const isMember = trip.memberIds.includes(uid);

  const people = useMemo(
    () => [...new Set([trip.ownerId, ...trip.memberIds, ...places.map((p) => p.createdBy), ...activity.map((a) => a.actorId), ...expenses.map((e) => e.createdBy)])],
    [trip, places, activity, expenses],
  );
  const profiles = useProfiles(people);
  const owner = profiles.get(trip.ownerId);

  const [tab, setTab] = useState<MobileTab>("plan");
  const [editingTrip, setEditingTrip] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [confirm, setConfirm] = useState<"delete" | "leave" | null>(null);
  const [costSheet, setCostSheet] = useState<{ placeId: string; title: string } | null>(null);
  const [placeSheet, setPlaceSheet] = useState<{ place: Place | null; prefill: Partial<PlaceInput> | null } | null>(null);

  // ---------- costs ----------
  const costs = useMemo(() => {
    const m = new Map<string, number>();
    expenses.forEach((e) => m.set(e.placeId, (m.get(e.placeId) ?? 0) + e.amount));
    return m;
  }, [expenses]);

  // The sheet follows the live place, so likes and edits show up while it's open.
  const sheetPlace = placeSheet?.place ? (places.find((p) => p.id === placeSheet.place!.id) ?? placeSheet.place) : null;

  // Comments are read once per place when its sheet opens, then kept here.
  // Posting and deleting update this cache directly, so nothing is read back.
  const [commentCache, setCommentCache] = useState<Map<string, Comment[]>>(() => new Map());
  const setPlaceComments = (placeId: string, fn: (list: Comment[]) => Comment[]) =>
    setCommentCache((m) => new Map(m).set(placeId, fn(m.get(placeId) ?? [])));
  const sheetPlaceId = sheetPlace?.id;
  const sheetCommentCount = sheetPlace?.commentCount;
  useEffect(() => {
    if (!sheetPlaceId || commentCache.has(sheetPlaceId)) return;
    if (sheetCommentCount === 0) {
      setPlaceComments(sheetPlaceId, () => []); // known empty: skip the read
      return;
    }
    fetchComments(trip.id, sheetPlaceId)
      .then((list) => {
        setPlaceComments(sheetPlaceId, () => list);
        // Repair a drifted count (one write, only when it's wrong).
        if (isMember && sheetCommentCount !== list.length) syncCommentCount(trip.id, sheetPlaceId, list.length).catch(() => {});
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetPlaceId]);
  const sheetComments = sheetPlaceId ? (commentCache.get(sheetPlaceId) ?? null) : null;

  const sheetCosts = useMemo(() => {
    if (!costSheet) return [];
    if (costSheet.placeId) return expenses.filter((e) => e.placeId === costSheet.placeId);
    const ids = new Set(places.map((p) => p.id));
    return expenses.filter((e) => !e.placeId || !ids.has(e.placeId));
  }, [costSheet, expenses, places]);

  // ---------- day groups ----------
  const days = dayRange(trip.startDate, trip.endDate);
  const groups: DayGroup[] = useMemo(() => {
    const g: DayGroup[] = days.map((d, i) => ({ id: d, title: `Day ${i + 1}`, sub: formatDay(d, { weekday: true }) }));
    const outside = [...new Set(places.map((p) => p.date).filter((d) => d && !days.includes(d)))].sort();
    outside.forEach((d) => g.push({ id: d, title: formatDay(d), sub: d < (days[0] ?? "") ? "before trip" : "" }));
    if (!g.length) return [{ id: "none", title: "Places", sub: "" }];
    g.push({ id: "none", title: "Anytime", sub: "no day set" });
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
    toast({ text: "Link copied" });
  };

  const duplicate = async () => {
    toast({ text: "Copying…" });
    const newId = await duplicateTrip(trip, places, uid);
    router.push(`/trips/${newId}`);
  };

  const phase = tripPhase(trip.startDate, trip.endDate);
  const length = tripLength(trip.startDate, trip.endDate);
  const vis = VISIBILITY_META[trip.visibility];

  const overview = (
    <Overview
      trip={trip}
      places={places}
      profiles={profiles}
      isOwner={isOwner}
      expenses={expenses}
      canSpend={isMember}
      onOtherCosts={() => setCostSheet({ placeId: "", title: "Other costs" })}
      onInvite={() => setInviting(true)}
      onEdit={() => setEditingTrip(true)}
    />
  );
  const goBack = () => {
    const here = window.location.pathname;
    if (history.length > 1) router.back();
    else router.push("/");
    // If the client router is stuck (e.g. this tab predates a deploy), fall back to a full page load.
    window.setTimeout(() => {
      if (window.location.pathname === here) window.location.assign("/");
    }, 800);
  };

  const feed = <ActivityFeed items={activity} profiles={profiles} uid={uid} onMore={moreActivity} loadingMore={loadingActivity} />;

  return (
    <div className="mx-auto max-w-6xl px-5 pt-[max(0.5rem,env(safe-area-inset-top))] md:px-10 md:pt-8">
      {/* Top row */}
      <div className="mb-3 flex items-center justify-between">
        <button onClick={goBack} className="icon-btn -ml-2" aria-label="Back">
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
                  toast({ text: "Link copied" });
                } },
              { label: isMember ? "Duplicate" : "Save a copy", Icon: Copy, run: duplicate },
              isMember && !isOwner && { label: "Leave trip", Icon: DoorOpen, run: () => setConfirm("leave"), danger: true },
              isOwner && { label: "Delete trip", Icon: Trash2, run: () => setConfirm("delete"), danger: true },
            ]}
          />
        </div>
      </div>

      {/* Header */}
      <header className="mb-5 md:mb-8">
        <div className="flex items-start gap-3.5 md:gap-5">
          <button
            disabled={!isMember}
            onClick={() => setEditingTrip(true)}
            className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-sand/60 text-[2rem] emoji md:h-20 md:w-20 md:text-[2.75rem]"
            aria-label="Edit trip"
          >
            {trip.emoji}
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-[1.75rem] font-semibold leading-[1.08] text-forest md:text-5xl">{trip.name}</h1>
            <p className="mt-1 text-[15px] text-muted">
              {formatRange(trip.startDate, trip.endDate)}
              {length > 0 && ` · ${length} day${length > 1 ? "s" : ""}`}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className={`tag ${phase === "now" ? "bg-pink text-white" : phase === "upcoming" ? "bg-pink-soft text-pink-deep" : "bg-sand text-forest/70"}`}>
                {countdownLabel(trip.startDate, trip.endDate)}
              </span>
              <span className="tag bg-moss text-forest">
                <vis.Icon size={12} strokeWidth={2.5} /> {vis.short}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button onClick={() => (isOwner ? setInviting(true) : setTab("overview"))} className="flex items-center gap-2.5 rounded-lg py-1 pl-1 pr-3 transition hover:bg-cream">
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
        </div>
      </header>

      {/* Viewer banner */}
      {!isMember && (
        <div className="mb-5 flex items-center gap-3 rounded-2xl bg-sand/60 px-4 py-3">
          <p className="flex-1 text-sm text-forest">
            {owner ? `${owner.displayName.split(" ")[0]} shared this trip with you.` : "This trip was shared with you."} You can view it or save
            your own copy.
          </p>
          <button className="btn btn-forest btn-sm shrink-0" onClick={duplicate}>
            <Copy size={15} /> Save a copy
          </button>
        </div>
      )}

      {/* Mobile tabs */}
      <div className="sticky top-0 z-20 -mx-5 mb-4 bg-paper/95 px-5 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur-sm md:hidden">
        <div className="grid grid-cols-3 rounded-xl bg-cream p-1">
          {(["plan", "overview", "activity"] as MobileTab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`relative h-9 rounded-lg text-sm font-semibold capitalize transition-colors ${tab === t ? "text-cream" : "text-forest"}`}
            >
              {tab === t && <motion.span layoutId="trip-tab" className="absolute inset-0 rounded-lg bg-forest" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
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
            <PlaceRowsSkeleton />
          ) : places.length === 0 && !isMember ? (
            <EmptyState title="Nothing planned yet" />
          ) : places.length === 0 && days.length === 0 ? (
            <EmptyState
              title="Add your first place"
              body="Paste a Google Maps link above, or type a name."
            />
          ) : (
            <Itinerary
              tripId={trip.id}
              places={places}
              groups={groups}
              canEdit={isMember}
              canLike
              profiles={profiles}
              onOpen={(p) => setPlaceSheet({ place: p, prefill: null })}
              onAdd={(date) => openNew({ date })}
              costs={costs}
              onCosts={(p) => setCostSheet({ placeId: p.id, title: p.name })}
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
        place={sheetPlace}
        prefill={placeSheet?.prefill ?? null}
        dayOptions={dayOptions}
        freeDates={days.length === 0}
        canEdit={isMember}
        nextOrder={nextOrder}
        comments={sheetComments}
        onCommentPosted={(c) => setPlaceComments(c.placeId, (list) => (list.some((x) => x.id === c.id) ? list : [...list, c]))}
        onCommentDeleted={(placeId, cid) => setPlaceComments(placeId, (list) => list.filter((x) => x.id !== cid))}
      />
      <ExpenseSheet
        open={!!costSheet}
        onClose={() => setCostSheet(null)}
        tripId={trip.id}
        uid={uid}
        placeId={costSheet?.placeId ?? ""}
        title={costSheet?.title ?? ""}
        expenses={sheetCosts}
        profiles={profiles}
        canEdit={isMember}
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
          toast({ text: "Trip deleted" });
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
          toast({ text: "You left the trip" });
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
      toast({ text: "Only Google Maps links for now" });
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
      className="mb-6 flex items-center gap-2 rounded-xl bg-cream p-1.5 pl-3.5 focus-within:bg-paper focus-within:ring-2 focus-within:ring-forest"
    >
      <MapPin size={18} className="shrink-0 text-muted" />
      <input
        className="min-w-0 flex-1 bg-transparent py-2 text-base outline-none placeholder:text-[#9aa49c]"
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
  expenses,
  canSpend,
  onOtherCosts,
  onInvite,
  onEdit,
}: {
  trip: Trip;
  places: Place[];
  profiles: Map<string, UserProfile>;
  isOwner: boolean;
  expenses: Expense[];
  canSpend: boolean;
  onOtherCosts: () => void;
  onInvite: () => void;
  onEdit: () => void;
}) {
  const length = tripLength(trip.startDate, trip.endDate);
  const scheduled = places.filter((p) => p.date).length;
  const phase = tripPhase(trip.startDate, trip.endDate);
  const vis = VISIBILITY_META[trip.visibility];
  const todays = phase === "now" ? places.filter((p) => p.date === today()) : [];

  return (
    <section className="card flex flex-col gap-5 p-5">
      {phase === "now" && (
        <div>
          <span className="label">Today</span>
          <p className="text-[15px] font-semibold leading-snug text-ink">
            {todays.length
              ? todays.slice(0, 3).map((p) => p.name).join(", ") + (todays.length > 3 ? ` and ${todays.length - 3} more` : "")
              : "Nothing scheduled today"}
          </p>
        </div>
      )}

      {trip.description && <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-forest/85">{trip.description}</p>}

      {places.length > 0 && length > 0 && (
        <p className="text-sm text-muted">
          {scheduled} of {places.length} {places.length === 1 ? "place has" : "places have"} a day.
        </p>
      )}

        <Spending expenses={expenses} places={places} canSpend={canSpend} onOtherCosts={onOtherCosts} />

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
    </section>
  );
}

// ---------- Spending ----------
function Spending({
  expenses,
  places,
  canSpend,
  onOtherCosts,
}: {
  expenses: Expense[];
  places: Place[];
  canSpend: boolean;
  onOtherCosts: () => void;
}) {
  const placeIds = new Set(places.map((p) => p.id));
  // Costs whose place is gone count as "other" so the total never hides money.
  const atPlaces = expenses.filter((e) => e.placeId && placeIds.has(e.placeId));
  const other = expenses.filter((e) => !e.placeId || !placeIds.has(e.placeId));
  const sum = (l: Expense[]) => l.reduce((s, e) => s + e.amount, 0);
  const total = sum(expenses);

  if (!expenses.length && !canSpend) return null;

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="label !mb-0">Spending</span>
        {canSpend && (
          <button onClick={onOtherCosts} className="text-[13px] font-bold text-pink hover:underline">
            + Add
          </button>
        )}
      </div>
      <p className="font-display text-3xl font-semibold tabular-nums text-forest">{formatBaht(total)}</p>
      {total > 0 ? (
        <p className="mt-1 text-sm text-muted">
          <span className="tabular-nums">{formatBaht(sum(atPlaces))}</span> at places ·{" "}
          <button onClick={onOtherCosts} className="font-semibold text-forest underline decoration-sand-deep underline-offset-4 hover:decoration-forest">
            <span className="tabular-nums">{formatBaht(sum(other))}</span> other
          </button>
        </p>
      ) : (
        <p className="mt-1 text-sm text-muted">Log costs on each place, or add tolls and fuel here.</p>
      )}
    </div>
  );
}

// ---------- Activity ----------
function ActivityFeed({
  items,
  profiles,
  uid,
  onMore,
  loadingMore,
}: {
  items: Activity[];
  profiles: Map<string, UserProfile>;
  uid: string;
  onMore?: () => void;
  loadingMore: boolean;
}) {
  return (
    <section>
      <h3 className="mb-3 font-display text-xl font-semibold text-forest">Activity</h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted">Changes from the crew show up here.</p>
      ) : (
        <ol className="relative flex flex-col gap-4 before:absolute before:bottom-2 before:left-[15px] before:top-2 before:w-px before:bg-sand-deep">
            {items.map((a) => {
              const p = profiles.get(a.actorId);
              const name = a.actorId === uid ? "You" : (p?.displayName.split(" ")[0] ?? "Someone");
              return (
                <li key={a.id} className="relative flex items-start gap-3">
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
                </li>
              );
            })}
        </ol>
      )}
      {onMore && items.length > 0 && (
        <button type="button" onClick={onMore} disabled={loadingMore} className="btn btn-ghost btn-sm mt-3 w-full text-[13px]">
          {loadingMore ? "Loading…" : "Show older"}
        </button>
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
      toast({ text: "Crew updated" });
      onClose();
    } catch {
      toast({ text: "Couldn't update the crew" });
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
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[15px] font-semibold transition-colors hover:bg-cream ${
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

/** Matches the trip page layout, so the page doesn't jump when data arrives. */
export function TripSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-5 pt-[max(0.5rem,env(safe-area-inset-top))] md:px-10 md:pt-8" aria-busy="true">
      <div className="mb-3 flex h-11 items-center justify-between">
        <div className="skeleton h-6 w-6 !rounded-md" />
        <div className="flex gap-3">
          <div className="skeleton h-6 w-6 !rounded-md" />
          <div className="skeleton h-6 w-6 !rounded-md" />
        </div>
      </div>
      <div className="mb-5 md:mb-8">
        <div className="flex items-start gap-3.5 md:gap-5">
          <div className="skeleton h-14 w-14 shrink-0 !rounded-2xl md:h-20 md:w-20" />
          <div className="flex flex-1 flex-col gap-2 pt-1">
            <div className="skeleton h-7 w-2/3 md:h-11" />
            <div className="skeleton h-4 w-32" />
            <div className="flex gap-1.5">
              <div className="skeleton h-5 w-16 !rounded-md" />
              <div className="skeleton h-5 w-16 !rounded-md" />
            </div>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-2.5">
          <div className="skeleton h-[30px] w-[30px] !rounded-full" />
          <div className="skeleton h-4 w-20" />
        </div>
      </div>
      <div className="skeleton mb-4 h-11 md:hidden" />
      <div className="md:w-2/3">
        <div className="skeleton mb-5 h-12" />
        <PlaceRowsSkeleton />
      </div>
    </div>
  );
}

/** Place cards with the timeline rail, for while the itinerary loads. */
function PlaceRowsSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center">
          <div className="w-2 shrink-0" />
          <div className="ml-3 flex flex-1 items-center gap-3 rounded-2xl p-3 ring-1 ring-sand">
            <div className="skeleton h-7 w-7 shrink-0 !rounded-full" />
            <div className="flex flex-1 flex-col gap-1.5">
              <div className="skeleton h-4 w-1/2" />
              <div className="skeleton h-3 w-1/4" />
            </div>
            <div className="skeleton h-6 w-6 shrink-0 !rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}
