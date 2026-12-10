import type { Timestamp } from "firebase/firestore";

export type Visibility = "private" | "friends" | "selected";

export interface UserProfile {
  uid: string;
  displayName: string;
  nameLower: string;
  handle: string;
  photoURL: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Trip {
  id: string;
  ownerId: string;
  name: string;
  emoji: string;
  description: string;
  startDate: string; // YYYY-MM-DD or ""
  endDate: string;
  visibility: Visibility;
  memberIds: string[];
  viewerIds: string[];
  placeCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Place {
  id: string;
  name: string;
  url: string;
  address: string;
  lat: number | null;
  lng: number | null;
  note: string;
  date: string; // YYYY-MM-DD or ""
  time: string; // HH:mm or ""
  emoji: string;
  order: number;
  likes: string[];
  commentCount?: number; // undefined on places from before comments existed
  goers: string[]; // who went, for splitting its costs; [] = the whole crew
  treats: Treat[]; // people covering part of its bill (see split.ts)
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

/**
 * Someone covering part of a bill: a percentage of it, or a fixed amount in
 * baht. What they cover comes off the bill first; the rest is split as usual,
 * with them still in the split. One of pct / baht is set.
 */
export interface Treat {
  by: string;
  pct?: number; // 0–100
  baht?: number;
}

export interface Expense {
  id: string;
  amount: number; // baht
  label: string;
  placeId: string; // "" = not tied to a place (tolls, fuel…)
  paidBy: string; // who paid (not always who logged it); "" = not set yet
  splitWith: string[]; // who shares it; [] = the whole crew
  treats?: Treat[]; // other costs only: people covering part of it (a place's costs use the place's treats)
  createdBy: string;
  createdAt?: Timestamp;
}

export interface Comment {
  id: string;
  placeId: string;
  text: string;
  authorId: string;
  createdAt?: Timestamp;
}

export interface Activity {
  id: string;
  actorId: string;
  type: string;
  text: string;
  emoji: string;
  createdAt?: Timestamp;
}

export interface FriendRequest {
  id: string;
  from: string;
  to: string;
  createdAt?: Timestamp;
}

export interface Payment {
  id: string;
  from: string; // paid back by
  to: string;
  amount: number; // baht
  scope: string; // "" = the whole trip; "places:…" on payments from the old pick-places view (still counted)
  createdBy: string;
  createdAt?: Timestamp;
}
