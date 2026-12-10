import type { Metadata, Viewport } from "next";
import { DM_Sans, Fraunces, Kanit } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/Providers";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  axes: ["SOFT", "WONK", "opsz"],
  style: ["normal", "italic"],
  display: "swap",
});

// Thai glyphs only (DM Sans and Fraunces have none). Not preloaded: the browser
// fetches it only when Thai text is on screen, so English pages don't pay for it.
const kanit = Kanit({
  subsets: ["thai"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-kanit",
  display: "swap",
  preload: false,
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dmsans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "trawoo! · Plan trips with friends",
  description: "Plan trips with friends. Add places from Google Maps, sort them into days, and edit the plan together.",
  applicationName: "trawoo!",
  appleWebApp: { capable: true, title: "trawoo!", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fraunces.variable} ${dmSans.variable} ${kanit.variable}`}>
      <body className="antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
