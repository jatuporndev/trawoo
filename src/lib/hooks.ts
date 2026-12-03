"use client";

import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "./firebase";
import { asExpense, asPlace, asTrip, cachedProfile, fetchProfiles, qActivity, qExpenses, qPlaces } from "./db";
import type { Activity, Expense, Place, Trip, UserProfile } from "./types";

export function useProfiles(ids: string[]): Map<string, UserProfile> {
  const key = [...new Set(ids)].filter(Boolean).sort().join(",");
  const [map, setMap] = useState<Map<string, UserProfile>>(() => {
    const m = new Map<string, UserProfile>();
    ids.forEach((id) => {
      const p = cachedProfile(id);
      if (p) m.set(id, p);
    });
    return m;
  });
  useEffect(() => {
    if (!key) {
      setMap(new Map());
      return;
    }
    let alive = true;
    fetchProfiles(key.split(","))
      .then((m) => alive && setMap(m))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [key]);
  return map;
}

export function useProfile(uid: string | undefined): UserProfile | undefined {
  const m = useProfiles(uid ? [uid] : []);
  return uid ? m.get(uid) : undefined;
}

export type LoadState = "loading" | "ready" | "missing";

export function useTrip(id: string, enabled = true) {
  const [trip, setTrip] = useState<Trip | null>(null);
  const [state, setState] = useState<LoadState>("loading");
  useEffect(() => {
    if (!enabled) return;
    setState("loading");
    return onSnapshot(
      doc(db, "trips", id),
      (s) => {
        if (s.exists()) {
          setTrip(asTrip(s));
          setState("ready");
        } else {
          setTrip(null);
          setState("missing");
        }
      },
      () => {
        setTrip(null);
        setState("missing");
      },
    );
  }, [id, enabled]);
  return { trip, state };
}

export function usePlaces(tripId: string, enabled: boolean) {
  const [places, setPlaces] = useState<Place[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    return onSnapshot(
      qPlaces(tripId),
      (s) => {
        setPlaces(s.docs.map(asPlace));
        setLoaded(true);
      },
      () => setLoaded(true),
    );
  }, [tripId, enabled]);
  return { places, loaded };
}

export function useExpenses(tripId: string, enabled: boolean) {
  const [items, setItems] = useState<Expense[]>([]);
  useEffect(() => {
    if (!enabled) return;
    return onSnapshot(
      qExpenses(tripId),
      (s) => setItems(s.docs.map(asExpense)),
      () => {},
    );
  }, [tripId, enabled]);
  return items;
}

export function useActivity(tripId: string, enabled: boolean) {
  const [items, setItems] = useState<Activity[]>([]);
  useEffect(() => {
    if (!enabled) return;
    return onSnapshot(
      qActivity(tripId),
      (s) =>
        setItems(
          s.docs.map((d) => ({ id: d.id, ...(d.data({ serverTimestamps: "estimate" }) as Omit<Activity, "id">) })),
        ),
      () => {},
    );
  }, [tripId, enabled]);
  return items;
}

export function useMediaQuery(q: string) {
  const [match, setMatch] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(q);
    setMatch(m.matches);
    const on = () => setMatch(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [q]);
  return match;
}
