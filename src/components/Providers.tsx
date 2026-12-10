"use client";

import { useEffect, type ReactNode } from "react";
import { MotionConfig } from "motion/react";
import { AuthProvider } from "@/lib/auth";
import { SocialProvider } from "@/lib/social";
import { ToastProvider } from "./Toast";
import { LanguageProvider } from "@/lib/i18n";

/**
 * A tab left open across a deploy still runs the old build. When it asks for a
 * code chunk that no longer exists, navigation silently does nothing. Reload once
 * to pick up the new build (guarded so it can't loop).
 */
function useReloadOnStaleBuild() {
  useEffect(() => {
    const STALE = /ChunkLoadError|Loading chunk [\w-]+ failed|Failed to fetch dynamically imported module|Importing a module script failed/i;
    const reloadOnce = (msg: string) => {
      if (!STALE.test(msg)) return;
      const last = Number(sessionStorage.getItem("trawoo:stale-reload") ?? 0);
      if (Date.now() - last < 30_000) return; // already tried just now
      sessionStorage.setItem("trawoo:stale-reload", String(Date.now()));
      window.location.reload();
    };
    const onError = (e: ErrorEvent) => reloadOnce(`${e.message} ${e.error?.name ?? ""}`);
    const onRejection = (e: PromiseRejectionEvent) => {
      const r = e.reason as { name?: string; message?: string } | undefined;
      reloadOnce(`${r?.name ?? ""} ${r?.message ?? String(e.reason)}`);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
}

export function Providers({ children }: { children: ReactNode }) {
  useReloadOnStaleBuild();
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <SocialProvider>
          <ToastProvider>
            <LanguageProvider>{children}</LanguageProvider>
          </ToastProvider>
        </SocialProvider>
      </AuthProvider>
    </MotionConfig>
  );
}
