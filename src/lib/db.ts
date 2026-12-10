import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  arrayRemove,
  arrayUnion,
  type DocumentData,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import { db } from "./firebase";
import type { Activity, Comment, Expense, Payment, Place, Treat, Trip, UserProfile, Visibility } from "./types";

// ---------- converters ----------
export function asTrip(d: QueryDocumentSnapshot<DocumentData> | { id: string; data(): DocumentData | undefined }): Trip {
  const x = d.data() ?? {};
  return {
    id: d.id,
    ownerId: x.ownerId,
    name: x.name ?? "Untitled trip",
    emoji: x.emoji ?? "✈️",
    description: x.description ?? "",
    startDate: x.startDate ?? "",
    endDate: x.endDate ?? "",
    visibility: x.visibility ?? "private",
    memberIds: x.memberIds ?? [],
    viewerIds: x.viewerIds ?? [],
    placeCount: x.placeCount ?? 0,
    createdAt: x.createdAt,
    updatedAt: x.updatedAt,
  };
}

export function asPlace(d: QueryDocumentSnapshot<DocumentData>): Place {
  const x = d.data();
  return {
    id: d.id,
    name: x.name ?? "",
    url: x.url ?? "",
    address: x.address ?? "",
    lat: x.lat ?? null,
    lng: x.lng ?? null,
    note: x.note ?? "",
    date: x.date ?? "",
    time: x.time ?? "",
    emoji: x.emoji ?? "",
    order: x.order ?? 0,
    likes: x.likes ?? [],
    goers: x.goers ?? [],
    treats: cleanTreats(x.treats),
    commentCount: typeof x.commentCount === "number" ? x.commentCount : undefined,
    createdBy: x.createdBy ?? "",
    createdAt: x.createdAt,
    updatedAt: x.updatedAt,
  };
}

export function asProfile(id: string, x: DocumentData): UserProfile {
  return {
    uid: id,
    displayName: x.displayName ?? "Traveler",
    nameLower: x.nameLower ?? "",
    handle: x.handle ?? "",
    photoURL: x.photoURL ?? "",
    createdAt: x.createdAt,
    updatedAt: x.updatedAt,
  };
}

// ---------- profiles ----------
function slugHandle(s: string): string {
  const base = s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 14);
  return base.length >= 3 ? base : `traveler${base}`;
}

export const HANDLE_RE = /^[a-z0-9_]{3,20}$/;

/** First sign-in: create profile + claim a unique handle. Idempotent. */
export async function ensureProfile(user: User): Promise<void> {
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) return;

  const displayName = (user.displayName || user.email?.split("@")[0] || "Traveler").slice(0, 60);
  const base = slugHandle(user.email?.split("@")[0] || displayName);
  const candidates = [base, ...Array.from({ length: 6 }, () => `${base.slice(0, 14)}${Math.floor(Math.random() * 9000 + 100)}`)];

  for (const handle of candidates) {
    try {
      await runTransaction(db, async (tx) => {
        const h = await tx.get(doc(db, "handles", handle));
        if (h.exists()) throw new Error("taken");
        const u = await tx.get(ref);
        if (u.exists()) return;
        tx.set(doc(db, "handles", handle), { uid: user.uid });
        tx.set(ref, {
          displayName,
          nameLower: displayName.toLowerCase(),
          handle,
          photoURL: user.photoURL ?? "",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      break;
    } catch (e) {
      if ((e as Error).message !== "taken") throw e;
    }
  }

  if (user.email) {
    await setDoc(doc(db, "emails", user.email.toLowerCase()), { uid: user.uid }).catch(() => {});
  }
}

export async function updateProfile(uid: string, current: UserProfile, next: { displayName: string; handle: string }) {
  const displayName = next.displayName.trim().slice(0, 60);
  const handle = next.handle.trim().toLowerCase();
  if (!displayName) throw new Error("name_empty");
  if (!HANDLE_RE.test(handle)) throw new Error("handle_invalid");

  await runTransaction(db, async (tx) => {
    if (handle !== current.handle) {
      const h = await tx.get(doc(db, "handles", handle));
      if (h.exists()) throw new Error("handle_taken");
      tx.set(doc(db, "handles", handle), { uid });
      tx.delete(doc(db, "handles", current.handle));
    }
    tx.update(doc(db, "users", uid), {
      displayName,
      nameLower: displayName.toLowerCase(),
      handle,
      updatedAt: serverTimestamp(),
    });
  });
}

// Profiles change rarely, so they're kept in localStorage for a day to save reads across visits.
const PROFILE_KEY = "trawoo:profiles:v1";
const PROFILE_TTL = 24 * 60 * 60 * 1000;
const profileCache = new Map<string, UserProfile>();
const profileFetchedAt = new Map<string, number>();
const pending = new Map<string, Promise<void>>();

if (typeof window !== "undefined") {
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "{}") as Record<string, { p: UserProfile; at: number }>;
    const now = Date.now();
    Object.entries(saved).forEach(([uid, { p, at }]) => {
      if (now - at < PROFILE_TTL) {
        profileCache.set(uid, p);
        profileFetchedAt.set(uid, at);
      }
    });
  } catch {
    /* ignore a corrupt cache */
  }
}

function saveProfiles() {
  if (typeof window === "undefined") return;
  try {
    const out: Record<string, { p: UserProfile; at: number }> = {};
    profileCache.forEach((p, uid) => {
      const { createdAt: _c, updatedAt: _u, ...plain } = p; // Timestamps don't survive JSON
      out[uid] = { p: plain, at: profileFetchedAt.get(uid) ?? Date.now() };
    });
    localStorage.setItem(PROFILE_KEY, JSON.stringify(out));
  } catch {
    /* storage full or blocked */
  }
}

function storeProfile(p: UserProfile) {
  profileCache.set(p.uid, p);
  profileFetchedAt.set(p.uid, Date.now());
}

export function cachedProfile(uid: string): UserProfile | undefined {
  return profileCache.get(uid);
}

export function primeProfile(p: UserProfile) {
  storeProfile(p);
  saveProfiles();
}

export async function fetchProfiles(ids: string[]): Promise<Map<string, UserProfile>> {
  const missing = [...new Set(ids)].filter((id) => id && !profileCache.has(id) && !pending.has(id));
  for (let i = 0; i < missing.length; i += 30) {
    const chunk = missing.slice(i, i + 30);
    const p = getDocs(query(collection(db, "users"), where(documentId(), "in", chunk)))
      .then((snap) => {
        snap.forEach((d) => storeProfile(asProfile(d.id, d.data())));
        saveProfiles();
      })
      .finally(() => chunk.forEach((id) => pending.delete(id)));
    chunk.forEach((id) => pending.set(id, p));
  }
  await Promise.all(ids.map((id) => pending.get(id)).filter(Boolean));
  const out = new Map<string, UserProfile>();
  ids.forEach((id) => {
    const p = profileCache.get(id);
    if (p) out.set(id, p);
  });
  return out;
}

export async function getProfile(uid: string): Promise<UserProfile | null> {
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return null;
  const p = asProfile(snap.id, snap.data());
  profileCache.set(uid, p);
  return p;
}

export async function searchUsers(term: string, myUid: string): Promise<UserProfile[]> {
  const q = term.trim().toLowerCase().replace(/^@/, "");
  if (q.length < 2) return [];

  if (q.includes("@") && q.includes(".")) {
    const e = await getDoc(doc(db, "emails", q)).catch(() => null);
    const uid = e?.exists() ? (e.data().uid as string) : null;
    if (!uid || uid === myUid) return [];
    const p = await getProfile(uid);
    return p ? [p] : [];
  }

  const [byHandle, byName] = await Promise.all([
    getDocs(query(collection(db, "users"), where("handle", ">=", q), where("handle", "<=", q + ""), limit(8))),
    getDocs(query(collection(db, "users"), where("nameLower", ">=", q), where("nameLower", "<=", q + ""), limit(8))),
  ]);
  const seen = new Map<string, UserProfile>();
  [...byHandle.docs, ...byName.docs].forEach((d) => {
    if (d.id !== myUid) {
      const p = asProfile(d.id, d.data());
      profileCache.set(d.id, p);
      seen.set(d.id, p);
    }
  });
  return [...seen.values()].slice(0, 10);
}

// ---------- friends ----------
export function pairId(a: string, b: string) {
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}

export async function sendFriendRequest(me: string, to: string): Promise<"sent" | "accepted"> {
  // If they already asked us, just accept.
  const reverse = await getDoc(doc(db, "friendRequests", `${to}_${me}`)).catch(() => null);
  if (reverse?.exists()) {
    await acceptFriendRequest(me, to);
    return "accepted";
  }
  await setDoc(doc(db, "friendRequests", `${me}_${to}`), { from: me, to, createdAt: serverTimestamp() });
  return "sent";
}

export async function acceptFriendRequest(me: string, from: string) {
  const users = [me, from].sort();
  const batch = writeBatch(db);
  batch.set(doc(db, "friendships", pairId(me, from)), { users, createdAt: serverTimestamp() });
  batch.delete(doc(db, "friendRequests", `${from}_${me}`));
  await batch.commit();
  // Clean up a crossed request in the other direction, if any.
  await deleteDoc(doc(db, "friendRequests", `${me}_${from}`)).catch(() => {});
}

export async function removeFriendRequest(from: string, to: string) {
  await deleteDoc(doc(db, "friendRequests", `${from}_${to}`));
}

export async function unfriend(me: string, other: string) {
  await deleteDoc(doc(db, "friendships", pairId(me, other)));
}

// ---------- activity ----------
export function activityRef(tripId: string) {
  return collection(db, "trips", tripId, "activity");
}

export function logActivity(tripId: string, actorId: string, type: string, text: string, emoji = "") {
  return addDoc(activityRef(tripId), {
    actorId,
    type,
    text: text.slice(0, 300),
    emoji,
    createdAt: serverTimestamp(),
  }).catch(() => {});
}

// ---------- trips ----------
export interface TripInput {
  name: string;
  emoji: string;
  description: string;
  startDate: string;
  endDate: string;
  visibility: Visibility;
  viewerIds: string[];
  memberIds: string[];
}

function cleanTripInput(t: TripInput, ownerId: string) {
  const memberIds = [...new Set([ownerId, ...t.memberIds])];
  return {
    name: t.name.trim().slice(0, 80) || "Untitled trip",
    emoji: t.emoji || "✈️",
    description: t.description.trim().slice(0, 2000),
    startDate: t.startDate,
    endDate: t.endDate && t.startDate && t.endDate >= t.startDate ? t.endDate : t.startDate,
    visibility: t.visibility,
    viewerIds: t.visibility === "selected" ? [...new Set(t.viewerIds)].filter((id) => !memberIds.includes(id)) : [],
    memberIds,
  };
}

export async function createTrip(ownerId: string, input: TripInput): Promise<string> {
  const ref = doc(collection(db, "trips"));
  await setDoc(ref, {
    ...cleanTripInput(input, ownerId),
    ownerId,
    placeCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  logActivity(ref.id, ownerId, "trip_created", "started planning this trip", input.emoji);
  const invited = input.memberIds.filter((m) => m !== ownerId);
  if (invited.length) logActivity(ref.id, ownerId, "members_added", `invited ${invited.length} friend${invited.length > 1 ? "s" : ""}`, "💌");
  return ref.id;
}

export async function updateTrip(trip: Trip, actorId: string, input: TripInput) {
  const isOwner = trip.ownerId === actorId;
  const clean = cleanTripInput(input, trip.ownerId);
  const patch: Record<string, unknown> = {
    name: clean.name,
    emoji: clean.emoji,
    description: clean.description,
    startDate: clean.startDate,
    endDate: clean.endDate,
    updatedAt: serverTimestamp(),
  };
  if (isOwner) {
    patch.visibility = clean.visibility;
    patch.viewerIds = clean.viewerIds;
    patch.memberIds = clean.memberIds;
  }
  await updateDoc(doc(db, "trips", trip.id), patch);

  if (clean.startDate !== trip.startDate || clean.endDate !== trip.endDate) {
    logActivity(trip.id, actorId, "dates_changed", "updated the dates", "🗓️");
  } else if (clean.name !== trip.name || clean.emoji !== trip.emoji) {
    logActivity(trip.id, actorId, "trip_renamed", `renamed the trip to “${clean.name}”`, clean.emoji);
  }
  if (isOwner) {
    const added = clean.memberIds.filter((m) => !trip.memberIds.includes(m));
    if (added.length) logActivity(trip.id, actorId, "members_added", `invited ${added.length} friend${added.length > 1 ? "s" : ""}`, "💌");
    // People taken off the crew stop sharing their PromptPay QR with it.
    trip.memberIds
      .filter((m) => !clean.memberIds.includes(m))
      .forEach((m) => deleteDoc(tripPayQrRef(trip.id, m)).catch(() => {}));
  }
}

export async function leaveTrip(trip: Trip, uid: string) {
  await deleteDoc(tripPayQrRef(trip.id, uid)).catch(() => {});
  forgetPayQrSync(trip.id, uid);
  await logActivity(trip.id, uid, "member_left", "left the trip", "👋");
  await updateDoc(doc(db, "trips", trip.id), { memberIds: arrayRemove(uid), updatedAt: serverTimestamp() });
}

async function deleteCollection(path: string[]) {
  const col = collection(db, path[0], ...path.slice(1));
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const snap = await getDocs(query(col, limit(400)));
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
}

export async function deleteTrip(tripId: string) {
  await deleteCollection(["trips", tripId, "places"]);
  await deleteCollection(["trips", tripId, "activity"]);
  await deleteCollection(["trips", tripId, "expenses"]);
  await deleteCollection(["trips", tripId, "comments"]);
  await deleteCollection(["trips", tripId, "payQrs"]);
  await deleteCollection(["trips", tripId, "payments"]);
  await deleteDoc(doc(db, "trips", tripId));
}

/** Copy a trip (yours or a friend's) into a fresh private trip of your own. */
export async function duplicateTrip(trip: Trip, places: Place[], uid: string): Promise<string> {
  const id = await createTrip(uid, {
    name: `${trip.name}`.slice(0, 80),
    emoji: trip.emoji,
    description: trip.description,
    startDate: trip.startDate,
    endDate: trip.endDate,
    visibility: "private",
    viewerIds: [],
    memberIds: [uid],
  });
  const batch = writeBatch(db);
  places.slice(0, 400).forEach((p) => {
    batch.set(doc(collection(db, "trips", id, "places")), {
      name: p.name,
      url: p.url,
      address: p.address,
      lat: p.lat,
      lng: p.lng,
      note: p.note,
      date: p.date,
      time: p.time,
      emoji: p.emoji,
      order: p.order,
      likes: [],
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
  batch.update(doc(db, "trips", id), { placeCount: Math.min(places.length, 400), updatedAt: serverTimestamp() });
  await batch.commit();
  return id;
}

// Friends' trips are fetched once and reused for a few minutes, so going back to Home costs no reads.
const FRIEND_TRIPS_TTL = 5 * 60 * 1000;
let friendTripsCache: { key: string; at: number; trips: Trip[] } | null = null;
let friendTripsInFlight: { key: string; promise: Promise<Trip[]> } | null = null;

function friendTripsKey(friendIds: string[], myUid: string) {
  return `${myUid}|${[...friendIds].sort().join(",")}`;
}

/** The last result for these friends, if it's still fresh. */
export function cachedFriendTrips(friendIds: string[], myUid: string): Trip[] | null {
  const c = friendTripsCache;
  return c && c.key === friendTripsKey(friendIds, myUid) && Date.now() - c.at < FRIEND_TRIPS_TTL ? c.trips : null;
}

/** Friends-visible trips of one group of friends: one `in` query, or one query per friend if that's refused. */
async function friendsVisibleTrips(group: string[]) {
  try {
    const snap = await getDocs(
      query(collection(db, "trips"), where("ownerId", "in", group), where("visibility", "==", "friends")),
    );
    return snap.docs;
  } catch {
    const snaps = await Promise.all(
      group.map((f) =>
        getDocs(query(collection(db, "trips"), where("ownerId", "==", f), where("visibility", "==", "friends"))).catch(
          () => null,
        ),
      ),
    );
    return snaps.flatMap((s) => s?.docs ?? []);
  }
}

export function fetchFriendTrips(friendIds: string[], myUid: string): Promise<Trip[]> {
  const cached = cachedFriendTrips(friendIds, myUid);
  if (cached) return Promise.resolve(cached);
  const key = friendTripsKey(friendIds, myUid);
  if (friendTripsInFlight?.key === key) return friendTripsInFlight.promise; // share a request already on its way
  const promise = loadFriendTrips(friendIds, myUid, key).finally(() => {
    if (friendTripsInFlight?.promise === promise) friendTripsInFlight = null;
  });
  friendTripsInFlight = { key, promise };
  return promise;
}

async function loadFriendTrips(friendIds: string[], myUid: string, key: string): Promise<Trip[]> {
  const groups: string[][] = [];
  for (let i = 0; i < friendIds.length; i += 10) groups.push(friendIds.slice(i, i + 10));
  const [selected, ...byGroup] = await Promise.all([
    getDocs(query(collection(db, "trips"), where("viewerIds", "array-contains", myUid)))
      .then((s) => s.docs)
      .catch(() => []),
    ...groups.map(friendsVisibleTrips),
  ]);
  const map = new Map<string, Trip>();
  [...selected, ...byGroup.flat()].forEach((d) => map.set(d.id, asTrip(d)));
  const trips = [...map.values()].filter((t) => !t.memberIds.includes(myUid));
  friendTripsCache = { key, at: Date.now(), trips };
  return trips;
}

export async function fetchUserTrips(ownerId: string, myUid: string): Promise<Trip[]> {
  const [friendsVis, selected] = await Promise.all([
    getDocs(query(collection(db, "trips"), where("ownerId", "==", ownerId), where("visibility", "==", "friends"))).catch(() => null),
    getDocs(query(collection(db, "trips"), where("viewerIds", "array-contains", myUid))).catch(() => null),
  ]);
  const map = new Map<string, Trip>();
  friendsVis?.forEach((d) => map.set(d.id, asTrip(d)));
  selected?.forEach((d) => {
    const t = asTrip(d);
    if (t.ownerId === ownerId) map.set(d.id, t);
  });
  return [...map.values()];
}

// ---------- places ----------
export interface PlaceInput {
  name: string;
  url: string;
  address: string;
  lat: number | null;
  lng: number | null;
  note: string;
  date: string;
  time: string;
  emoji: string;
}

function cleanPlace(p: PlaceInput) {
  return {
    name: p.name.trim().slice(0, 200) || "Untitled place",
    url: p.url.trim().slice(0, 2000),
    address: p.address.trim().slice(0, 300),
    lat: typeof p.lat === "number" && isFinite(p.lat) ? p.lat : null,
    lng: typeof p.lng === "number" && isFinite(p.lng) ? p.lng : null,
    note: p.note.trim().slice(0, 2000),
    date: p.date,
    time: p.time,
    emoji: p.emoji,
  };
}

export async function addPlace(tripId: string, uid: string, input: PlaceInput, order: number) {
  const ref = doc(collection(db, "trips", tripId, "places"));
  const clean = cleanPlace(input);
  const batch = writeBatch(db);
  batch.set(ref, {
    ...clean,
    order,
    likes: [],
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, "trips", tripId), { placeCount: increment(1), updatedAt: serverTimestamp() });
  await batch.commit();
  logActivity(tripId, uid, "place_added", `added ${clean.name}`, clean.emoji || "📍");
  return ref.id;
}

export async function updatePlace(tripId: string, placeId: string, uid: string, input: PlaceInput) {
  const clean = cleanPlace(input);
  await updateDoc(doc(db, "trips", tripId, "places", placeId), { ...clean, updatedAt: serverTimestamp() });
  logActivity(tripId, uid, "place_edited", `edited ${clean.name}`, "✏️");
}

export async function deletePlace(tripId: string, place: Place, uid: string) {
  const [costs, comments] = await Promise.all([
    getDocs(query(expensesRef(tripId), where("placeId", "==", place.id))).catch(() => null),
    getDocs(query(commentsRef(tripId), where("placeId", "==", place.id))).catch(() => null),
  ]);
  const batch = writeBatch(db);
  [...(costs?.docs ?? []), ...(comments?.docs ?? [])].slice(0, 400).forEach((d) => batch.delete(d.ref));
  batch.delete(doc(db, "trips", tripId, "places", place.id));
  batch.update(doc(db, "trips", tripId), { placeCount: increment(-1), updatedAt: serverTimestamp() });
  await batch.commit();
  logActivity(tripId, uid, "place_removed", `removed ${place.name}`, "🗑️");
}

/** Persist order/date changes after drag & drop — only touched docs are written. */
export async function savePlaceOrder(tripId: string, changes: { id: string; order: number; date: string }[]) {
  if (!changes.length) return;
  for (let i = 0; i < changes.length; i += 400) {
    const batch = writeBatch(db);
    changes.slice(i, i + 400).forEach((c) =>
      batch.update(doc(db, "trips", tripId, "places", c.id), { order: c.order, date: c.date, updatedAt: serverTimestamp() }),
    );
    await batch.commit();
  }
}

export async function toggleLike(tripId: string, place: Place, uid: string) {
  const liked = place.likes.includes(uid);
  await updateDoc(doc(db, "trips", tripId, "places", place.id), {
    likes: liked ? arrayRemove(uid) : arrayUnion(uid),
  });
}

// ---------- comments ----------
export function commentsRef(tripId: string) {
  return collection(db, "trips", tripId, "comments");
}

export function asComment(d: QueryDocumentSnapshot<DocumentData>): Comment {
  const x = d.data({ serverTimestamps: "estimate" });
  return { id: d.id, placeId: x.placeId ?? "", text: x.text ?? "", authorId: x.authorId ?? "", createdAt: x.createdAt };
}

/** One-time read of a place's comments, oldest first (no listener, to keep reads low). */
export async function fetchComments(tripId: string, placeId: string): Promise<Comment[]> {
  const snap = await getDocs(query(commentsRef(tripId), where("placeId", "==", placeId)));
  return snap.docs.map(asComment).sort((a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0));
}

/**
 * Saves a comment and bumps the place's commentCount in one batch.
 * Returns the comment so the UI can show it without reading it back.
 */
export async function addComment(tripId: string, uid: string, place: Place, text: string, isMember: boolean): Promise<Comment | null> {
  const clean = text.trim().slice(0, 1000);
  if (!clean) return null;
  const ref = doc(commentsRef(tripId));
  const batch = writeBatch(db);
  batch.set(ref, { placeId: place.id, text: clean, authorId: uid, createdAt: serverTimestamp() });
  batch.update(doc(db, "trips", tripId, "places", place.id), { commentCount: increment(1) });
  await batch.commit();
  // Only members may write to the activity feed.
  if (isMember) logActivity(tripId, uid, "commented", `commented on ${place.name}`, "💬");
  return { id: ref.id, placeId: place.id, text: clean, authorId: uid, createdAt: Timestamp.now() };
}

/** Fixes a place's commentCount when it has drifted (e.g. comments made before the count existed). */
export async function syncCommentCount(tripId: string, placeId: string, count: number) {
  await updateDoc(doc(db, "trips", tripId, "places", placeId), { commentCount: count });
}

export async function deleteComment(tripId: string, placeId: string, commentId: string) {
  const batch = writeBatch(db);
  batch.delete(doc(db, "trips", tripId, "comments", commentId));
  batch.update(doc(db, "trips", tripId, "places", placeId), { commentCount: increment(-1) });
  await batch.commit();
}

// ---------- expenses ----------
export function expensesRef(tripId: string) {
  return collection(db, "trips", tripId, "expenses");
}

export function asExpense(d: QueryDocumentSnapshot<DocumentData>): Expense {
  const x = d.data({ serverTimestamps: "estimate" });
  return {
    id: d.id,
    amount: typeof x.amount === "number" ? x.amount : 0,
    label: x.label ?? "",
    placeId: x.placeId ?? "",
    paidBy: x.paidBy ?? "", // "" on costs logged before splitting existed: ask, don't guess
    splitWith: Array.isArray(x.splitWith) ? x.splitWith : [],
    treats: cleanTreats(x.treats),
    createdBy: x.createdBy ?? "",
    createdAt: x.createdAt,
  };
}

/** Treats as stored: drop anything malformed, keep at most 10. */
export function cleanTreats(v: unknown): Treat[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((t): t is Treat => !!t && typeof t.by === "string" && t.by !== "" && (typeof t.pct === "number" || typeof t.baht === "number"))
    .map((t) => (typeof t.pct === "number" ? { by: t.by, pct: Math.min(100, Math.max(0, t.pct)) } : { by: t.by, baht: Math.max(0, Math.round(t.baht! * 100) / 100) }))
    .slice(0, 10);
}

/** People covering part of a place's bill. */
export async function setPlaceTreats(tripId: string, placeId: string, treats: Treat[]) {
  await updateDoc(doc(db, "trips", tripId, "places", placeId), { treats: cleanTreats(treats) });
}

/** People covering part of one other cost. */
export async function setExpenseTreats(tripId: string, expenseId: string, treats: Treat[]) {
  await updateDoc(doc(db, "trips", tripId, "expenses", expenseId), { treats: cleanTreats(treats) });
}

export interface SplitInput {
  paidBy: string;
  splitWith: string[]; // [] = the whole crew
}

export async function addExpense(
  tripId: string,
  uid: string,
  input: { amount: number; label: string; placeId: string } & SplitInput,
  placeName = "",
) {
  const amount = Math.round(input.amount * 100) / 100;
  const label = input.label.trim().slice(0, 100);
  await addDoc(expensesRef(tripId), {
    amount,
    label,
    placeId: input.placeId,
    paidBy: input.paidBy, // "" = not sure yet; left out of balances until someone sets it
    splitWith: [...new Set(input.splitWith)].slice(0, 30),
    createdBy: uid,
    createdAt: serverTimestamp(),
  });
  const what = [label, placeName && `at ${placeName}`].filter(Boolean).join(" ");
  logActivity(tripId, uid, "expense_added", `spent ${formatBaht(amount)}${what ? ` · ${what}` : ""}`, "💸");
}

export async function deleteExpense(tripId: string, expenseId: string) {
  await deleteDoc(doc(db, "trips", tripId, "expenses", expenseId));
}

export async function updateExpenseSplit(tripId: string, expenseId: string, split: SplitInput) {
  await updateDoc(doc(db, "trips", tripId, "expenses", expenseId), {
    paidBy: split.paidBy,
    splitWith: [...new Set(split.splitWith)].slice(0, 30),
  });
}

/**
 * Who splits a place's costs ([] = everyone): leave out who didn't go, or who
 * the rest are treating. Every cost at the place moves to the new group in
 * the same batch, so the place and its costs never disagree.
 */
export async function setPlaceGoers(tripId: string, place: Place, costs: Expense[], goers: string[]) {
  const next = [...new Set(goers)].slice(0, 30);
  const batch = writeBatch(db);
  batch.update(doc(db, "trips", tripId, "places", place.id), { goers: next });
  costs
    .slice(0, 400)
    .forEach((e) => batch.update(doc(db, "trips", tripId, "expenses", e.id), { splitWith: next }));
  await batch.commit();
}

// ---------- payments (settling up) ----------
export function paymentsRef(tripId: string) {
  return collection(db, "trips", tripId, "payments");
}

export const qPayments = (tripId: string) => query(paymentsRef(tripId), orderBy("createdAt"));

export function asPayment(d: QueryDocumentSnapshot<DocumentData>): Payment {
  const x = d.data({ serverTimestamps: "estimate" });
  return {
    id: d.id,
    from: x.from ?? "",
    to: x.to ?? "",
    amount: typeof x.amount === "number" ? x.amount : 0,
    scope: x.scope ?? "",
    createdBy: x.createdBy ?? "",
    createdAt: x.createdAt,
  };
}

/**
 * Marks a transfer as paid. `id` comes from paymentId(), so a second person
 * marking the same transfer is refused by the rules (no updates) and this
 * throws "already_marked" instead of double counting.
 */
export async function addPayment(
  tripId: string,
  uid: string,
  id: string,
  p: { from: string; to: string; amount: number; scope: string },
  toName = "",
) {
  const amount = Math.round(p.amount * 100) / 100;
  const ref = doc(paymentsRef(tripId), id);
  try {
    await setDoc(ref, { ...p, amount, createdBy: uid, createdAt: serverTimestamp() });
  } catch (e) {
    const exists = await getDoc(ref).then((d) => d.exists()).catch(() => false);
    throw exists ? new Error("already_marked") : e;
  }
  const text = p.from === uid ? `paid back ${formatBaht(amount)}${toName ? ` to ${toName}` : ""}` : `got ${formatBaht(amount)} back`;
  logActivity(tripId, uid, "payment_added", text);
}

export async function deletePayment(tripId: string, paymentId: string) {
  await deleteDoc(doc(db, "trips", tripId, "payments", paymentId));
}

/** A crewmate's PromptPay QR picture for this trip, or null if they haven't added one. */
export async function fetchTripPayQr(tripId: string, uid: string): Promise<string | null> {
  const s = await getDoc(doc(db, "trips", tripId, "payQrs", uid));
  return s.exists() ? (s.data().image as string) : null;
}

export function formatBaht(n: number) {
  return `฿${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

export const qExpenses = (tripId: string) => query(expensesRef(tripId), orderBy("createdAt"));
export const qPlaces = (tripId: string) => query(collection(db, "trips", tripId, "places"), orderBy("order"));
export const ACTIVITY_PAGE = 20;
export const qActivity = (tripId: string) => query(activityRef(tripId), orderBy("createdAt", "desc"), limit(ACTIVITY_PAGE));

/** One-time read of the page of activity older than `before`. */
export async function fetchOlderActivity(tripId: string, before: Timestamp): Promise<Activity[]> {
  const snap = await getDocs(query(activityRef(tripId), orderBy("createdAt", "desc"), startAfter(before), limit(ACTIVITY_PAGE)));
  return snap.docs.map(asActivity);
}

export function asActivity(d: QueryDocumentSnapshot<DocumentData>): Activity {
  return { id: d.id, ...(d.data({ serverTimestamps: "estimate" }) as Omit<Activity, "id">) };
}

// ---------- PromptPay QR ----------
// The picture carries a phone or ID number, so it never goes in users/{uid}.
// payQrs/{uid} is the master copy (you and your friends can read it), and
// trips/{id}/payQrs/{uid} holds a copy for each trip's crew, because rules can't
// check "shares a trip with" without knowing which trip.

export const payQrRef = (uid: string) => doc(db, "payQrs", uid);
const tripPayQrRef = (tripId: string, uid: string) => doc(db, "trips", tripId, "payQrs", uid);
const PAYQR_BATCH = 20; // up to ~380 KB each; a batch request caps at 10 MiB

export async function savePayQr(uid: string, image: string, tripIds: string[]) {
  const data = { image, rev: Date.now(), updatedAt: serverTimestamp() };
  const refs = [payQrRef(uid), ...tripIds.map((t) => tripPayQrRef(t, uid))];
  for (let i = 0; i < refs.length; i += PAYQR_BATCH) {
    const batch = writeBatch(db);
    refs.slice(i, i + PAYQR_BATCH).forEach((r) => batch.set(r, data));
    await batch.commit();
  }
  rememberPayQr(uid, data.rev, tripIds);
}

export async function removePayQr(uid: string, tripIds: string[]) {
  const refs = [payQrRef(uid), ...tripIds.map((t) => tripPayQrRef(t, uid))];
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(db);
    refs.slice(i, i + 400).forEach((r) => batch.delete(r));
    await batch.commit();
  }
  rememberPayQr(uid, 0, tripIds);
}

// What this device knows, so opening a trip normally costs no reads at all:
// the master's rev, and which rev each trip's copy was last brought up to.
// A synced mark is trusted for a week, which covers being removed and re-added.
const PAYQR_TRUST_MS = 7 * 24 * 60 * 60 * 1000;
const revKey = (uid: string) => `trawoo:payqr-rev:${uid}`;
const syncedKey = (tripId: string, uid: string) => `trawoo:payqr-synced:${tripId}:${uid}`;
function lsGet(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function lsSet(k: string, v: string | null) {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* private mode: we just read more often */
  }
}
function markSynced(tripId: string, uid: string, rev: number) {
  lsSet(syncedKey(tripId, uid), `${rev}|${Date.now()}`);
}
function syncedRev(tripId: string, uid: string): string | null {
  const [rev, at] = (lsGet(syncedKey(tripId, uid)) ?? "").split("|");
  return rev && Date.now() - Number(at) < PAYQR_TRUST_MS ? rev : null;
}
function rememberPayQr(uid: string, rev: number, tripIds: string[]) {
  lsSet(revKey(uid), String(rev));
  tripIds.forEach((t) => markSynced(t, uid, rev));
}
export function forgetPayQrSync(tripId: string, uid: string) {
  lsSet(syncedKey(tripId, uid), null);
}

const payQrSynced = new Set<string>();

/**
 * Brings your copy in a trip up to date (e.g. a trip you joined after uploading).
 * Usually free: if this device already synced this trip to the rev it knows, nothing
 * is read. Otherwise one read of your own QR, then one write (or delete) of the copy.
 */
export async function syncPayQrToTrip(tripId: string, uid: string) {
  const key = `${tripId}/${uid}`;
  if (payQrSynced.has(key)) return;
  payQrSynced.add(key);
  const known = lsGet(revKey(uid));
  if (known !== null && syncedRev(tripId, uid) === known) return;

  const mine = await getDoc(payQrRef(uid));
  const rev = mine.exists() ? Number(mine.data().rev) : 0;
  lsSet(revKey(uid), String(rev));
  if (syncedRev(tripId, uid) === String(rev)) return;
  const copyRef = tripPayQrRef(tripId, uid);
  if (!mine.exists()) await deleteDoc(copyRef); // deleting a missing doc is fine, and needs no read
  else await setDoc(copyRef, { image: mine.data().image, rev, updatedAt: serverTimestamp() });
  markSynced(tripId, uid, rev);
}
