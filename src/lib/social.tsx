"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "./firebase";
import { useAuth } from "./auth";
import { asTrip } from "./db";
import type { FriendRequest, Trip } from "./types";

interface SocialState {
  friendIds: string[];
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
  myTrips: Trip[];
  ready: { friends: boolean; trips: boolean };
}

const SocialContext = createContext<SocialState>({
  friendIds: [],
  incoming: [],
  outgoing: [],
  myTrips: [],
  ready: { friends: false, trips: false },
});

/** Live subscriptions shared by every screen: friends, requests, my trips. */
export function SocialProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const uid = user?.uid;
  const [friendIds, setFriendIds] = useState<string[]>([]);
  const [incoming, setIncoming] = useState<FriendRequest[]>([]);
  const [outgoing, setOutgoing] = useState<FriendRequest[]>([]);
  const [myTrips, setMyTrips] = useState<Trip[]>([]);
  const [ready, setReady] = useState({ friends: false, trips: false });

  useEffect(() => {
    if (!uid) {
      setFriendIds([]);
      setIncoming([]);
      setOutgoing([]);
      setMyTrips([]);
      setReady({ friends: false, trips: false });
      return;
    }
    const asReq = (d: { id: string; data(): unknown }) => ({ id: d.id, ...(d.data() as Omit<FriendRequest, "id">) });
    const subs = [
      onSnapshot(
        query(collection(db, "friendships"), where("users", "array-contains", uid)),
        (s) => {
          setFriendIds(
            s.docs.map((d) => (d.data().users as string[]).find((x) => x !== uid) ?? "").filter(Boolean),
          );
          setReady((r) => ({ ...r, friends: true }));
        },
        () => setReady((r) => ({ ...r, friends: true })),
      ),
      onSnapshot(
        query(collection(db, "friendRequests"), where("to", "==", uid)),
        (s) => setIncoming(s.docs.map(asReq)),
        () => {},
      ),
      onSnapshot(
        query(collection(db, "friendRequests"), where("from", "==", uid)),
        (s) => setOutgoing(s.docs.map(asReq)),
        () => {},
      ),
      onSnapshot(
        query(collection(db, "trips"), where("memberIds", "array-contains", uid)),
        (s) => {
          setMyTrips(s.docs.map(asTrip));
          setReady((r) => ({ ...r, trips: true }));
        },
        () => setReady((r) => ({ ...r, trips: true })),
      ),
    ];
    return () => subs.forEach((u) => u());
  }, [uid]);

  const value = useMemo(
    () => ({ friendIds, incoming, outgoing, myTrips, ready }),
    [friendIds, incoming, outgoing, myTrips, ready],
  );
  return <SocialContext.Provider value={value}>{children}</SocialContext.Provider>;
}

export const useSocial = () => useContext(SocialContext);
