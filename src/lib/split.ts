import type { Expense, Payment, Place, Treat } from "./types";

export type { Treat };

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

/** `amount` satang split evenly between `who`. Leftover satang go to the payer first, so they absorb the rounding. */
function splitEven(amount: number, who: string[], payer: string): Map<string, number> {
  const out = new Map<string, number>();
  if (!who.length || amount <= 0) return out;
  const base = Math.floor(amount / who.length);
  const extra = amount - base * who.length;
  const order = who.includes(payer) ? [payer, ...who.filter((w) => w !== payer)] : who;
  order.forEach((w, i) => out.set(w, base + (i < extra ? 1 : 0)));
  return out;
}

/** Each sharer's part of one expense, in satang, ignoring any treats. */
export function shares(e: Pick<Expense, "amount" | "paidBy" | "splitWith">, crew: string[]): Map<string, number> {
  return splitEven(toSatang(e.amount), sharers(e, crew), e.paidBy);
}


/** Satang each treat covers out of `total`, in order, never more than what's left of the bill. */
export function treatAmounts(treats: Treat[], total: number): { by: string; amount: number }[] {
  const bill = Math.max(0, total);
  let left = bill;
  return treats.map((t) => {
    const want = t.pct != null ? Math.round((bill * Math.min(100, Math.max(0, t.pct))) / 100) : Math.max(0, toSatang(t.baht ?? 0));
    const amount = Math.min(want, left);
    left -= amount;
    return { by: t.by, amount };
  });
}

/**
 * `amount` spread over `weights` in proportion, exactly (largest remainder).
 * No piece is ever more than its weight while amount <= the sum of weights.
 */
export function spread(amount: number, weights: number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0);
  if (amount <= 0 || total <= 0) return weights.map(() => 0);
  const A = BigInt(amount);
  const W = BigInt(total);
  const base = weights.map((w) => (A * BigInt(w)) / W);
  const rest = weights.map((w, i) => ({ i, r: (A * BigInt(w)) % W }));
  let left = A - base.reduce((a, b) => a + b, 0n);
  rest.sort((a, b) => (b.r > a.r ? 1 : b.r < a.r ? -1 : a.i - b.i));
  for (const { i } of rest) {
    if (left <= 0n) break;
    base[i] += 1n;
    left -= 1n;
  }
  return base.map(Number);
}

export interface Allocation {
  parts: Map<string, Map<string, number>>; // expense id → who → satang (their share, treats included)
  treated: Map<string, number>; // who → satang they covered for others
}

/**
 * Everyone's part of every counted cost (one with a payer and something to
 * split), treats included. A place's treats cover all its costs together, in
 * proportion to each cost; a cost's own treats (other costs) cover just it.
 */
export function allocate(expenses: Expense[], crew: string[], places: Pick<Place, "id" | "treats">[] = []): Allocation {
  const parts = new Map<string, Map<string, number>>();
  const treated = new Map<string, number>();
  const placeTreats = new Map(places.filter((p) => p.treats?.length).map((p) => [p.id, p.treats!]));
  const groups = new Map<string, { treats: Treat[]; costs: Expense[] }>();

  for (const e of expenses) {
    if (!e.paidBy || toSatang(e.amount) <= 0 || !sharers(e, crew).length) continue; // not counted yet
    const fromPlace = e.placeId ? placeTreats.get(e.placeId) : undefined;
    const treats = fromPlace ?? (e.treats?.length ? e.treats : undefined);
    if (!treats) {
      parts.set(e.id, shares(e, crew));
      continue;
    }
    const key = fromPlace ? `place:${e.placeId}` : `cost:${e.id}`;
    const g = groups.get(key) ?? { treats, costs: [] };
    g.costs.push(e);
    groups.set(key, g);
  }

  for (const { treats, costs } of groups.values()) {
    const amounts = costs.map((e) => toSatang(e.amount));
    const room = [...amounts]; // what's still uncovered on each cost
    const covered = costs.map(() => new Map<string, number>());
    for (const t of treatAmounts(treats, amounts.reduce((a, b) => a + b, 0))) {
      if (!t.amount) continue;
      spread(t.amount, room).forEach((v, i) => {
        if (!v) return;
        room[i] -= v;
        covered[i].set(t.by, (covered[i].get(t.by) ?? 0) + v);
      });
      treated.set(t.by, (treated.get(t.by) ?? 0) + t.amount);
    }
    costs.forEach((e, i) => {
      const mine = splitEven(room[i], sharers(e, crew), e.paidBy);
      covered[i].forEach((v, w) => mine.set(w, (mine.get(w) ?? 0) + v));
      parts.set(e.id, mine);
    });
  }
  return { parts, treated };
}

export function computeBalances(expenses: Expense[], payments: Payment[], crew: string[], places: Pick<Place, "id" | "treats">[] = []): Balance[] {
  const rows = new Map<string, Balance>();
  const row = (uid: string) => {
    let r = rows.get(uid);
    if (!r) rows.set(uid, (r = { uid, paid: 0, share: 0, net: 0 }));
    return r;
  };
  crew.forEach(row);

  const { parts } = allocate(expenses, crew, places); // costs with no payer yet are left out
  for (const e of expenses) {
    const mine = parts.get(e.id);
    if (!mine) continue;
    row(e.paidBy).paid += toSatang(e.amount);
    mine.forEach((v, w) => (row(w).share += v));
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
