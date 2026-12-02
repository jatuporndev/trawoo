"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "motion/react";
import { AuthProvider } from "@/lib/auth";
import { SocialProvider } from "@/lib/social";
import { ToastProvider } from "./Toast";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <SocialProvider>
          <ToastProvider>{children}</ToastProvider>
        </SocialProvider>
      </AuthProvider>
    </MotionConfig>
  );
}
