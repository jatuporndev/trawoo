"use client";

import { useParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { UserScreen } from "@/components/UserScreen";

export default function UserPage() {
  const { uid } = useParams<{ uid: string }>();
  return (
    <AppShell>
      <UserScreen uid={uid} />
    </AppShell>
  );
}
