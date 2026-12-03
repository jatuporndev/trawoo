"use client";

import { AppShell } from "@/components/AppShell";
import { TripSkeleton } from "@/components/TripScreen";

// Shown the moment a trip is tapped, while the route loads.
export default function Loading() {
  return (
    <AppShell>
      <TripSkeleton />
    </AppShell>
  );
}
