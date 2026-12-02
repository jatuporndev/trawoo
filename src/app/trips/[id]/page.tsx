"use client";

import { useParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { TripScreen } from "@/components/TripScreen";

export default function TripPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <AppShell>
      <TripScreen id={id} />
    </AppShell>
  );
}
