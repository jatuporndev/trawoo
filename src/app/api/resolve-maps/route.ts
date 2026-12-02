import { NextResponse } from "next/server";

// Resolves Google Maps short links (maps.app.goo.gl/…) to their full URL so the
// client can read the place name and coordinates. Only Google hosts are ever
// fetched, redirects are followed manually and re-checked at every hop.

export const runtime = "nodejs";

const ALLOWED = [
  /^maps\.app\.goo\.gl$/,
  /^goo\.gl$/,
  /^g\.co$/,
  /^(www\.)?google\.[a-z.]{2,6}$/,
  /^maps\.google\.[a-z.]{2,6}$/,
  /^consent\.google\.[a-z.]{2,6}$/,
];

function allowed(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return null;
    if (u.port && u.port !== "443") return null;
    return ALLOWED.some((r) => r.test(u.hostname)) ? u : null;
  } catch {
    return null;
  }
}

function isFinal(u: URL) {
  return /google\./.test(u.hostname) && u.pathname.startsWith("/maps") && !u.hostname.startsWith("consent.");
}

export async function POST(req: Request) {
  let body: { url?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  if (typeof body.url !== "string" || body.url.length > 500) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  let current = allowed(body.url);
  if (!current) return NextResponse.json({ error: "not_allowed" }, { status: 400 });

  let title = "";
  for (let hop = 0; hop < 6; hop++) {
    if (isFinal(current)) break;
    const res = await fetch(current, {
      redirect: "manual",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; trawoo-link-resolver)" },
      signal: AbortSignal.timeout(5000),
    }).catch(() => null);
    if (!res) break;

    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) {
      const next = allowed(new URL(loc, current).toString());
      if (!next) break;
      // consent.google.com/?continue=<real maps url>
      const cont = next.hostname.startsWith("consent.") ? next.searchParams.get("continue") : null;
      current = (cont && allowed(cont)) || next;
      continue;
    }

    if (res.ok) {
      const html = (await res.text()).slice(0, 200_000);
      const og = html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i);
      if (og) title = og[1].replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
    }
    break;
  }

  return NextResponse.json(
    { url: current.toString(), title },
    { headers: { "Cache-Control": "public, max-age=86400" } },
  );
}
