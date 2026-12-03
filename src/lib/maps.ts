// Google Maps link helpers: parse what we can locally, resolve short links via /api/resolve-maps.

export interface ParsedPlace {
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  url: string;
}

const SHORT_HOSTS = ["maps.app.goo.gl", "goo.gl", "g.co"];

export function extractUrl(text: string): string | null {
  const m = text.match(/https?:\/\/[^\s<>"']+/i);
  return m ? m[0].replace(/[).,;]+$/, "") : null;
}

export function isMapsUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    const h = u.hostname.replace(/^www\./, "");
    if (SHORT_HOSTS.includes(h)) return h !== "goo.gl" || u.pathname.startsWith("/maps");
    if (h === "maps.google.com" || /^maps\.google\.[a-z.]+$/.test(h)) return true;
    return /^google\.[a-z.]+$/.test(h) && u.pathname.startsWith("/maps");
  } catch {
    return false;
  }
}

export function isShortMapsUrl(raw: string): boolean {
  try {
    const h = new URL(raw).hostname.replace(/^www\./, "");
    return SHORT_HOSTS.includes(h);
  } catch {
    return false;
  }
}

function clean(s: string): string {
  try {
    s = decodeURIComponent(s.replace(/\+/g, " "));
  } catch {
    s = s.replace(/\+/g, " ");
  }
  return s.replace(/\s+/g, " ").trim();
}

const COORD = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;

/** Split "Name, street, city" into name + address. */
function splitNameAddress(q: string): { name: string; address: string } {
  const parts = q.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length <= 1) return { name: q, address: "" };
  // "123 Main St, City" — first part starts with a number → whole thing is an address
  if (/^\d/.test(parts[0])) return { name: q, address: q };
  return { name: parts[0], address: parts.slice(1).join(", ") };
}

/** Parse a full (non-short) Google Maps URL. */
export function parseMapsUrl(raw: string): ParsedPlace {
  const result: ParsedPlace = { name: "", address: "", lat: null, lng: null, url: raw };
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return result;
  }

  // Consent interstitial wraps the real URL.
  if (u.hostname.startsWith("consent.")) {
    const cont = u.searchParams.get("continue");
    if (cont) return { ...parseMapsUrl(cont), url: cont };
  }

  const path = u.pathname;

  // Precise pin: ...!3d48.8583701!4d2.2944813
  const pin = raw.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (pin) {
    result.lat = parseFloat(pin[1]);
    result.lng = parseFloat(pin[2]);
  } else {
    const at = path.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
    if (at) {
      result.lat = parseFloat(at[1]);
      result.lng = parseFloat(at[2]);
    }
  }

  // /maps/place/<Name>/...
  const placeSeg = path.match(/\/maps\/place\/([^/]+)/);
  if (placeSeg) {
    const q = clean(placeSeg[1]);
    if (!COORD.test(q)) Object.assign(result, splitNameAddress(q));
  }

  // /maps/search/<query>/
  const searchSeg = path.match(/\/maps\/search\/([^/]+)/);
  if (!result.name && searchSeg) {
    const q = clean(searchSeg[1]);
    if (!COORD.test(q)) Object.assign(result, splitNameAddress(q));
  }

  // ?q= / ?query= / ?destination= / ?daddr=
  for (const key of ["q", "query", "destination", "daddr"]) {
    const v = u.searchParams.get(key);
    if (!v) continue;
    const q = clean(v);
    const c = q.match(COORD);
    if (c) {
      if (result.lat == null) {
        result.lat = parseFloat(c[1]);
        result.lng = parseFloat(c[2]);
      }
    } else if (!result.name) {
      Object.assign(result, splitNameAddress(q));
    }
  }

  // ?ll=lat,lng
  const ll = u.searchParams.get("ll");
  if (ll && result.lat == null) {
    const c = ll.match(COORD);
    if (c) {
      result.lat = parseFloat(c[1]);
      result.lng = parseFloat(c[2]);
    }
  }

  if (result.lat != null && (Math.abs(result.lat) > 90 || Math.abs(result.lng ?? 0) > 180)) {
    result.lat = null;
    result.lng = null;
  }
  return result;
}

/** Turn whatever the user pasted (share text or link) into place info. */
export async function resolvePlaceInput(input: string): Promise<ParsedPlace | null> {
  const url = extractUrl(input);
  if (!url || !isMapsUrl(url)) return null;

  // Share sheets often paste "Place Name\nhttps://maps.app.goo.gl/…"
  const leftover = input.replace(url, "").replace(/\s+/g, " ").trim();
  const sharedName = leftover && leftover.length < 120 ? leftover : "";

  let parsed: ParsedPlace;
  if (isShortMapsUrl(url)) {
    try {
      const res = await fetch("/api/resolve-maps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = (await res.json()) as { url?: string; title?: string };
      parsed = data.url ? parseMapsUrl(data.url) : parseMapsUrl(url);
      if (!parsed.name && data.title) Object.assign(parsed, splitNameAddress(data.title));
    } catch {
      parsed = parseMapsUrl(url);
    }
    parsed.url = url; // keep the tidy short link
  } else {
    parsed = parseMapsUrl(url);
  }

  if (sharedName && !parsed.name) parsed.name = sharedName;
  return parsed;
}

export function placeMapsLink(p: { url: string; name: string; lat: number | null; lng: number | null }): string {
  if (p.url) return p.url;
  const q = p.lat != null && p.lng != null ? `${p.lat},${p.lng}` : p.name;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

function stop(p: { name: string; address: string; lat: number | null; lng: number | null }): string {
  if (p.lat != null && p.lng != null) return `${p.lat},${p.lng}`;
  return p.address ? `${p.name}, ${p.address}` : p.name;
}

/**
 * Multi-stop directions for a day (Google allows up to 9 waypoints).
 * "here": no origin, so Google starts from the phone's location and can navigate right away.
 * "first": starts at the first place; Google shows the route but can't navigate from elsewhere.
 */
export function routeLink(
  places: { name: string; address: string; lat: number | null; lng: number | null }[],
  from: "here" | "first",
): string | null {
  if (places.length < (from === "first" ? 2 : 1)) return null;
  const list = from === "first" ? places.slice(0, 11) : places.slice(0, 10);
  const stops = from === "first" ? list.slice(1) : list;
  const destination = stop(stops[stops.length - 1]);
  const waypoints = stops.slice(0, -1).map(stop).join("|");
  const params = new URLSearchParams({ api: "1", destination });
  if (from === "first") params.set("origin", stop(list[0]));
  if (waypoints) params.set("waypoints", waypoints);
  if (from === "here") params.set("dir_action", "navigate");
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}
