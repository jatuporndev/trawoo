/**
 * Thai bank apps we can open from the pay sheet. Opening only: no amount or
 * QR is passed in (banks don't publish a way to). The person scans the saved
 * QR from their photos inside the app.
 *
 * Android: an intent URL with the app's package, so a missing app falls
 * through to its Play Store page instead of an error.
 * iOS: the app's own URL scheme. Banks don't publish these, so only schemes
 * with evidence are listed (2C2P's deep-link docs, or opened on an iPhone);
 * never a guess. Apps with no scheme are hidden on iOS.
 * Every Android package was checked against its Google Play listing.
 */
export interface BankApp {
  id: string;
  name: string;
  android: string; // package name
  ios?: string; // URL scheme, without "://"
}

export const BANK_APPS: BankApp[] = [
  { id: "kplus", name: "K PLUS", android: "com.kasikorn.retail.mbanking.wap", ios: "kbank.kplus" }, // checked on an iPhone
  { id: "scb", name: "SCB EASY", android: "com.scb.phone", ios: "scbeasy" }, // 2C2P docs; opened on an iPhone
  { id: "ktb", name: "Krungthai NEXT", android: "ktbcs.netbank", ios: "ktbnext" }, // 2C2P docs
  { id: "bbl", name: "Bangkok Bank", android: "com.bbl.mobilebanking", ios: "bualuangmbanking" }, // 2C2P docs
  { id: "kma", name: "Krungsri", android: "com.krungsri.kma" },
  { id: "ttb", name: "ttb touch", android: "com.TMBTOUCH.PRODUCTION" },
  { id: "gsb", name: "MyMo", android: "com.mobilife.gsb.mymo" },
  { id: "make", name: "MAKE by KBank", android: "com.kasikornbank.makebykbank" },
];

export type Platform = "android" | "ios" | "other";

export function detectPlatform(): Platform {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return "android";
  // iPadOS reports itself as a Mac; touch gives it away.
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return "other";
}

export function bankAppsFor(platform: Platform): BankApp[] {
  if (platform === "android") return BANK_APPS;
  if (platform === "ios") return BANK_APPS.filter((b) => b.ios);
  return [];
}

export function bankAppUrl(bank: BankApp, platform: Platform): string {
  if (platform === "ios") return `${bank.ios}://`;
  const store = encodeURIComponent(`https://play.google.com/store/apps/details?id=${bank.android}`);
  return `intent://#Intent;package=${bank.android};S.browser_fallback_url=${store};end`;
}

const LAST_KEY = "trawoo:bank";

/** The bank the person opened last goes first next time. Device-only. */
export function orderByLast(apps: BankApp[]): BankApp[] {
  let last: string | null = null;
  try {
    last = localStorage.getItem(LAST_KEY);
  } catch {
    /* private mode */
  }
  const i = apps.findIndex((b) => b.id === last);
  return i > 0 ? [apps[i], ...apps.slice(0, i), ...apps.slice(i + 1)] : apps;
}

export function rememberBank(id: string) {
  try {
    localStorage.setItem(LAST_KEY, id);
  } catch {
    /* private mode */
  }
}

/** Saves a data-URL image: the share sheet on phones ("Save Image"), a download elsewhere. */
export async function saveImage(dataUrl: string, filename: string): Promise<"shared" | "downloaded" | "cancelled"> {
  const blob = await (await fetch(dataUrl)).blob();
  const file = new File([blob], filename, { type: blob.type || "image/jpeg" });
  if (detectPlatform() !== "other" && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
      /* fall through to a download */
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "downloaded";
}
