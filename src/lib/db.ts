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
import type { Expense, Place, Trip, UserProfile, Visibility } from "./types";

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
  if (!displayName) throw new Error("Name can't be empty");
  if (!HANDLE_RE.test(handle)) throw new Error("Use 3–20 letters, numbers or _");

  await runTransaction(db, async (tx) => {
    if (handle !== current.handle) {
      const h = await tx.get(doc(db, "handles", handle));
      if (h.exists()) throw new Error("That username is taken");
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

const profileCache = new Map<string, UserProfile>();
const pending = new Map<string, Promise<void>>();

export function cachedProfile(uid: string): UserProfile | undefined {
  return profileCache.get(uid);
}

export function primeProfile(p: UserProfile) {
  profileCache.set(p.uid, p);
}

export async function fetchProfiles(ids: string[]): Promise<Map<string, UserProfile>> {
  const missing = [...new Set(ids)].filter((id) => id && !profileCache.has(id) && !pending.has(id));
  for (let i = 0; i < missing.length; i += 30) {
    const chunk = missing.slice(i, i + 30);
    const p = getDocs(query(collection(db, "users"), where(documentId(), "in", chunk)))
      .then((snap) => {
        snap.forEach((d) => profileCache.set(d.id, asProfile(d.id, d.data())));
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
  }
}

export async function leaveTrip(trip: Trip, uid: string) {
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

export async function fetchFriendTrips(friendIds: string[], myUid: string): Promise<Trip[]> {
  const results = await Promise.all([
    getDocs(query(collection(db, "trips"), where("viewerIds", "array-contains", myUid))).catch(() => null),
    ...friendIds.map((f) =>
      getDocs(query(collection(db, "trips"), where("ownerId", "==", f), where("visibility", "==", "friends"))).catch(() => null),
    ),
  ]);
  const map = new Map<string, Trip>();
  results.forEach((snap) => snap?.forEach((d) => map.set(d.id, asTrip(d))));
  return [...map.values()].filter((t) => !t.memberIds.includes(myUid));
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
  const costs = await getDocs(query(expensesRef(tripId), where("placeId", "==", place.id))).catch(() => null);
  const batch = writeBatch(db);
  costs?.docs.slice(0, 400).forEach((d) => batch.delete(d.ref));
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
    createdBy: x.createdBy ?? "",
    createdAt: x.createdAt,
  };
}

export async function addExpense(tripId: string, uid: string, input: { amount: number; label: string; placeId: string }, placeName = "") {
  const amount = Math.round(input.amount * 100) / 100;
  const label = input.label.trim().slice(0, 100);
  await addDoc(expensesRef(tripId), {
    amount,
    label,
    placeId: input.placeId,
    createdBy: uid,
    createdAt: serverTimestamp(),
  });
  const what = [label, placeName && `at ${placeName}`].filter(Boolean).join(" ");
  logActivity(tripId, uid, "expense_added", `spent ${formatBaht(amount)}${what ? ` · ${what}` : ""}`, "💸");
}

export async function deleteExpense(tripId: string, expenseId: string) {
  await deleteDoc(doc(db, "trips", tripId, "expenses", expenseId));
}

export function formatBaht(n: number) {
  return `฿${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

export const qExpenses = (tripId: string) => query(expensesRef(tripId), orderBy("createdAt"));
export const qPlaces = (tripId: string) => query(collection(db, "trips", tripId, "places"), orderBy("order"));
export const qActivity = (tripId: string) => query(activityRef(tripId), orderBy("createdAt", "desc"), limit(40));
