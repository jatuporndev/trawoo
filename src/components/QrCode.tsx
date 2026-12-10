"use client";

import { useMemo, type ReactNode } from "react";
import { qrShape } from "@/lib/qr";
import { useT } from "@/lib/i18n";

const QUIET = 2; // white margin, in modules (the card around it adds more)
const DOT_R = 0.46; // tested with jsQR: rounder dots than this stop scanning at small sizes

/**
 * A QR code in the trawoo! style: forest dots, rounded eyes and an optional
 * badge (e.g. an avatar) in the cleared middle.
 */
export function QrCode({ value, center, className = "" }: { value: string; center?: ReactNode; className?: string }) {
  const { t } = useT();
  const shape = useMemo(() => qrShape(value), [value]);
  const view = shape.size + QUIET * 2;
  const holePct = (shape.hole.size / view) * 100;

  return (
    <div className={`relative aspect-square w-full ${className}`}>
      <svg viewBox={`${-QUIET} ${-QUIET} ${view} ${view}`} className="h-full w-full" role="img" aria-label={t("social.qr.aria")}>
        <rect x={-QUIET} y={-QUIET} width={view} height={view} fill="var(--color-paper)" />
        <g fill="var(--color-forest)">
          {shape.dots.map(([x, y]) => (
            <circle key={`${x}.${y}`} cx={x + 0.5} cy={y + 0.5} r={DOT_R} />
          ))}
          {shape.eyes.map(([x, y]) => (
            <g key={`${x}.${y}`}>
              <path
                fillRule="evenodd"
                d={`${roundedRect(x, y, 7, 7, 2.1)} ${roundedRect(x + 1, y + 1, 5, 5, 1.4)}`}
              />
              <rect x={x + 2} y={y + 2} width={3} height={3} rx={0.9} />
            </g>
          ))}
        </g>
      </svg>
      {center && (
        <div
          className="absolute left-1/2 top-1/2 grid -translate-x-1/2 -translate-y-1/2 place-items-center"
          style={{ width: `${holePct}%`, height: `${holePct}%` }}
        >
          {center}
        </div>
      )}
    </div>
  );
}

function roundedRect(x: number, y: number, w: number, h: number, r: number) {
  return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`;
}
