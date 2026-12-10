"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, ChevronDown, ChevronRight, Download, QrCode, TriangleAlert, Undo2 } from "lucide-react";
import { addPayment, deletePayment, fetchTripPayQr, formatBaht, setExpenseTreats, setPlaceGoers, setPlaceTreats, updateExpenseSplit } from "@/lib/db";
import { OTHER_BUCKET, computeBalances, costBuckets, paymentId, settleUp, sharers, toBaht, toSatang, type Transfer } from "@/lib/split";
import { TreatEditor, treatsSummary } from "./TreatEditor";
import type { Expense, Payment, Place, UserProfile } from "@/lib/types";
import { Sheet } from "./Sheet";
import { Avatar, PlaceMark } from "./ui";
import { GoersPicker } from "./ExpenseSheet";
import { PayerButton, firstName, splitLabel } from "./SplitPicker";
import { useToast } from "./Toast";
import { useT } from "@/lib/i18n";
import { bankAppUrl, bankAppsFor, detectPlatform, orderByLast, rememberBank, saveImage, type BankApp, type Platform } from "@/lib/banks";

/**
 * Who owes whom, for the whole trip: every cost and every payback, so the
 * whole crew always sees the same numbers. Costs only some people shared are
 * handled per cost (or per place) with "split between".
 */
export function SettleSheet({
  open,
  onClose,
  tripId,
  uid,
  crew,
  places,
  expenses,
  payments,
  profiles,
}: {
  open: boolean;
  onClose: () => void;
  tripId: string;
  uid: string;
  crew: string[];
  places: Place[];
  expenses: Expense[];
  payments: Payment[];
  profiles: Map<string, UserProfile>;
}) {
  const toast = useToast();
  const { t: tr, rich } = useT();
  const [paying, setPaying] = useState<Transfer | null>(null);
  const [busy, setBusy] = useState("");
  const [splittingId, setSplittingId] = useState<string | null>(null);
  const [openCost, setOpenCost] = useState<string | null>(null); // other costs are split one by one
  const setPayer = (e: Expense, paidBy: string) =>
    updateExpenseSplit(tripId, e.id, { paidBy, splitWith: e.splitWith }).catch(() => toast({ text: tr("common.couldntSave") }));
  const splittingPlace = splittingId && splittingId !== OTHER_BUCKET ? (places.find((p) => p.id === splittingId) ?? null) : null;

  // Costs grouped by place; costs on deleted places count as "other".
  const buckets = useMemo(() => costBuckets(places, expenses), [places, expenses]);

  useEffect(() => {
    if (open) setPaying(null);
  }, [open]);

  const balances = useMemo(() => computeBalances(expenses, payments, crew, places), [expenses, payments, crew, places]);
  const transfers = useMemo(() => settleUp(balances), [balances]);
  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const noPayer = expenses.filter((e) => !e.paidBy);
  const placeName = (e: Expense) => {
    const b = buckets.list.find((x) => x.id === buckets.bucketOf(e));
    return b ? bucketLabel(b) : "";
  };

  const shown = balances.filter((b) => b.paid || b.share || b.net).sort((a, b) => (a.uid === uid ? -1 : b.uid === uid ? 1 : b.net - a.net));

  const bucketLabel = (b: { id: string; name: string }) => (b.id === OTHER_BUCKET ? tr("money.otherCosts") : b.name);
  const name = (id: string) => firstName(tr, profiles, id, uid);
  const fullName = (id: string) => (id === uid ? tr("common.youLower") : (profiles.get(id)?.displayName.split(" ")[0] ?? tr("money.them")));
  // Stored in the activity log as-is, so it stays in English.
  const logName = (id: string) => (id === uid ? "you" : (profiles.get(id)?.displayName.split(" ")[0] ?? "them"));

  const markPaid = async (t: Transfer) => {
    setBusy(`${t.from}>${t.to}`);
    try {
      await addPayment(tripId, uid, paymentId(t, payments), { from: t.from, to: t.to, amount: toBaht(t.amount), scope: "" }, logName(t.to));
      toast({ text: tr("money.settle.markedPaid") });
      setPaying(null);
    } catch (e) {
      if ((e as Error).message === "already_marked") {
        toast({ text: tr("money.settle.alreadyMarked") });
        setPaying(null);
      } else toast({ text: tr("common.couldntSave") });
    } finally {
      setBusy("");
    }
  };

  return (
    <>
      <Sheet open={open} onClose={onClose} title={tr("money.settle.title")}>
        <p className="font-display text-4xl font-semibold leading-none tabular-nums text-forest">{formatBaht(total)}</p>
        <p className="mt-1.5 text-sm text-muted">
          {tr(expenses.length === 1 ? "money.costs_one" : "money.costs_other", {
            n: expenses.length,
          })}
        </p>

        {noPayer.length > 0 && (
          <div className="mt-5 rounded-2xl bg-pink-soft p-3.5">
            <p className="flex items-start gap-2 text-[14px] font-semibold text-pink-deep">
              <TriangleAlert size={16} className="mt-0.5 shrink-0" />
              {tr(noPayer.length === 1 ? "money.settle.noPayer_one" : "money.settle.noPayer_other", { n: noPayer.length })}
            </p>
            <div className="mt-2.5 flex flex-col gap-1.5">
              {noPayer.map((e) => (
                <div key={e.id} className="flex items-center gap-2 rounded-lg bg-paper px-3 py-2">
                  <span className="min-w-0 flex-1">
                    {/* No name given: the place says what it was */}
                    <span className="block truncate text-[14px] text-ink">{e.label || placeName(e)}</span>
                    {e.label && <span className="block truncate text-[12px] text-muted">{placeName(e)}</span>}
                  </span>
                  <span className="shrink-0 text-[14px] font-semibold tabular-nums text-forest">{formatBaht(e.amount)}</span>
                  <PayerButton value="" crew={crew} profiles={profiles} me={uid} onChange={(paidBy) => setPayer(e, paidBy)} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Who shares each place's costs (one group per place); other costs are set one by one */}
        {crew.length > 1 && buckets.list.length > 0 && (
          <>
            <h3 className="label mt-6">{tr("money.byPlace.title")}</h3>
            <div className="card divide-y divide-sand overflow-hidden">
              {buckets.list.map((b) => {
                const other = b.id === OTHER_BUCKET;
                const pl = places.find((x) => x.id === b.id);
                const group = (pl?.goers ?? []).filter((g) => crew.includes(g));
                const treatNote = pl?.treats.length ? ` · ${treatsSummary(tr, pl.treats, profiles, uid)}` : "";
                const everyone = !group.length || crew.every((c) => group.includes(c));
                const payers = [...new Set(expenses.filter((e) => buckets.bucketOf(e) === b.id && e.paidBy).map((e) => e.paidBy))];
                return (
                  <button
                    key={b.id}
                    className="flex min-h-12 w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-cream"
                    onClick={() => {
                      setOpenCost(null);
                      setSplittingId(b.id);
                    }}
                  >
                    <PlaceMark emoji={b.emoji} other={b.id === OTHER_BUCKET} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] text-ink">{bucketLabel(b)}</span>
                      <span className="block truncate text-[12.5px] text-muted">
                        {other
                          ? tr(b.count === 1 ? "money.costs_one" : "money.costs_other", { n: b.count })
                          : everyone
                            ? tr("money.everyone") + treatNote
                            : group.map(name).join(", ") + treatNote}
                      </span>
                    </span>
                    <Payers uids={payers} profiles={profiles} />
                    <span className="shrink-0 text-[14px] font-semibold tabular-nums text-forest">{formatBaht(b.total)}</span>
                    <ChevronRight size={16} className="-mr-1 shrink-0 text-forest/30" />
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[12.5px] text-muted">{tr("money.byPlace.hint")}</p>
          </>
        )}

        {/* Who owes whom */}
        <h3 className="label mt-6">{tr("money.settle.settleUp")}</h3>
        {expenses.length === 0 ? (
          <p className="card px-3.5 py-3 text-[14px] text-muted">{tr("money.settle.nothingYet")}</p>
        ) : transfers.length === 0 ? (
          <p className="card px-3.5 py-3 text-[14px] text-muted">{tr("money.nobodyOwes")}</p>
        ) : (
          <div className="card divide-y divide-sand overflow-hidden">
            {transfers.map((t) => {
              const mine = t.from === uid || t.to === uid;
              const key = `${t.from}>${t.to}`;
              return (
                <div key={key} className="flex items-center gap-3 px-3.5 py-3">
                  <span className="flex shrink-0 items-center gap-1">
                    <Avatar
                      profile={
                        profiles.get(t.from) ?? {
                          uid: t.from,
                          displayName: "",
                          photoURL: "",
                        }
                      }
                      size={22}
                    />
                    <ArrowRight size={12} strokeWidth={2.5} className="text-muted" />
                    <Avatar
                      profile={
                        profiles.get(t.to) ?? {
                          uid: t.to,
                          displayName: "",
                          photoURL: "",
                        }
                      }
                      size={22}
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 block text-[14px] leading-snug text-ink">
                      {rich(t.from === uid ? "money.youPay" : "money.pays", {
                        from: <b className="font-semibold">{name(t.from)}</b>,
                        to: <b className="font-semibold">{fullName(t.to)}</b>,
                      })}
                    </span>
                    <span className="block font-display text-lg font-semibold leading-tight tabular-nums text-forest">{formatBaht(toBaht(t.amount))}</span>
                  </span>
                  {t.from === uid ? (
                    <button className="btn btn-pink btn-sm shrink-0" onClick={() => setPaying(t)}>
                      <QrCode size={15} /> {tr("money.settle.pay")}
                    </button>
                  ) : mine ? (
                    <button className="btn btn-outline btn-sm shrink-0" disabled={busy === key} onClick={() => markPaid(t)}>
                      <Check size={15} /> {tr("money.settle.gotIt")}
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}

        {/* Per person */}
        {shown.length > 0 && (
          <>
            <h3 className="label mt-6">{tr("money.everyone")}</h3>
            <div className="card divide-y divide-sand overflow-hidden">
              {shown.map((b) => (
                <div key={b.uid} className="flex items-center gap-3 px-3.5 py-2.5">
                  <Avatar
                    profile={
                      profiles.get(b.uid) ?? {
                        uid: b.uid,
                        displayName: "",
                        photoURL: "",
                      }
                    }
                    size={30}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold text-ink">{name(b.uid)}</span>
                    <span className="block truncate text-[12.5px] tabular-nums text-muted">
                      {tr("money.paidShare", {
                        paid: formatBaht(toBaht(b.paid)),
                        share: formatBaht(toBaht(b.share)),
                      })}
                    </span>
                  </span>
                  <span className={`shrink-0 text-[14px] font-semibold tabular-nums ${b.net > 0 ? "text-forest-3" : b.net < 0 ? "text-pink-deep" : "text-muted"}`}>
                    {b.net > 0 ? tr("money.gets", { x: formatBaht(toBaht(b.net)) }) : b.net < 0 ? tr("money.owes", { x: formatBaht(toBaht(-b.net)) }) : tr("money.even")}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}

        {/* Paybacks so far */}
        {payments.length > 0 && (
          <>
            <h3 className="label mt-6">{tr("money.paidBack")}</h3>
            <ul className="border-t border-sand">
              {[...payments].reverse().map((p) => (
                <li key={p.id} className="flex items-center gap-3 border-b border-sand py-2.5">
                  <span className="min-w-0 flex-1 truncate text-[14px] text-ink">
                    {name(p.from)} → {fullName(p.to)}
                  </span>
                  <span className="shrink-0 text-[14px] font-semibold tabular-nums text-forest">{formatBaht(p.amount)}</span>
                  {p.createdBy === uid && (
                    <button
                      className="-mr-2 grid h-9 w-9 shrink-0 place-items-center rounded-full text-forest/40 transition hover:bg-cream hover:text-pink-deep"
                      aria-label={tr("money.settle.undo")}
                      onClick={() => deletePayment(tripId, p.id).catch(() => toast({ text: tr("money.settle.couldntUndo") }))}
                    >
                      <Undo2 size={16} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}

        <Link href={`/trips/${tripId}/summary`} onClick={onClose} className="mt-6 inline-flex text-[13px] font-bold text-pink hover:underline">
          {tr("money.settle.viewSummary")}
        </Link>
      </Sheet>

      <Sheet
        open={!!splittingId}
        onClose={() => setSplittingId(null)}
        title={splittingId === OTHER_BUCKET ? tr("money.otherCosts") : (places.find((p) => p.id === splittingId)?.name ?? "")}
      >
        {splittingId === OTHER_BUCKET ? (
          <div className="card divide-y divide-sand overflow-hidden">
            {expenses
              .filter((e) => buckets.bucketOf(e) === OTHER_BUCKET)
              .map((e) => {
                const isOpen = openCost === e.id;
                return (
                  <div key={e.id}>
                    <div className="flex items-center gap-2 pr-3.5 transition-colors hover:bg-cream">
                      <button
                        className="flex min-h-12 min-w-0 flex-1 items-center gap-3 py-2.5 pl-3.5 text-left"
                        aria-expanded={isOpen}
                        onClick={() => setOpenCost(isOpen ? null : e.id)}
                      >
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate text-[15px] ${e.label ? "text-ink" : "text-muted"}`}>{e.label || tr("money.unnamed")}</span>
                          <span className="block truncate text-[12.5px] text-muted">
                            {splitLabel(tr, e, crew, profiles, uid)}
                            {e.treats?.length ? ` · ${treatsSummary(tr, e.treats, profiles, uid)}` : ""}
                          </span>
                        </span>
                        <span className="shrink-0 text-[14px] font-semibold tabular-nums text-forest">{formatBaht(e.amount)}</span>
                        <ChevronDown size={16} className={`-mr-1 shrink-0 text-forest/30 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                      </button>
                      <PayerButton value={e.paidBy} crew={crew} profiles={profiles} me={uid} allowNone onChange={(paidBy) => setPayer(e, paidBy)} />
                    </div>
                    {isOpen && (
                      <div className="px-3.5 pb-3.5">
                        <GoersPicker
                          uid={uid}
                          value={e.splitWith}
                          onSave={(group) =>
                            updateExpenseSplit(tripId, e.id, {
                              paidBy: e.paidBy,
                              splitWith: group,
                            })
                          }
                          crew={crew}
                          profiles={profiles}
                          canEdit
                        />
                        <TreatEditor
                          uid={uid}
                          crew={crew}
                          profiles={profiles}
                          treats={e.treats ?? []}
                          total={e.paidBy ? toSatang(e.amount) : 0}
                          sharers={sharers(e, crew).length}
                          onSave={(treats) => setExpenseTreats(tripId, e.id, treats)}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        ) : splittingPlace ? (
          <>
            <span className="label">{tr("money.byPlace.costs")}</span>
            <div className="card mb-4 divide-y divide-sand overflow-hidden">
              {expenses
                .filter((e) => buckets.bucketOf(e) === splittingPlace.id)
                .map((e) => (
                  <div key={e.id} className="flex min-h-12 items-center gap-3 px-3.5 py-2">
                    <span className={`min-w-0 flex-1 truncate text-[15px] ${e.label ? "text-ink" : "text-muted"}`}>{e.label || tr("money.unnamed")}</span>
                    <span className="shrink-0 text-[14px] font-semibold tabular-nums text-forest">{formatBaht(e.amount)}</span>
                    <PayerButton value={e.paidBy} crew={crew} profiles={profiles} me={uid} allowNone onChange={(paidBy) => setPayer(e, paidBy)} />
                  </div>
                ))}
            </div>
            <GoersPicker
              uid={uid}
              value={splittingPlace.goers}
              onSave={(group) =>
                setPlaceGoers(
                  tripId,
                  splittingPlace,
                  expenses.filter((e) => buckets.bucketOf(e) === splittingPlace.id),
                  group,
                )
              }
              crew={crew}
              profiles={profiles}
              canEdit
            />
            <TreatEditor
              uid={uid}
              crew={crew}
              profiles={profiles}
              treats={splittingPlace.treats}
              total={expenses.filter((e) => buckets.bucketOf(e) === splittingPlace.id && e.paidBy).reduce((s, e) => s + toSatang(e.amount), 0)}
              sharers={splittingPlace.goers.filter((g) => crew.includes(g)).length || crew.length}
              onSave={(treats) => setPlaceTreats(tripId, splittingPlace.id, treats)}
            />
          </>
        ) : null}
      </Sheet>

      <PaySheet
        transfer={paying}
        onClose={() => setPaying(null)}
        tripId={tripId}
        toName={paying ? (profiles.get(paying.to)?.displayName ?? "") : ""}
        busy={!!paying && busy === `${paying.from}>${paying.to}`}
        onPaid={() => paying && markPaid(paying)}
      />
    </>
  );
}

/** The payee's PromptPay QR and the amount, then "I've paid". */
function PaySheet({
  transfer,
  onClose,
  tripId,
  toName,
  busy,
  onPaid,
}: {
  transfer: Transfer | null;
  onClose: () => void;
  tripId: string;
  toName: string;
  busy: boolean;
  onPaid: () => void;
}) {
  const { t } = useT();
  const [qr, setQr] = useState<string | null | undefined>(undefined);
  const to = transfer?.to;

  useEffect(() => {
    if (!to) return;
    setQr(undefined);
    let alive = true;
    fetchTripPayQr(tripId, to)
      .then((img) => alive && setQr(img))
      .catch(() => alive && setQr(null));
    return () => {
      alive = false;
    };
  }, [tripId, to]);

  const first = toName.split(" ")[0] || t("money.them");
  const toast = useToast();
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!qr) return;
    setSaving(true);
    try {
      const how = await saveImage(qr, `promptpay-${first.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-")}.jpg`);
      if (how === "downloaded") toast({ text: t("money.pay.saved") });
    } catch {
      toast({ text: t("money.pay.saveFailed") });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={!!transfer}
      onClose={onClose}
      title={t("money.pay.title", { name: first })}
      footer={
        <div className="flex gap-2">
          {qr && (
            <button className="btn btn-outline flex-1" disabled={saving} onClick={save}>
              <Download size={16} /> {t("money.pay.saveImage")}
            </button>
          )}
          <button className="btn btn-forest flex-1" disabled={busy} onClick={onPaid}>
            <Check size={16} /> {busy ? t("common.saving") : t("money.pay.ivePaid")}
          </button>
        </div>
      }
    >
      {transfer && (
        <div className="mx-auto max-w-[20rem]">
          <p className="text-center font-display text-5xl font-semibold tabular-nums text-forest">{formatBaht(toBaht(transfer.amount))}</p>
          <div className="mt-5">
            {qr === undefined ? (
              <div className="skeleton aspect-square w-full !rounded-2xl" />
            ) : qr ? (
              <div className="card p-4 shadow-soft">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qr} alt={t("money.pay.qrAlt", { name: first })} className="mx-auto max-h-[60dvh] w-auto max-w-full rounded-xl object-contain" />
              </div>
            ) : (
              <div className="grid aspect-square w-full place-items-center rounded-2xl bg-cream px-8 text-center">
                <span className="flex flex-col items-center gap-2">
                  <QrCode size={26} className="text-forest/50" />
                  <span className="text-[15px] font-semibold text-forest">{t("money.pay.noQr", { name: first })}</span>
                  <span className="text-[13px] text-muted">{t("money.pay.otherWay")}</span>
                </span>
              </div>
            )}
          </div>
          {qr && <BankApps />}
          {qr && <p className="mt-3 text-center text-[13px] text-muted">{t("money.pay.scanHint")}</p>}
        </div>
      )}
    </Sheet>
  );
}

/** Small bank-app icons that just open the app; hidden on desktop. */
function BankApps() {
  const { t } = useT();
  // Platform is only known in the browser; render nothing until then.
  const [state, setState] = useState<{
    platform: Platform;
    apps: BankApp[];
  } | null>(null);
  useEffect(() => {
    const platform = detectPlatform();
    setState({ platform, apps: orderByLast(bankAppsFor(platform)) });
  }, []);
  if (!state || !state.apps.length) return null;

  return (
    <div className="mt-4">
      <p className="label mb-2 text-center">{t("money.pay.openBank")}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {state.apps.map((b) => (
          <a
            key={b.id}
            href={bankAppUrl(b, state.platform)}
            onClick={() => rememberBank(b.id)}
            aria-label={t("money.pay.openApp", { name: b.name })}
            title={b.name}
            className="rounded-[10px] transition-transform active:scale-95"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/banks/${b.id}.webp`} alt="" width={36} height={36} className="size-9 rounded-[10px] shadow-soft" />
          </a>
        ))}
      </div>
    </div>
  );
}

/** Who paid at a place: up to 3 small overlapping avatars. */
function Payers({ uids, profiles }: { uids: string[]; profiles: Map<string, UserProfile> }) {
  if (!uids.length) return null;
  return (
    <span className="flex shrink-0 -space-x-1.5">
      {uids.slice(0, 3).map((u) => (
        <span key={u} className="rounded-full ring-2 ring-paper">
          <Avatar profile={profiles.get(u) ?? { uid: u, displayName: "", photoURL: "" }} size={22} />
        </span>
      ))}
    </span>
  );
}
