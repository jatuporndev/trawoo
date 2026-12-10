"use client";

import Link from "next/link";
import { useT } from "@/lib/i18n";

export default function NotFound() {
  const { t } = useT();
  return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <h1 className="font-display text-4xl font-semibold text-forest">{t("trip.404.title")}</h1>
        <p className="mt-2 text-muted">{t("trip.404.body")}</p>
        <Link href="/" className="btn btn-forest mt-6">
          {t("trip.backToTrips")}
        </Link>
      </div>
    </div>
  );
}
