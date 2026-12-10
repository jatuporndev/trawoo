"use client";

import { useEffect, useMemo, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "./firebase";
import {
  ACTIVITY_PAGE,
  asActivity,
  asExpense,
  asPayment,
  asPlace,
  asTrip,
  cachedProfile,
  fetchOlderActivity,
  fetchProfiles,
  payQrRef,
  qActivity,
  qExpenses,
  qPayments,
  qPlaces,
} from "./db";
import type { Activity, Expense, Payment, Place, Trip, UserProfile } from "./types";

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

/** Live trip doc. `seed` (e.g. from the Home list) renders right away while the doc loads. */
export function useTrip(id: string, seed?: Trip | null) {
  const [trip, setTrip] = useState<Trip | null>(seed ?? null);
  const [state, setState] = useState<LoadState>(seed ? "ready" : "loading");
  useEffect(() => {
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
  }, [id]);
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

/** Paybacks between the crew. Members only (rules), so pass `enabled` = isMember. */
export function usePayments(tripId: string, enabled: boolean) {
  const [items, setItems] = useState<Payment[]>([]);
  useEffect(() => {
    if (!enabled) {
      setItems([]);
      return;
    }
    return onSnapshot(
      qPayments(tripId),
      (s) => setItems(s.docs.map(asPayment)),
      () => {},
    );
  }, [tripId, enabled]);
  return items;
}

/**
 * The newest activity, live, plus older pages loaded on demand (one-time reads).
 * Everything seen is kept in one map keyed by id, so nothing shows twice and
 * items pushed out of the live window don't disappear.
 */
export function useActivity(tripId: string, enabled: boolean) {
  const [byId, setById] = useState<Map<string, Activity>>(() => new Map());
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    setById(new Map());
    setHasMore(false);
    if (!enabled) return;
    return onSnapshot(
      qActivity(tripId),
      (s) => {
        setById((prev) => {
          const next = new Map(prev);
          s.docChanges().forEach((c) => {
            if (c.type === "removed") return; // pushed out of the live window: keep showing it
            next.set(c.doc.id, asActivity(c.doc));
          });
          return next;
        });
        setHasMore((h) => h || s.size >= ACTIVITY_PAGE);
      },
      () => {},
    );
  }, [tripId, enabled]);

  const items = useMemo(
    () => [...byId.values()].sort((a, b) => (b.createdAt?.toMillis() ?? Infinity) - (a.createdAt?.toMillis() ?? Infinity)),
    [byId],
  );

  const loadMore = async () => {
    const oldest = items[items.length - 1]?.createdAt;
    if (!oldest || loadingMore) return;
    setLoadingMore(true);
    try {
      const older = await fetchOlderActivity(tripId, oldest);
      setById((prev) => {
        const next = new Map(prev);
        older.forEach((a) => next.set(a.id, a));
        return next;
      });
      setHasMore(older.length >= ACTIVITY_PAGE);
    } catch {
      /* leave the button so they can try again */
    } finally {
      setLoadingMore(false);
    }
  };

  return { items, hasMore, loadingMore, loadMore };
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

/** Your own PromptPay QR picture (a data URL), live. undefined while loading, null when none. */
export function useMyPayQr(uid: string | undefined): string | null | undefined {
  const [image, setImage] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      payQrRef(uid),
      (s) => setImage(s.exists() ? (s.data().image as string) : null),
      () => setImage(null),
    );
  }, [uid]);
  return image;
}
