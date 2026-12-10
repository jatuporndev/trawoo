"use client";

import { useMemo, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ChevronDown, TriangleAlert } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { useSocial } from "@/lib/social";
import { useExpenses, usePayments, usePlaces, useProfiles, useTrip } from "@/lib/hooks";
import { formatBaht } from "@/lib/db";
import { dayRange, formatDay, formatRange, tripLength } from "@/lib/dates";
import { OTHER_BUCKET, allocate, computeBalances, costBuckets, settleUp, sharers, toBaht, toSatang } from "@/lib/split";
import type { Expense, Payment, Place, UserProfile } from "@/lib/types";
import { Avatar, EmptyState, PlaceMark } from "./ui";
import { useT } from "@/lib/i18n";

/**
 * Read-only spending summary for a trip: headline numbers, each person's
 * balance (with the costs behind it), who still pays whom, and the breakdowns.
 * The crew sees everything; viewers see only what was spent and where.
 */
export function TripSummary({ id }: { id: string }) {
  const { t } = useT();
  const { user } = useAuth();
  const { myTrips } = useSocial();
  const { trip, state } = useTrip(id, myTrips.find((t) => t.id === id));
  const ready = state === "ready";
  const uid = user?.uid ?? "";
  const isMember = !!trip && trip.memberIds.includes(uid);
  const { places, loaded } = usePlaces(id, ready);
  const expenses = useExpenses(id, ready);
  const payments = usePayments(id, ready && isMember);

  const people = useMemo(
    () =>
      [
        ...new Set([
          ...(trip?.memberIds ?? []),
          ...expenses.flatMap((e) => [e.paidBy, ...e.splitWith]),
          ...payments.flatMap((p) => [p.from, p.to]),
        ]),
      ].filter(Boolean),
    [trip, expenses, payments],
  );
  const profiles = useProfiles(people);

  if (state === "loading" || (ready && !loaded)) return <SummarySkeleton />;
  if (!trip || !user)
    return (
      <div className="mx-auto max-w-lg px-5 pt-16">
        <EmptyState
          title={t("money.summary.notFound")}
          body={t("money.summary.notFoundBody")}
          action={
            <Link href="/" className="btn btn-forest">
              {t("money.summary.backToTrips")}
            </Link>
          }
        />
      </div>
    );

  const crew = trip.memberIds;
  const name = (u: string) => (u === uid ? t("common.you") : (profiles.get(u)?.displayName.split(" ")[0] ?? t("common.someone")));
  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const days = tripLength(trip.startDate, trip.endDate);
  const { list: buckets, bucketOf } = costBuckets(places, expenses);
  const bucketLabel = (b: { id: string; name: string }) => (b.id === OTHER_BUCKET ? t("money.otherCosts") : b.name);
  const bucketName = new Map(buckets.map((b) => [b.id, bucketLabel(b)]));

  return (
    <div className="mx-auto max-w-3xl px-5 pb-10 pt-[max(0.5rem,env(safe-area-inset-top))] md:px-10 md:pt-8 print:max-w-none print:px-0">
      <Link href={`/trips/${trip.id}`} className="icon-btn -ml-2 mb-3 print:hidden" aria-label={t("money.summary.backToTrip")}>
        <ArrowLeft size={21} />
      </Link>
      <p className="truncate text-sm font-semibold text-muted">
        {trip.emoji && <span className="emoji mr-1.5">{trip.emoji}</span>}
        {trip.name}
      </p>
      <h1 className="mt-1 font-display text-3xl font-semibold leading-none text-forest md:text-5xl">{t("money.summary.title")}</h1>
      <p className="mt-2 text-sm text-muted">
        {[trip.startDate && formatRange(trip.startDate, trip.endDate), t(crew.length === 1 ? "money.people_one" : "money.people_other", { n: crew.length })]
          .filter(Boolean)
          .join(" · ")}
      </p>

      {expenses.length === 0 ? (
        <EmptyState title={t("money.summary.noCosts")} body={t("money.summary.noCostsBody")} />
      ) : (
        <>
          {/* 1. Headline numbers */}
          <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label={t("money.summary.spent")} value={formatBaht(total)} />
            <Stat label={t("money.summary.perPerson")} value={formatBaht(Math.round((total / Math.max(1, crew.length)) * 100) / 100)} />
            {days > 0 && <Stat label={t(days === 1 ? "money.summary.perDay_one" : "money.summary.perDay_other", { n: days })} value={formatBaht(Math.round((total / days) * 100) / 100)} />}
            <Stat label={t("money.summary.costs")} value={String(expenses.length)} />
          </div>

          {isMember ? (
            <CrewSections uid={uid} crew={crew} places={places} expenses={expenses} payments={payments} profiles={profiles} name={name} bucketOf={bucketOf} bucketName={bucketName} />
          ) : (
            <p className="mt-6 rounded-2xl bg-cream px-4 py-3.5 text-sm text-muted">{t("money.summary.crewOnly")}</p>
          )}

          {/* 4. By place */}
          <Section title={t("money.summary.byPlace")}>
            <div className="card divide-y divide-sand overflow-hidden">
              {[...buckets]
                .sort((a, b) => b.total - a.total)
                .map((b) => (
                  <div key={b.id} className="flex items-center gap-3 px-3.5 py-2.5">
                    <PlaceMark emoji={b.emoji} other={b.id === OTHER_BUCKET} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] text-ink">{bucketLabel(b)}</span>
                      <span className="block text-[12.5px] text-muted">
                        {t(b.count === 1 ? "money.costs_one" : "money.costs_other", { n: b.count })}
                      </span>
                    </span>
                    <Figures amount={b.total} total={total} />
                  </div>
                ))}
            </div>
          </Section>

          {/* 5. By day */}
          <ByDay trip={trip} buckets={buckets} total={total} />

          {/* 6. Every cost (crew only) */}
          {isMember && (
            <Section title={t("money.summary.everyCost")}>
              <div className="flex flex-col gap-4">
                {buckets.map((b) => {
                  const items = expenses.filter((e) => bucketOf(e) === b.id);
                  return (
                    <div key={b.id} className="card overflow-hidden">
                      <div className="flex items-center gap-3 border-b border-sand bg-cream/60 px-3.5 py-2.5">
                        <PlaceMark emoji={b.emoji} other={b.id === OTHER_BUCKET} />
                        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-forest">{bucketLabel(b)}</span>
                        <span className="shrink-0 text-[15px] font-semibold tabular-nums text-forest">{formatBaht(b.total)}</span>
                      </div>
                      <ul className="divide-y divide-sand">
                        {items.map((e) => (
                          <CostRow key={e.id} e={e} crew={crew} name={name} />
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </Section>
          )}
        </>
      )}
    </div>
  );
}

// ---------- crew-only sections ----------

function CrewSections({
  uid,
  crew,
  places,
  expenses,
  payments,
  profiles,
  name,
  bucketOf,
  bucketName,
}: {
  uid: string;
  crew: string[];
  expenses: Expense[];
  payments: Payment[];
  profiles: Map<string, UserProfile>;
  name: (u: string) => string;
  bucketOf: (e: Expense) => string;
  bucketName: Map<string, string>;
  places: Place[];
}) {
  const { t, rich } = useT();
  const alloc = allocate(expenses, crew, places); // everyone's part of each cost, treats included
  const before = computeBalances(expenses, [], crew, places); // costs only
  const after = computeBalances(expenses, payments, crew, places); // after paybacks
  const transfers = settleUp(after);
  const noPayer = expenses.filter((e) => !e.paidBy);
  const sent = (u: string) => payments.filter((p) => p.from === u).reduce((s, p) => s + toSatang(p.amount), 0);
  const got = (u: string) => payments.filter((p) => p.to === u).reduce((s, p) => s + toSatang(p.amount), 0);

  const rows = after
    .filter((b) => b.paid || b.share || b.net || sent(b.uid) || got(b.uid))
    .sort((a, b) => (a.uid === uid ? -1 : b.uid === uid ? 1 : name(a.uid).localeCompare(name(b.uid))));
  const paidOf = (u: string) => before.find((b) => b.uid === u)?.paid ?? 0;
  const shareOf = (u: string) => before.find((b) => b.uid === u)?.share ?? 0;

  return (
    <>
      {noPayer.length > 0 && (
        <p className="mt-6 flex items-start gap-2 rounded-2xl bg-pink-soft px-4 py-3.5 text-sm font-semibold text-pink-deep">
          <TriangleAlert size={16} className="mt-0.5 shrink-0" />
          {t(noPayer.length === 1 ? "money.summary.noPayer_one" : "money.summary.noPayer_other", {
            n: noPayer.length,
            amount: formatBaht(noPayer.reduce((s, e) => s + e.amount, 0)),
          })}
        </p>
      )}

      {/* 2. Each person */}
      <Section title={t("money.summary.eachPerson")} note={t("money.summary.eachPersonNote")}>
        <div className="card overflow-hidden">
          <div className="hidden grid-cols-[minmax(0,1fr)_6rem_6rem_6.5rem_8rem_1.25rem] gap-3 border-b border-sand px-3.5 py-2 text-[12px] font-semibold text-muted md:grid">
            <span>{t("money.summary.colPerson")}</span>
            <span className="text-right">{t("money.summary.colPaid")}</span>
            <span className="text-right">{t("money.summary.colShare")}</span>
            <span className="text-right">{t("money.paidBack")}</span>
            <span className="text-right">{t("money.summary.colBalance")}</span>
            <span />
          </div>
          <div className="divide-y divide-sand">
            {rows.map((b) => {
              const s = sent(b.uid);
              const g = got(b.uid);
              const settled = s - g; // + paid others back, - was paid back
              return (
                <details key={b.uid} className="group">
                  <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto_1.25rem] items-center gap-3 px-3.5 py-3 transition-colors hover:bg-cream md:grid-cols-[minmax(0,1fr)_6rem_6rem_6.5rem_8rem_1.25rem] [&::-webkit-details-marker]:hidden">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Avatar profile={profiles.get(b.uid) ?? { uid: b.uid, displayName: "", photoURL: "" }} size={30} />
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-semibold text-ink">
                          {name(b.uid)}
                          {!crew.includes(b.uid) && <span className="ml-1.5 text-[12.5px] font-normal text-muted">{t("money.summary.left")}</span>}
                        </span>
                        <span className="block truncate text-[12.5px] tabular-nums text-muted md:hidden">
                          {t("money.paidShare", { paid: baht(paidOf(b.uid)), share: baht(shareOf(b.uid)) })}
                          {settled !== 0 && ` · ${t(settled > 0 ? "money.summary.paidBackX" : "money.summary.gotBackX", { x: baht(Math.abs(settled)) })}`}
                        </span>
                        {(alloc.treated.get(b.uid) ?? 0) > 0 && (
                          <span className="block truncate text-[12.5px] tabular-nums text-forest-3">
                            {t("money.treat.coveredX", { x: baht(alloc.treated.get(b.uid)!) })}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="hidden text-right text-[14px] tabular-nums text-ink md:block">{baht(paidOf(b.uid))}</span>
                    <span className="hidden text-right text-[14px] tabular-nums text-ink md:block">{baht(shareOf(b.uid))}</span>
                    <span className="hidden text-right text-[14px] tabular-nums text-ink md:block">
                      {settled === 0 ? <span className="text-muted">—</span> : `${settled > 0 ? "+" : "−"}${baht(Math.abs(settled))}`}
                    </span>
                    <Net satang={b.net} />
                    <ChevronDown size={16} className="text-forest/30 transition-transform group-open:rotate-180" />
                  </summary>
                  <PersonCosts u={b.uid} parts={alloc.parts} expenses={expenses} payments={payments} name={name} bucketOf={bucketOf} bucketName={bucketName} />
                </details>
              );
            })}
          </div>
        </div>
      </Section>

      {/* 3. Still to settle */}
      <Section title={t("money.summary.stillToSettle")}>
        {transfers.length === 0 ? (
          <p className="card px-3.5 py-3 text-[14px] text-muted">{t("money.nobodyOwes")}</p>
        ) : (
          <div className="card divide-y divide-sand overflow-hidden">
            {transfers.map((tr) => (
              <div key={`${tr.from}>${tr.to}`} className="flex items-center gap-3 px-3.5 py-3">
                <span className="flex shrink-0 items-center gap-1">
                  <Avatar profile={profiles.get(tr.from) ?? { uid: tr.from, displayName: "", photoURL: "" }} size={22} />
                  <ArrowRight size={12} strokeWidth={2.5} className="text-muted" />
                  <Avatar profile={profiles.get(tr.to) ?? { uid: tr.to, displayName: "", photoURL: "" }} size={22} />
                </span>
                <span className="min-w-0 flex-1 text-[14px] leading-snug text-ink">
                  {rich(tr.from === uid ? "money.youPay" : "money.pays", {
                    from: <b className="font-semibold">{name(tr.from)}</b>,
                    to: <b className="font-semibold">{tr.to === uid ? t("common.youLower") : name(tr.to)}</b>,
                  })}
                </span>
                <span className="shrink-0 font-display text-lg font-semibold tabular-nums text-forest">{baht(tr.amount)}</span>
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* 7. Paybacks */}
      {payments.length > 0 && (
        <Section title={t("money.paidBack")}>
          <div className="card divide-y divide-sand overflow-hidden">
            {[...payments].reverse().map((p) => (
              <div key={p.id} className="flex items-center gap-3 px-3.5 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] text-ink">
                    {rich("money.summary.paidTo", {
                      from: <b className="font-semibold">{name(p.from)}</b>,
                      to: <b className="font-semibold">{p.to === uid ? t("common.youLower") : name(p.to)}</b>,
                    })}
                  </span>
                  {p.createdAt && <span className="block text-[12.5px] text-muted">{formatDay(toDay(p.createdAt.toDate()), { weekday: true })}</span>}
                </span>
                <span className="shrink-0 text-[14px] font-semibold tabular-nums text-forest">{formatBaht(p.amount)}</span>
              </div>
            ))}
          </div>
        </Section>
      )}
    </>
  );
}

/** One person's lines: each cost they paid for or share in, then their paybacks. Sums match their row. */
function PersonCosts({
  u,
  parts,
  expenses,
  payments,
  name,
  bucketOf,
  bucketName,
}: {
  u: string;
  parts: Map<string, Map<string, number>>; // from allocate(): treats included
  expenses: Expense[];
  payments: Payment[];
  name: (u: string) => string;
  bucketOf: (e: Expense) => string;
  bucketName: Map<string, string>;
}) {
  const { t } = useT();
  const lines = expenses
    .filter((e) => parts.has(e.id) && (e.paidBy === u || parts.get(e.id)!.has(u)))
    .map((e) => ({ e, paid: e.paidBy === u ? toSatang(e.amount) : 0, share: parts.get(e.id)!.get(u) ?? 0 }));
  const mine = payments.filter((p) => p.from === u || p.to === u);

  if (!lines.length && !mine.length) return <p className="bg-cream/60 px-3.5 py-3 text-[13px] text-muted">{t("money.summary.nothingHere")}</p>;

  return (
    <div className="bg-cream/60 px-3.5 py-2">
      <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] gap-3 py-1.5 text-[12px] font-semibold text-muted">
        <span>{t("money.summary.colCost")}</span>
        <span className="text-right">{t("money.summary.colPaid")}</span>
        <span className="text-right">{t("money.summary.colShare")}</span>
      </div>
      {lines.map(({ e, paid, share }) => (
        <div key={e.id} className="grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] gap-3 border-t border-sand py-2 text-[13.5px]">
          <span className="min-w-0">
            <span className="block truncate text-ink">{e.label || bucketName.get(bucketOf(e))}</span>
            {e.label && <span className="block truncate text-[12px] text-muted">{bucketName.get(bucketOf(e))}</span>}
          </span>
          <span className="text-right tabular-nums text-ink">{paid ? baht(paid) : <span className="text-muted">—</span>}</span>
          <span className="text-right tabular-nums text-ink">{share ? baht(share) : <span className="text-muted">—</span>}</span>
        </div>
      ))}
      {mine.map((p) => (
        <div key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 border-t border-sand py-2 text-[13.5px]">
          <span className="min-w-0 truncate text-ink">{p.from === u
              ? t("money.summary.paidBackName", { name: name(p.to) === t("common.you") ? t("common.youLower") : name(p.to) })
              : t("money.summary.gotBackFrom", { name: name(p.from) })}</span>
          <span className="text-right tabular-nums text-ink">
            {p.from === u ? "+" : "−"}
            {formatBaht(p.amount)}
          </span>
        </div>
      ))}
    </div>
  );
}

// ---------- by day ----------

function ByDay({
  trip,
  buckets,
  total,
}: {
  trip: { startDate: string; endDate: string };
  buckets: { id: string; date: string; total: number }[];
  total: number;
}) {
  const { t } = useT();
  const range = dayRange(trip.startDate, trip.endDate);
  const sums = new Map<string, number>();
  buckets.forEach((b) => sums.set(b.date, (sums.get(b.date) ?? 0) + b.total));
  const dated = [...sums.keys()].filter(Boolean).sort();
  if (!dated.length) return null; // nothing is on a day: the place list already says it all

  return (
    <Section title={t("money.summary.byDay")} note={sums.has("") ? t("money.summary.byDayNote") : undefined}>
      <div className="card divide-y divide-sand overflow-hidden">
        {[...dated, ...(sums.has("") ? [""] : [])].map((d) => {
          const i = range.indexOf(d);
          return (
            <div key={d || "none"} className="flex items-center gap-3 px-3.5 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] text-ink">{d ? (i >= 0 ? t("money.summary.day", { n: i + 1 }) : formatDay(d)) : t("money.summary.noDay")}</span>
                {d && i >= 0 && <span className="block text-[12.5px] text-muted">{formatDay(d, { weekday: true })}</span>}
              </span>
              <Figures amount={sums.get(d) ?? 0} total={total} />
            </div>
          );
        })}
      </div>
    </Section>
  );
}

// ---------- bits ----------

function CostRow({ e, crew, name }: { e: Expense; crew: string[]; name: (u: string) => string }) {
  const { t } = useT();
  const n = sharers(e, crew).length;
  return (
    <li className="flex items-center gap-3 px-3.5 py-2.5">
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-[14px] ${e.label ? "text-ink" : "text-muted"}`}>{e.label || t("money.unnamed")}</span>
        <span className="block truncate text-[12.5px] text-muted">
          {e.paidBy ? t("money.paidByName", { name: name(e.paidBy) }) : <span className="font-semibold text-pink-deep">{t("money.whoPaid")}</span>}
          {n > 1
            ? ` · ${t("money.summary.splitWays", { n })} · ${t("money.each", { x: formatBaht(Math.round((e.amount / n) * 100) / 100) })}`
            : n === 1
              ? ` · ${t("money.summary.just", { name: name(sharers(e, crew)[0]) })}`
              : ""}
        </span>
      </span>
      <span className="shrink-0 text-[14px] font-semibold tabular-nums text-forest">{formatBaht(e.amount)}</span>
    </li>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="mt-9 break-inside-avoid">
      <h2 className="font-display text-xl font-semibold text-forest">{title}</h2>
      {note && <p className="mt-0.5 text-[13px] text-muted print:hidden">{note}</p>}
      <div className="mt-2.5">{children}</div>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card px-4 py-3.5">
      <p className="truncate text-[12.5px] font-semibold text-muted">{label}</p>
      <p className="mt-1 truncate font-display text-2xl font-semibold leading-tight text-forest">{value}</p>
    </div>
  );
}

/** Amount and share of the total, aligned in a column. */
function Figures({ amount, total }: { amount: number; total: number }) {
  const pct = total ? Math.round((amount / total) * 100) : 0;
  return (
    <span className="flex shrink-0 items-baseline gap-3">
      <span className="w-10 text-right text-[13px] tabular-nums text-muted">{pct < 1 && amount > 0 ? "<1%" : `${pct}%`}</span>
      <span className="w-24 text-right text-[15px] font-semibold tabular-nums text-forest">{formatBaht(amount)}</span>
    </span>
  );
}

function Net({ satang }: { satang: number }) {
  const { t } = useT();
  return (
    <span
      className={`text-right text-[14px] font-semibold tabular-nums ${satang > 0 ? "text-forest-3" : satang < 0 ? "text-pink-deep" : "text-muted"}`}
    >
      {satang > 0 ? t("money.gets", { x: baht(satang) }) : satang < 0 ? t("money.owes", { x: baht(-satang) }) : t("money.even")}
    </span>
  );
}

const baht = (satang: number) => formatBaht(toBaht(satang));

const toDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function SummarySkeleton() {
  return (
    <div className="mx-auto max-w-3xl px-5 pt-[max(0.5rem,env(safe-area-inset-top))] md:px-10 md:pt-8">
      <div className="skeleton mb-3 h-10 w-10 !rounded-full" />
      <div className="skeleton h-4 w-40" />
      <div className="skeleton mt-2 h-10 w-72" />
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-20 !rounded-2xl" />
        ))}
      </div>
      <div className="skeleton mt-9 h-6 w-32" />
      <div className="skeleton mt-3 h-48 !rounded-2xl" />
    </div>
  );
}
