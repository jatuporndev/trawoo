import { encode } from "uqr";

/**
 * Geometry for a themed QR code: round dots, rounded finder "eyes" and a clear
 * square in the middle for an avatar. Error correction is H (about 30% of the
 * code can be lost), so the cleared middle and the round dots still scan.
 */
export interface QrShape {
  size: number; // modules per side
  dots: [number, number][]; // [x, y] of each dark data module, finder areas left out
  eyes: [number, number][]; // top-left corner of each 7×7 finder pattern
  hole: { start: number; size: number }; // the cleared middle square, in modules
}

export function qrShape(text: string): QrShape {
  const { data, size } = encode(text, { ecc: "H", border: 0 });

  // About a quarter of the width, odd so it sits exactly on the centre module.
  let holeSize = Math.round(size * 0.26);
  if (holeSize % 2 === 0) holeSize += 1;
  const holeStart = (size - holeSize) / 2;

  const inEye = (x: number, y: number) =>
    (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7);
  const inHole = (x: number, y: number) =>
    x >= holeStart && x < holeStart + holeSize && y >= holeStart && y < holeStart + holeSize;

  const dots: [number, number][] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (data[y][x] && !inEye(x, y) && !inHole(x, y)) dots.push([x, y]);
    }
  }

  return {
    size,
    dots,
    eyes: [
      [0, 0],
      [size - 7, 0],
      [0, size - 7],
    ],
    hole: { start: holeStart, size: holeSize },
  };
}

/** The /u/{uid} id in a scanned code, if it is one of this site's invite links. */
export function inviteUidFrom(text: string): string | null {
  try {
    const u = new URL(text.trim());
    if (u.host !== window.location.host) return null;
    const m = u.pathname.match(/^\/u\/([A-Za-z0-9_-]{6,128})\/?$/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}
