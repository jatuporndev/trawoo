"use client";

import { useEffect, useRef, useState } from "react";
import { ImageUp, Lock, QrCode, TriangleAlert } from "lucide-react";
import { removePayQr, savePayQr } from "@/lib/db";
import { preparePayQrImage } from "@/lib/image";
import { ConfirmSheet, Sheet } from "./Sheet";
import { Spinner } from "./ui";
import { useToast } from "./Toast";
import { useT, type MsgKey } from "@/lib/i18n";

/** Error codes thrown by preparePayQrImage. */
const IMAGE_ERRORS: Record<string, MsgKey> = {
  not_image: "social.payQr.err.notImage",
  cant_open: "social.payQr.err.cantOpen",
  cant_process: "social.payQr.err.cantProcess",
  too_large: "social.payQr.err.tooLarge",
};

/** Upload, change or remove your PromptPay QR, so friends and your crews can pay you back. */
export function PayQrSheet({
  open,
  onClose,
  uid,
  current,
  tripIds,
}: {
  open: boolean;
  onClose: () => void;
  uid: string;
  current: string | null;
  tripIds: string[];
}) {
  const toast = useToast();
  const { t } = useT();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ dataUrl: string; foundQr: boolean } | null>(null);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPending(null);
    setError("");
  }, [open]);

  const pick = () => fileRef.current?.click();

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    setError("");
    try {
      setPending(await preparePayQrImage(file));
    } catch (e) {
      setError(t(IMAGE_ERRORS[(e as Error).message] ?? "social.payQr.err.generic"));
    } finally {
      setReading(false);
      if (fileRef.current) fileRef.current.value = ""; // picking the same file again still fires
    }
  };

  const save = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await savePayQr(uid, pending.dataUrl, tripIds);
      toast({ text: t("social.payQr.saved") });
      onClose();
    } catch (e) {
      console.error(e);
      setError(t("social.payQr.couldntSave"));
    } finally {
      setBusy(false);
    }
  };

  const shown = pending?.dataUrl ?? current;

  const footer = pending ? (
    <div className="grid grid-cols-2 gap-2.5">
      <button className="btn btn-outline" onClick={() => setPending(null)} disabled={busy}>
        {t("common.cancel")}
      </button>
      <button className="btn btn-pink" onClick={save} disabled={busy}>
        {busy ? t("common.saving") : t("common.save")}
      </button>
    </div>
  ) : current ? (
    <div className="grid grid-cols-2 gap-2.5">
      <button className="btn btn-ghost !text-pink-deep" onClick={() => setRemoving(true)}>
        {t("common.remove")}
      </button>
      <button className="btn btn-forest" onClick={pick} disabled={reading}>
        <ImageUp size={16} /> {t("social.payQr.change")}
      </button>
    </div>
  ) : (
    <button className="btn btn-forest w-full" onClick={pick} disabled={reading}>
      <ImageUp size={16} /> {t("social.payQr.upload")}
    </button>
  );

  return (
    <>
      <Sheet open={open} onClose={onClose} title="PromptPay QR" footer={footer}>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
        <div className="mx-auto max-w-[20rem] pt-1">
          {shown && !reading ? (
            <div className="card p-4 shadow-soft">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={shown} alt={t("social.payQr.alt")} className="mx-auto max-h-[60dvh] w-auto max-w-full rounded-xl object-contain" />
            </div>
          ) : (
            <button
              onClick={pick}
              disabled={reading}
              className="grid aspect-square w-full place-items-center rounded-2xl border-2 border-dashed border-sand-deep bg-cream/60 px-8 text-center transition-colors hover:border-forest-3"
            >
              {reading ? (
                <span className="flex flex-col items-center gap-3 text-forest">
                  <Spinner />
                  <span className="text-sm font-semibold">{t("social.payQr.finding")}</span>
                </span>
              ) : (
                <span className="flex flex-col items-center gap-2">
                  <span className="mb-1 grid h-12 w-12 place-items-center rounded-2xl bg-moss text-forest">
                    <QrCode size={24} />
                  </span>
                  <span className="text-[15px] font-semibold text-forest">{t("social.payQr.addTitle")}</span>
                  <span className="text-[13px] text-muted">{t("social.payQr.addHint")}</span>
                </span>
              )}
            </button>
          )}

          {error ? (
            <p className="mt-3 text-center text-sm font-semibold text-pink-deep">{error}</p>
          ) : pending && !pending.foundQr ? (
            <p className="mt-3 flex items-start justify-center gap-1.5 text-center text-sm font-semibold text-pink-deep">
              <TriangleAlert size={16} className="mt-0.5 shrink-0" />
              {t("social.payQr.noQrFound")}
            </p>
          ) : null}

          <p className="mt-4 flex items-start justify-center gap-1.5 text-center text-[13px] text-muted">
            <Lock size={13} className="mt-0.5 shrink-0" />
            {t("social.payQr.privacy")}
          </p>
        </div>
      </Sheet>

      <ConfirmSheet
        open={removing}
        onClose={() => setRemoving(false)}
        title={t("social.payQr.removeTitle")}
        body={t("social.payQr.removeBody")}
        confirmLabel={t("common.remove")}
        onConfirm={async () => {
          await removePayQr(uid, tripIds);
          toast({ text: t("social.payQr.removed") });
          onClose();
        }}
      />
    </>
  );
}
