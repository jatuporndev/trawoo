"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { CameraOff, Copy, ScanLine, Share2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { inviteUidFrom } from "@/lib/qr";
import { Sheet } from "./Sheet";
import { QrCode } from "./QrCode";
import { Avatar, Segmented, Spinner, Wordmark } from "./ui";
import { useT, type MsgKey } from "@/lib/i18n";

export type QrTab = "code" | "scan";

/** "My code" to show a friend, and a camera scanner to add one. */
export function QrSheet({
  open,
  onClose,
  tab,
  onTab,
  inviteUrl,
  onShare,
}: {
  open: boolean;
  onClose: () => void;
  tab: QrTab;
  onTab: (t: QrTab) => void;
  inviteUrl: string;
  onShare: () => void;
}) {
  const { user, profile } = useAuth();
  const router = useRouter();
  const { t } = useT();
  const canShare = typeof navigator !== "undefined" && "share" in navigator;

  const found = (uid: string) => {
    navigator.vibrate?.(20);
    onClose();
    router.push(`/u/${uid}`);
  };

  return (
    <Sheet open={open} onClose={onClose} title={t("social.qr.title")}>
      <Segmented
        id="qr-tab"
        className="mb-5"
        value={tab}
        onChange={onTab}
        options={[
          ["code", t("social.qr.myCode")],
          ["scan", t("social.qr.scan")],
        ]}
      />

      {tab === "code" ? (
        <div className="mx-auto max-w-[20rem]">
          <div className="card p-5 pb-4 shadow-soft">
            <QrCode
              value={inviteUrl}
              center={
                <span className="grid h-full w-full place-items-center rounded-full bg-paper p-[9%]">
                  <Avatar profile={profile} size={64} className="!h-full !w-full" />
                </span>
              }
            />
            <div className="mt-3 min-w-0 text-center">
              <div className="truncate font-display text-2xl font-semibold leading-tight text-forest">{profile?.displayName}</div>
              <div className="truncate text-sm text-muted">@{profile?.handle}</div>
            </div>
            <div className="mt-4 flex justify-center border-t border-sand pt-3">
              <Wordmark size="text-lg" />
            </div>
          </div>
          <p className="mt-4 text-center text-sm text-muted">{t("social.qr.myCodeHint")}</p>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <button className="btn btn-outline" onClick={onShare}>
              {canShare ? <Share2 size={16} /> : <Copy size={16} />} {canShare ? t("social.qr.shareLink") : t("social.qr.copyLink")}
            </button>
            <button className="btn btn-forest" onClick={() => onTab("scan")}>
              <ScanLine size={16} /> {t("social.qr.scanACode")}
            </button>
          </div>
        </div>
      ) : (
        <Scanner selfUid={user?.uid ?? ""} onFound={found} />
      )}
    </Sheet>
  );
}

// ---------- scanner ----------

interface DetectedCode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedCode[]>;
}
interface BarcodeDetectorCtor {
  new (opts: { formats: string[] }): BarcodeDetectorLike;
  getSupportedFormats(): Promise<string[]>;
}

type CamState = "starting" | "scanning" | "denied" | "unavailable";

const SCAN_EVERY_MS = 180;
const MAX_FRAME = 720; // px on the long side handed to jsQR

function Scanner({ selfUid, onFound }: { selfUid: string; onFound: (uid: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [cam, setCam] = useState<CamState>("starting");
  const { t } = useT();
  const [note, setNote] = useState<MsgKey | "">("");
  const [attempt, setAttempt] = useState(0);
  const onFoundRef = useRef(onFound);
  onFoundRef.current = onFound;

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastText = "";
    setCam("starting");
    setNote("");

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCam("unavailable");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      } catch (e) {
        const name = (e as { name?: string }).name;
        setCam(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unavailable");
        return;
      }
      if (stopped) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play().catch(() => {});

      // The browser's own detector where it has one (Chrome on Android), jsQR elsewhere (iOS Safari).
      let detector: BarcodeDetectorLike | null = null;
      const BD = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
      if (BD) {
        try {
          if ((await BD.getSupportedFormats()).includes("qr_code")) detector = new BD({ formats: ["qr_code"] });
        } catch {
          detector = null;
        }
      }
      const jsQR = detector ? null : (await import("jsqr")).default;
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (stopped) return;
      setCam("scanning");

      const read = async (): Promise<string> => {
        if (video.readyState < 2 || !video.videoWidth) return "";
        if (detector) return (await detector.detect(video))[0]?.rawValue ?? "";
        if (!jsQR || !ctx) return "";
        const scale = Math.min(1, MAX_FRAME / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        return jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" })?.data ?? "";
      };

      const tick = async () => {
        if (stopped) return;
        let text = "";
        try {
          text = await read();
        } catch {
          /* a bad frame; try the next one */
        }
        if (stopped) return;
        if (text && text !== lastText) {
          lastText = text;
          const uid = inviteUidFrom(text);
          if (uid && uid === selfUid) setNote("social.qr.ownCode");
          else if (uid) {
            stopped = true;
            onFoundRef.current(uid);
            return;
          } else setNote("social.qr.notOurs");
        }
        timer = setTimeout(tick, SCAN_EVERY_MS);
      };
      tick();
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [attempt, selfUid]);

  return (
    <div className="mx-auto max-w-[20rem]">
      <div className="relative aspect-square overflow-hidden rounded-2xl bg-ink">
        <video ref={videoRef} className="h-full w-full object-cover" playsInline muted autoPlay />

        {cam === "scanning" && (
          <>
            {/* Viewfinder: four rounded corners and a sweeping line */}
            <div className="pointer-events-none absolute inset-[14%]">
              {[
                "left-0 top-0 border-l-[3px] border-t-[3px] rounded-tl-2xl",
                "right-0 top-0 border-r-[3px] border-t-[3px] rounded-tr-2xl",
                "bottom-0 left-0 border-b-[3px] border-l-[3px] rounded-bl-2xl",
                "bottom-0 right-0 border-b-[3px] border-r-[3px] rounded-br-2xl",
              ].map((c) => (
                <span key={c} className={`absolute h-9 w-9 border-paper ${c}`} />
              ))}
              <motion.span
                className="absolute inset-x-3 h-0.5 rounded-full bg-pink"
                initial={{ top: "8%" }}
                animate={{ top: ["8%", "92%"] }}
                transition={{ duration: 1.8, ease: "easeInOut", repeat: Infinity, repeatType: "mirror" }}
              />
            </div>
          </>
        )}

        {cam === "starting" && (
          <div className="absolute inset-0 grid place-items-center text-cream">
            <Spinner />
          </div>
        )}

        {(cam === "denied" || cam === "unavailable") && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-7 text-center text-cream">
            <CameraOff size={28} />
            <p className="text-[15px] leading-snug">
              {cam === "denied"
                ? t("social.qr.camDenied")
                : t("social.qr.camUnavailable")}
            </p>
            {cam === "denied" && (
              <button className="btn btn-sm bg-paper text-forest" onClick={() => setAttempt((n) => n + 1)}>
                {t("common.tryAgain")}
              </button>
            )}
          </div>
        )}
      </div>
      <p className={`mt-4 min-h-5 text-center text-sm ${note ? "font-semibold text-pink-deep" : "text-muted"}`} aria-live="polite">
        {t(note || "social.qr.point")}
      </p>
    </div>
  );
}
