import { describe, expect, it } from "vitest";
import {
  OTHER_BUCKET,
  computeBalances,
  costBuckets,
  paymentId,
  settleUp,
  shares,
  sharers,
  toBaht,
  toSatang,
  type Balance,
  type Transfer,
} from "./split";
import type { Expense, Payment, Place } from "./types";

// ---------- helpers ----------

let seq = 0;
function cost(amount: number, paidBy: string, splitWith: string[] = [], placeId = ""): Expense {
  return { id: `e${++seq}`, amount, label: "", placeId, paidBy, splitWith, createdBy: paidBy } as Expense;
}
function paid(from: string, to: string, amount: number): Payment {
  return { id: `p${++seq}`, from, to, amount, scope: "", createdBy: from } as Payment;
}
function place(id: string, name = id, emoji = "", date = ""): Place {
  return { id, name, emoji, date } as Place;
}
const net = (bs: Balance[]) => Object.fromEntries(bs.map((b) => [b.uid, b.net]));
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Applies the transfers as payments and returns everyone's balance afterwards. */
function afterPaying(expenses: Expense[], payments: Payment[], crew: string[], transfers: Transfer[]) {
  const more = transfers.map((t) => paid(t.from, t.to, toBaht(t.amount)));
  return computeBalances(expenses, [...payments, ...more], crew);
}

/** Small seeded PRNG so failures can be replayed. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- units ----------

describe("toSatang / toBaht", () => {
  it("converts whole and fractional baht", () => {
    expect(toSatang(100)).toBe(10000);
    expect(toSatang(0.01)).toBe(1);
    expect(toSatang(19.99)).toBe(1999);
    expect(toBaht(1999)).toBe(19.99);
  });

  it("is not thrown off by float error", () => {
    expect(toSatang(0.1 + 0.2)).toBe(30);
    expect(toSatang(1.15)).toBe(115); // 1.15 * 100 = 114.99999…
    expect(toSatang(4.35)).toBe(435);
  });

  it("round-trips every satang amount a transfer can carry", () => {
    for (let s = 0; s <= 200_000; s++) expect(toSatang(toBaht(s))).toBe(s);
  });
});

describe("sharers", () => {
  it("is the whole crew when splitWith is empty", () => {
    expect(sharers({ splitWith: [] }, ["c", "a", "b"])).toEqual(["a", "b", "c"]);
  });

  it("is only the people picked, deduplicated and sorted", () => {
    expect(sharers({ splitWith: ["b", "a", "b"] }, ["a", "b", "c"])).toEqual(["a", "b"]);
  });

  it("keeps someone who has since left the crew", () => {
    expect(sharers({ splitWith: ["gone", "a"] }, ["a", "b"])).toEqual(["a", "gone"]);
  });
});

describe("shares", () => {
  it("splits evenly when it divides", () => {
    expect(Object.fromEntries(shares(cost(300, "a"), ["a", "b", "c"]))).toEqual({ a: 10000, b: 10000, c: 10000 });
  });

  it("gives leftover satang to the payer first", () => {
    // ฿100 / 3 = 3333.33… satang: the payer takes the extra satang.
    expect(Object.fromEntries(shares(cost(100, "b"), ["a", "b", "c"]))).toEqual({ a: 3333, b: 3334, c: 3333 });
  });

  it("spreads several leftover satang: payer, then the others in order", () => {
    // 0.05 baht = 5 satang over 3 people → 1 each + 2 extra.
    expect(Object.fromEntries(shares(cost(0.05, "c"), ["a", "b", "c"]))).toEqual({ a: 2, b: 1, c: 2 });
  });

  it("works when the payer isn't one of the sharers", () => {
    const s = shares(cost(100, "a", ["b", "c", "d"]), ["a", "b", "c", "d"]);
    expect(s.has("a")).toBe(false);
    expect(Object.fromEntries(s)).toEqual({ b: 3334, c: 3333, d: 3333 });
  });

  it("is empty for nothing to split", () => {
    expect(shares(cost(0, "a"), ["a"]).size).toBe(0);
    expect(shares(cost(-5, "a"), ["a"]).size).toBe(0);
    expect(shares(cost(10, "a"), []).size).toBe(0);
  });

  it("always adds up to the exact amount", () => {
    const r = rng(1);
    for (let i = 0; i < 5000; i++) {
      const n = 1 + Math.floor(r() * 12);
      const crew = Array.from({ length: n }, (_, k) => `u${k}`);
      const amount = Math.round(r() * 1_000_000) / 100;
      const s = shares(cost(amount, crew[Math.floor(r() * n)]), crew);
      expect(sum([...s.values()])).toBe(toSatang(amount));
      const parts = [...s.values()];
      expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1); // nobody pays more than 1 satang extra
    }
  });
});

describe("computeBalances", () => {
  const crew = ["a", "b", "c"];

  it("starts everyone in the crew at zero", () => {
    expect(net(computeBalances([], [], crew))).toEqual({ a: 0, b: 0, c: 0 });
  });

  it("payer is owed everyone else's share", () => {
    const b = computeBalances([cost(300, "a")], [], crew);
    expect(net(b)).toEqual({ a: 20000, b: -10000, c: -10000 });
    expect(b.find((x) => x.uid === "a")).toMatchObject({ paid: 30000, share: 10000 });
  });

  it("nets costs paid by different people against each other", () => {
    // ฿390 total, ฿130 each: a paid 300 (+170), b paid 90 (−40), c paid nothing (−130).
    const b = computeBalances([cost(300, "a"), cost(90, "b")], [], crew);
    expect(net(b)).toEqual({ a: 17000, b: -4000, c: -13000 });
  });

  it("only charges the people a cost was split with", () => {
    const b = computeBalances([cost(200, "a", ["a", "b"])], [], crew);
    expect(net(b)).toEqual({ a: 10000, b: -10000, c: 0 });
  });

  it("leaves out costs with no payer", () => {
    expect(net(computeBalances([cost(500, "")], [], crew))).toEqual({ a: 0, b: 0, c: 0 });
  });

  it("skips a cost with nothing to split", () => {
    const b = computeBalances([cost(0, "a")], [], crew);
    expect(b.find((x) => x.uid === "a")).toMatchObject({ paid: 0, share: 0, net: 0 });
  });

  it("a payback moves both people toward even", () => {
    const b = computeBalances([cost(300, "a")], [paid("b", "a", 100)], crew);
    expect(net(b)).toEqual({ a: 10000, b: 0, c: -10000 });
  });

  it("paying back too much flips the balance instead of losing it", () => {
    const b = computeBalances([cost(300, "a")], [paid("b", "a", 150)], crew);
    expect(net(b)).toEqual({ a: 5000, b: 5000, c: -10000 });
  });

  it("keeps people who left the trip when they still have money in it", () => {
    const b = computeBalances([cost(300, "gone", ["gone", "a", "b"])], [], ["a", "b"]);
    expect(net(b)).toEqual({ a: -10000, b: -10000, gone: 20000 });
  });

  it("counts a payback from or to someone outside the crew", () => {
    const b = computeBalances([], [paid("x", "a", 10)], ["a"]);
    expect(net(b)).toEqual({ a: -1000, x: 1000 });
  });
});

describe("settleUp", () => {
  const bal = (o: Record<string, number>): Balance[] => Object.entries(o).map(([uid, n]) => ({ uid, paid: 0, share: 0, net: n }));

  it("nothing to do when everyone is even", () => {
    expect(settleUp(bal({ a: 0, b: 0 }))).toEqual([]);
    expect(settleUp([])).toEqual([]);
  });

  it("one debtor pays one creditor", () => {
    expect(settleUp(bal({ a: 500, b: -500 }))).toEqual([{ from: "b", to: "a", amount: 500 }]);
  });

  it("biggest debtor pays biggest creditor first", () => {
    expect(settleUp(bal({ a: 700, b: 300, c: -600, d: -400 }))).toEqual([
      { from: "c", to: "a", amount: 600 },
      { from: "d", to: "b", amount: 300 },
      { from: "d", to: "a", amount: 100 },
    ]);
  });

  it("breaks ties by uid, so everyone sees the same list", () => {
    const x = settleUp(bal({ b: 100, a: 100, d: -100, c: -100 }));
    const y = settleUp(bal({ c: -100, a: 100, d: -100, b: 100 }));
    expect(x).toEqual(y);
    expect(x).toEqual([
      { from: "c", to: "a", amount: 100 },
      { from: "d", to: "b", amount: 100 },
    ]);
  });

  it("doesn't change the balances passed in", () => {
    const b = bal({ a: 500, b: -500 });
    settleUp(b);
    expect(net(b)).toEqual({ a: 500, b: -500 });
  });
});

describe("paymentId", () => {
  const t: Transfer = { from: "b", to: "a", amount: 12345 };

  it("is the same for everyone looking at the same payments, whatever the order", () => {
    expect(paymentId(t, [{ id: "p1" }, { id: "p2" }])).toBe(paymentId(t, [{ id: "p2" }, { id: "p1" }]));
  });

  it("changes when the payments change, so a later payback isn't refused", () => {
    expect(paymentId(t, [])).not.toBe(paymentId(t, [{ id: "p1" }]));
    expect(paymentId(t, [{ id: "p1" }])).not.toBe(paymentId(t, [{ id: "p2" }]));
  });

  it("differs per transfer and is a valid Firestore id", () => {
    const id = paymentId(t, [{ id: "p1" }]);
    expect(id).not.toBe(paymentId({ ...t, amount: 12346 }, [{ id: "p1" }]));
    expect(id).not.toBe(paymentId({ ...t, from: "c" }, [{ id: "p1" }]));
    expect(id).toMatch(/^b-a-12345-[0-9a-z]+$/);
    expect(id).not.toContain("/");
  });
});

describe("costBuckets", () => {
  it("groups by place in itinerary order, other costs last", () => {
    const places = [place("p2", "Ramen", "🍜", "2026-01-02"), place("p1", "Temple")];
    const ex = [cost(100, "a", [], "p1"), cost(50, "a", [], "p2"), cost(25, "a", [], "p2"), cost(10, "a"), cost(5, "a", [], "deleted")];
    const { list, bucketOf } = costBuckets(places, ex);
    expect(list).toEqual([
      { id: "p2", emoji: "🍜", name: "Ramen", date: "2026-01-02", total: 75, count: 2 },
      { id: "p1", emoji: "", name: "Temple", date: "", total: 100, count: 1 },
      { id: OTHER_BUCKET, emoji: "", name: "Other costs", date: "", total: 15, count: 2 },
    ]);
    expect(bucketOf(ex[4])).toBe(OTHER_BUCKET); // its place was deleted
  });

  it("leaves out places with no costs, and other costs when there are none", () => {
    const { list } = costBuckets([place("p1"), place("p2")], [cost(10, "a", [], "p2")]);
    expect(list.map((b) => b.id)).toEqual(["p2"]);
  });
});

// ---------- whole-trip simulations ----------

describe("random trips", () => {
  /** A random trip: crew, costs with random payers/splits (some with no payer), some paybacks. */
  function trip(seed: number) {
    const r = rng(seed);
    const n = 1 + Math.floor(r() * 9);
    const crew = Array.from({ length: n }, (_, k) => `u${k}`);
    const pick = () => crew[Math.floor(r() * n)];
    const expenses = Array.from({ length: Math.floor(r() * 25) }, () => {
      const splitWith = r() < 0.5 ? [] : crew.filter(() => r() < 0.6);
      const amount = r() < 0.3 ? Math.floor(r() * 5000) : Math.round(r() * 500000) / 100;
      return cost(amount, r() < 0.07 ? "" : pick(), splitWith.length ? splitWith : []);
    });
    const payments = Array.from({ length: Math.floor(r() * 4) }, () => paid(pick(), pick(), Math.round(r() * 30000) / 100));
    return { crew, expenses, payments };
  }

  it("balances always add up to zero", () => {
    for (let s = 0; s < 3000; s++) {
      const { crew, expenses, payments } = trip(s);
      expect(sum(computeBalances(expenses, payments, crew).map((b) => b.net)), `seed ${s}`).toBe(0);
    }
  });

  it("what was paid equals what was shared, to the satang", () => {
    for (let s = 0; s < 3000; s++) {
      const { crew, expenses } = trip(s);
      const b = computeBalances(expenses, [], crew);
      const counted = sum(expenses.filter((e) => e.paidBy && e.amount > 0).map((e) => toSatang(e.amount)));
      expect(sum(b.map((x) => x.paid)), `seed ${s}`).toBe(counted);
      expect(sum(b.map((x) => x.share)), `seed ${s}`).toBe(counted);
    }
  });

  it("paying every suggested transfer leaves everyone exactly even", () => {
    for (let s = 0; s < 3000; s++) {
      const { crew, expenses, payments } = trip(s);
      const transfers = settleUp(computeBalances(expenses, payments, crew));
      const after = afterPaying(expenses, payments, crew, transfers);
      expect(after.every((b) => b.net === 0), `seed ${s}`).toBe(true);
    }
  });

  it("transfers are sane: positive, never to yourself, debtors pay and creditors receive, at most n-1", () => {
    for (let s = 0; s < 3000; s++) {
      const { crew, expenses, payments } = trip(s);
      const balances = computeBalances(expenses, payments, crew);
      const by = net(balances);
      const transfers = settleUp(balances);
      const people = balances.filter((b) => b.net !== 0).length;
      expect(transfers.length, `seed ${s}`).toBeLessThanOrEqual(Math.max(0, people - 1));
      for (const t of transfers) {
        expect(Number.isInteger(t.amount) && t.amount > 0, `seed ${s}`).toBe(true);
        expect(t.from).not.toBe(t.to);
        expect(by[t.from]).toBeLessThan(0);
        expect(by[t.to]).toBeGreaterThan(0);
      }
      // Nobody is asked to send more than they owe, or receives more than they're owed.
      for (const b of balances) {
        const out = sum(transfers.filter((t) => t.from === b.uid).map((t) => t.amount));
        const inn = sum(transfers.filter((t) => t.to === b.uid).map((t) => t.amount));
        expect(out, `seed ${s}`).toBe(Math.max(0, -b.net));
        expect(inn, `seed ${s}`).toBe(Math.max(0, b.net));
      }
    }
  });

  it("marking some transfers paid leaves exactly the rest still owed", () => {
    for (let s = 0; s < 2000; s++) {
      const { crew, expenses, payments } = trip(s);
      const transfers = settleUp(computeBalances(expenses, payments, crew));
      const done = transfers.filter((_, i) => i % 2 === 0);
      const left = settleUp(afterPaying(expenses, payments, crew, done));
      const owedBefore = sum(transfers.map((t) => t.amount)) - sum(done.map((t) => t.amount));
      expect(sum(left.map((t) => t.amount)), `seed ${s}`).toBe(owedBefore);
      expect(afterPaying(expenses, [...payments, ...done.map((t) => paid(t.from, t.to, toBaht(t.amount)))], crew, left).every((b) => b.net === 0)).toBe(
        true,
      );
    }
  });

  it("the order costs were logged in doesn't change anyone's balance", () => {
    for (let s = 0; s < 1000; s++) {
      const { crew, expenses, payments } = trip(s);
      const a = net(computeBalances(expenses, payments, crew));
      const b = net(computeBalances([...expenses].reverse(), [...payments].reverse(), [...crew].reverse()));
      expect(b, `seed ${s}`).toEqual(a);
    }
  });
});
