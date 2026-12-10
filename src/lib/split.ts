import type { Expense, Payment, Place } from "./types";

/**
 * Splitting costs. All maths is in satang (integers), so nothing drifts.
 *
 * An expense is paid by `paidBy` and shared by `splitWith` (empty = the whole
 * crew, as it is now). A payment is money `from` → `to` that settles a debt.
 */

export interface Balance {
  uid: string;
  paid: number; // satang paid for costs
  share: number; // satang of costs that are theirs
  net: number; // + gets money back, - owes
}

export interface Transfer {
  from: string;
  to: string;
  amount: number; // satang
}

export const toSatang = (baht: number) => Math.round(baht * 100);
export const toBaht = (satang: number) => satang / 100;

/** Who the expense is shared by. */
export function sharers(e: Pick<Expense, "splitWith">, crew: string[]): string[] {
  return [...new Set(e.splitWith.length ? e.splitWith : crew)].sort();
}

/** Each sharer's part of one expense, in satang. Leftover satang go to the payer first, so they absorb the rounding. */
export function shares(e: Pick<Expense, "amount" | "paidBy" | "splitWith">, crew: string[]): Map<string, number> {
  const out = new Map<string, number>();
  const amount = toSatang(e.amount);
  const who = sharers(e, crew);
  if (!who.length || amount <= 0) return out;
  const base = Math.floor(amount / who.length);
  const extra = amount - base * who.length;
  const order = who.includes(e.paidBy) ? [e.paidBy, ...who.filter((w) => w !== e.paidBy)] : who;
  order.forEach((w, i) => out.set(w, base + (i < extra ? 1 : 0)));
  return out;
}

export function computeBalances(expenses: Expense[], payments: Payment[], crew: string[]): Balance[] {
  const rows = new Map<string, Balance>();
  const row = (uid: string) => {
    let r = rows.get(uid);
    if (!r) rows.set(uid, (r = { uid, paid: 0, share: 0, net: 0 }));
    return r;
  };
  crew.forEach(row);

  for (const e of expenses) {
    if (!e.paidBy) continue; // no payer yet: left out until someone sets it
    const parts = shares(e, crew);
    if (!parts.size) continue;
    row(e.paidBy).paid += toSatang(e.amount);
    parts.forEach((v, w) => (row(w).share += v));
  }

  rows.forEach((r) => (r.net = r.paid - r.share));
  for (const p of payments) {
    const amount = toSatang(p.amount);
    row(p.from).net += amount; // paying someone back moves you toward even
    row(p.to).net -= amount;
  }

  return [...rows.values()];
}

/** The fewest transfers that settle everyone: biggest debtor pays biggest creditor, repeat. */
export function settleUp(balances: Balance[]): Transfer[] {
  const owe = balances.filter((b) => b.net < 0).map((b) => ({ uid: b.uid, left: -b.net }));
  const get = balances.filter((b) => b.net > 0).map((b) => ({ uid: b.uid, left: b.net }));
  const out: Transfer[] = [];
  while (owe.length && get.length) {
    owe.sort((a, b) => b.left - a.left || a.uid.localeCompare(b.uid));
    get.sort((a, b) => b.left - a.left || a.uid.localeCompare(b.uid));
    const d = owe[0];
    const c = get[0];
    const amount = Math.min(d.left, c.left);
    out.push({ from: d.uid, to: c.uid, amount });
    d.left -= amount;
    c.left -= amount;
    if (!d.left) owe.shift();
    if (!c.left) get.shift();
  }
  return out;
}

/**
 * The document id for marking a transfer as paid. Everyone looking at the same
 * state gets the same id, so if the payer taps "I've paid" and the payee taps
 * "Got it" for the same transfer, the second write hits an existing document
 * (payments can't be updated) and is refused instead of counting twice.
 */
export function paymentId(t: Transfer, payments: Pick<Payment, "id">[]): string {
  const seen = payments.map((p) => p.id).sort().join(",");
  let h = 0x811c9dc5; // FNV-1a, 32-bit
  for (let i = 0; i < seen.length; i++) {
    h ^= seen.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${t.from}-${t.to}-${t.amount}-${(h >>> 0).toString(36)}`;
}

/** The "other costs" bucket: costs with no place, or whose place was deleted. */
export const OTHER_BUCKET = "_other";

export interface CostBucket {
  id: string; // a place id, or OTHER_BUCKET
  emoji: string;
  name: string;
  date: string; // the place's day ("" = none)
  total: number; // baht
  count: number;
}

/** Costs grouped by place, in itinerary order, with "Other costs" last. */
export function costBuckets(places: Place[], expenses: Expense[]) {
  const ids = new Set(places.map((p) => p.id));
  const bucketOf = (e: Expense) => (e.placeId && ids.has(e.placeId) ? e.placeId : OTHER_BUCKET);
  const sums = new Map<string, { total: number; count: number }>();
  expenses.forEach((e) => {
    const k = bucketOf(e);
    const s = sums.get(k) ?? { total: 0, count: 0 };
    sums.set(k, { total: s.total + e.amount, count: s.count + 1 });
  });
  const list: CostBucket[] = places
    .filter((p) => sums.has(p.id))
    .map((p) => ({ id: p.id, emoji: p.emoji, name: p.name, date: p.date, ...sums.get(p.id)! }));
  if (sums.has(OTHER_BUCKET)) list.push({ id: OTHER_BUCKET, emoji: "", name: "Other costs", date: "", ...sums.get(OTHER_BUCKET)! });
  return { list, bucketOf };
}
