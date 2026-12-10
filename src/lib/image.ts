"use client";

/** Firestore documents cap at 1 MiB; keep the base64 well under that. */
const MAX_CHARS = 250_000; // ~180 KB of JPEG; every trip keeps its own copy
const FIND_SIDE = 1200; // px, long side of the copy we search for the code
// px, long side of the saved picture. Big enough that the code in a full
// bank-app screenshot stays scannable while the name and bank stay readable.
const SAVE_SIDE = 960;

interface Picture {
  width: number;
  height: number;
  source: CanvasImageSource;
  close(): void;
}

async function loadPicture(file: File): Promise<Picture> {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file);
      return { width: bmp.width, height: bmp.height, source: bmp, close: () => bmp.close() };
    } catch {
      /* fall back to <img> */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight, source: img, close: () => {} };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Turns any picture of a PromptPay QR (a bank-app screenshot, a photo of a
 * stand) into a small JPEG data URL. The whole picture is kept, uncropped, so
 * the payee's name and bank printed around the code still show. We only look
 * for the code to warn when there doesn't seem to be one.
 * Throws Error with a code: not_image, cant_open, cant_process or too_large.
 */
export async function preparePayQrImage(file: File): Promise<{ dataUrl: string; foundQr: boolean }> {
  if (!file.type.startsWith("image/")) throw new Error("not_image");
  let pic: Picture;
  try {
    pic = await loadPicture(file);
  } catch {
    throw new Error("cant_open");
  }

  try {
    const { width: W, height: H } = pic;

    // 1. Look for the code on a smaller copy.
    const s = Math.min(1, FIND_SIDE / Math.max(W, H));
    const find = document.createElement("canvas");
    find.width = Math.max(1, Math.round(W * s));
    find.height = Math.max(1, Math.round(H * s));
    const fctx = find.getContext("2d", { willReadFrequently: true });
    let hit: { location: Record<string, { x: number; y: number }> } | null = null;
    if (fctx) {
      fctx.fillStyle = "#fff";
      fctx.fillRect(0, 0, find.width, find.height);
      fctx.drawImage(pic.source, 0, 0, find.width, find.height);
      const jsQR = (await import("jsqr")).default;
      const img = fctx.getImageData(0, 0, find.width, find.height);
      hit = jsQR(img.data, img.width, img.height, { inversionAttempts: "attemptBoth" });
    }

    // 2. Shrink until it fits.
    const crop = { x: 0, y: 0, w: W, h: H };
    let scale = Math.min(1, SAVE_SIDE / Math.max(W, H));
    let quality = 0.85;
    const out = document.createElement("canvas");
    const octx = out.getContext("2d");
    if (!octx) throw new Error("cant_process");
    for (let i = 0; i < 12; i++) {
      out.width = Math.max(1, Math.round(crop.w * scale));
      out.height = Math.max(1, Math.round(crop.h * scale));
      octx.fillStyle = "#fff";
      octx.fillRect(0, 0, out.width, out.height);
      octx.imageSmoothingQuality = "high";
      octx.drawImage(pic.source, crop.x, crop.y, crop.w, crop.h, 0, 0, out.width, out.height);
      const dataUrl = out.toDataURL("image/jpeg", quality);
      if (dataUrl.length <= MAX_CHARS) return { dataUrl, foundQr: !!hit };
      if (quality > 0.65) quality -= 0.1;
      else scale *= 0.8;
    }
    throw new Error("too_large");
  } finally {
    pic.close();
  }
}
