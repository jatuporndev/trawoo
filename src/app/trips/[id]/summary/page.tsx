"use client";

import { useParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { TripSummary } from "@/components/TripSummary";

export default function TripSummaryPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <AppShell>
      <TripSummary key={id} id={id} />
    </AppShell>
  );
}
