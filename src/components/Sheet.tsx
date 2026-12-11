"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useDragControls } from "motion/react";
import { X } from "lucide-react";
import { useMediaQuery } from "@/lib/hooks";
import { useT } from "@/lib/i18n";

// Open sheets can stack (e.g. Split costs, then a place on top) and close in
// any order, so count them: the page scrolls again only when the last one closes.
// Saving and restoring body.overflow per sheet left it stuck on "hidden".
let locks = 0;
function lockScroll() {
  if (locks++ === 0) document.body.style.overflow = "hidden";
  return () => {
    locks = Math.max(0, locks - 1);
    if (locks === 0) document.body.style.overflow = "";
  };
}

/**
 * Bottom sheet on phones, centered dialog on desktop.
 * Drag the grabber down to dismiss on mobile.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  wide = false,
  tall = false,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  tall?: boolean; // keep a steady height, e.g. so switching tabs doesn't make it jump
}) {
  const desktop = useMediaQuery("(min-width: 768px)");
  const drag = useDragControls();
  const { t } = useT();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Latest onClose without re-running the effects (it's often a new arrow each render)
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    window.addEventListener("keydown", onKey);
    const unlock = lockScroll();
    return () => {
      window.removeEventListener("keydown", onKey);
      unlock();
    };
  }, [open]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center md:items-center md:p-6" role="dialog" aria-modal>
          <motion.div
            className="absolute inset-0 bg-ink/40"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            className={`relative flex max-h-[92dvh] w-full flex-col overflow-hidden bg-paper shadow-lift md:max-h-[86dvh] md:rounded-2xl ${
              wide ? "md:max-w-2xl" : "md:max-w-lg"
            } ${tall ? "min-h-[75dvh] md:min-h-[min(36rem,86dvh)]" : ""} rounded-t-2xl`}
            initial={desktop ? { opacity: 0, scale: 0.94, y: 12 } : { y: "100%" }}
            animate={desktop ? { opacity: 1, scale: 1, y: 0 } : { y: 0 }}
            exit={desktop ? { opacity: 0, scale: 0.96, y: 8 } : { y: "100%" }}
            transition={{ type: "spring", stiffness: 420, damping: 38 }}
            drag={desktop ? false : "y"}
            dragControls={drag}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 120 || info.velocity.y > 600) onClose();
            }}
          >
            <div
              className="flex shrink-0 cursor-grab touch-none flex-col items-center pt-2.5 md:hidden"
              onPointerDown={(e) => drag.start(e)}
            >
              <span className="h-1.5 w-11 rounded-full bg-sand-deep" />
            </div>
            {title !== undefined && (
              <div
                className="flex shrink-0 items-center justify-between gap-3 px-5 pb-2 pt-3 md:px-7 md:pt-6"
                onPointerDown={(e) => !desktop && drag.start(e)}
              >
                <h2 className="line-clamp-2 font-display text-2xl font-semibold leading-tight text-forest">{title}</h2>
                <button className="icon-btn -mr-2 shrink-0" onClick={onClose} aria-label={t("common.close")}>
                  <X size={20} />
                </button>
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 md:px-7">{children}</div>
            {footer && (
              <div className="shrink-0 border-t border-sand bg-paper px-5 pb-safe pt-3 md:px-7 md:pb-5">{footer}</div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Small confirm dialog built on Sheet (no native confirm()). */
export function ConfirmSheet({
  open,
  onClose,
  title,
  body,
  confirmLabel,
  danger = true,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  body?: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void> | void;
}) {
  const [busy, setBusy] = useState(false);
  const { t } = useT();
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {body && <p className="text-[15px] text-muted">{body}</p>}
      <div className="mt-6 flex gap-3">
        <button className="btn btn-outline flex-1" onClick={onClose}>
          {t("common.cancel")}
        </button>
        <button
          className={`btn flex-1 ${danger ? "btn-pink" : "btn-forest"}`}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onConfirm();
              onClose();
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "…" : confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}
