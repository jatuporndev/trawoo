"use client";

import { useState } from "react";
import { useAuth } from "@/lib/auth";
import { Spinner, Wordmark } from "./ui";
import { useT, type MsgKey } from "@/lib/i18n";

function GoogleG() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

const STOPS = [
  { e: "🍜", n: "Ichiran Shibuya", t: "12pm", liked: 3 },
  { e: "⛩️", n: "Meiji Jingu", t: "3pm", liked: 1 },
  { e: "🌃", n: "Shibuya Sky", t: "6:30pm", liked: 4 },
];

const STEPS: [MsgKey, MsgKey][] = [
  ["social.landing.step1Title", "social.landing.step1Body"],
  ["social.landing.step2Title", "social.landing.step2Body"],
  ["social.landing.step3Title", "social.landing.step3Body"],
];

export function Landing() {
  const { signIn } = useAuth();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const { t } = useT();

  const go = async () => {
    setBusy(true);
    setErr("");
    try {
      await signIn();
    } catch (e) {
      console.error(e);
      setErr(t("social.landing.signInFailed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 pt-[max(1.5rem,env(safe-area-inset-top))] md:px-10 md:pt-8">
        <Wordmark size="text-[2rem]" />
        <button className="btn btn-ghost btn-sm max-sm:!hidden" onClick={go}>
          {t("social.landing.signIn")}
        </button>
      </header>

      <main className="mx-auto grid max-w-5xl items-center gap-10 px-6 pb-12 pt-10 md:grid-cols-[1.1fr_1fr] md:gap-12 md:px-10 md:pt-16">
        <section>
          <h1 className="font-display text-5xl font-semibold leading-[1] text-forest sm:text-6xl lg:text-7xl">
            {t("social.landing.headline")}
          </h1>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-forest/75">
            {t("social.landing.lede")}
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:items-start">
            <button className="btn btn-forest h-14 px-7 text-base" onClick={go} disabled={busy}>
              {busy ? (
                <Spinner className="h-4 w-4" />
              ) : (
                <span className="grid h-7 w-7 place-items-center rounded-full bg-white">
                  <GoogleG />
                </span>
              )}
              {t("social.landing.google")}
            </button>
            {err && <p className="text-sm font-semibold text-pink-deep">{err}</p>}
          </div>
        </section>

        {/* Sample itinerary */}
        <section className="card mx-auto w-full max-w-md p-4" aria-hidden>
          <div className="flex items-center gap-3 border-b border-sand pb-3.5">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-sand/60 text-[1.7rem]">🗼</span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-xl font-semibold leading-tight text-forest">{t("social.landing.demoTitle")}</span>
              <span className="text-sm text-muted">{t("social.landing.demoMeta")}</span>
            </span>
          </div>
          <p className="mb-2 mt-3.5 text-[13px] font-semibold text-forest">{t("social.landing.demoDay")}</p>
          <div className="flex flex-col gap-2">
            {STOPS.map((s) => (
              <div key={s.n} className="flex items-center gap-3 rounded-xl bg-cream px-3 py-2.5">
                <span className="text-xl">{s.e}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">{s.n}</span>
                  <span className="text-xs text-muted">{s.t}</span>
                </span>
                <span className="text-xs font-bold text-muted">♥ {s.liked}</span>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-5xl px-6 pb-10 md:px-10">
        <ol className="grid gap-6 border-t border-forest/15 pt-8 sm:grid-cols-3 sm:gap-10">
          {STEPS.map(([title, body], i) => (
            <li key={title} className="flex items-baseline gap-4">
              <span className="w-5 shrink-0 font-display text-3xl font-medium leading-none text-pink">{i + 1}</span>
              <span>
                <span className="block font-display text-xl font-semibold leading-tight text-forest">{t(title)}</span>
                <span className="mt-1 block text-[15px] text-forest/60">{t(body)}</span>
              </span>
            </li>
          ))}
        </ol>
      </footer>
    </div>
  );
}
