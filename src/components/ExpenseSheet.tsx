"use client";

import { useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { addExpense, deleteExpense, formatBaht, updateExpenseSplit, type SplitInput } from "@/lib/db";
import { timeAgo } from "@/lib/dates";
import type { Expense, UserProfile } from "@/lib/types";
import { Sheet } from "./Sheet";
import { useToast } from "./Toast";
import { PayerButton, firstName, splitLabel } from "./SplitPicker";
import { Avatar } from "./ui";
import { useT } from "@/lib/i18n";

/**
 * The trip's "other costs" (placeId ""): costs not tied to a place, such as
 * tolls and fuel. A place's own costs live in its sheet's Costs tab.
 */
export function ExpenseSheet({
  open,
  onClose,
  tripId,
  uid,
  placeId,
  title,
  expenses,
  profiles,
  crew,
  canEdit,
}: {
  open: boolean;
  onClose: () => void;
  tripId: string;
  uid: string;
  placeId: string;
  title: string;
  expenses: Expense[];
  profiles: Map<string, UserProfile>;
  crew: string[];
  canEdit: boolean;
}) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        canEdit ? (
          <ExpenseComposer
            key={`${open}:${placeId}`}
            tripId={tripId}
            uid={uid}
            placeId={placeId}
            placeName=""
            crew={crew}
            profiles={profiles}
          />
        ) : undefined
      }
    >
      <ExpenseLedger tripId={tripId} uid={uid} expenses={expenses} profiles={profiles} crew={crew} canEdit={canEdit} />
    </Sheet>
  );
}

/** Total, then each cost (oldest first). Tap a cost to change who paid or who shares it. */
export function ExpenseLedger({
  tripId,
  uid,
  expenses,
  profiles,
  crew,
  canEdit,
}: {
  tripId: string;
  uid: string;
  expenses: Expense[]; // already filtered to this place / "other"
  profiles: Map<string, UserProfile>;
  crew: string[];
  canEdit: boolean;
}) {
  const toast = useToast();
  const { t } = useT();
  const total = expenses.reduce((s, e) => s + e.amount, 0);

  return (
    <>
      <p className="font-display text-4xl font-semibold leading-none tabular-nums text-forest">{formatBaht(total)}</p>
      <p className="mt-1.5 text-sm text-muted">
        {expenses.length ? t(expenses.length === 1 ? "money.costs_one" : "money.costs_other", { n: expenses.length }) : t("money.ledger.empty")}
      </p>

      {expenses.length > 0 && (
        <ul className="mt-4 border-t border-sand">
          {expenses.map((e) => {
            const body = (
              <>
                <p className={`truncate text-[15px] ${e.label ? "text-ink" : "text-muted"}`}>{e.label || t("money.unnamed")}</p>
                <p className="truncate text-[12.5px] text-muted">
                  {[e.paidBy ? t("money.paidByName", { name: firstName(t, profiles, e.paidBy, uid) }) : "", splitLabel(t, e, crew, profiles, uid), timeAgo(e.createdAt?.toDate())]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </>
            );
            return (
              <li key={e.id} className="flex items-center gap-3 border-b border-sand py-3">
                <div className="min-w-0 flex-1">{body}</div>
                <span className="shrink-0 text-[15px] font-semibold tabular-nums text-forest">{formatBaht(e.amount)}</span>
                {canEdit && (
                  <PayerButton
                    value={e.paidBy}
                    crew={crew}
                    profiles={profiles}
                    me={uid}
                    allowNone
                    onChange={(paidBy) => updateExpenseSplit(tripId, e.id, { paidBy, splitWith: e.splitWith }).catch(() => toast({ text: t("common.couldntSave") }))}
                  />
                )}
                {canEdit && (
                  <button
                    className="-mr-2 grid h-9 w-9 shrink-0 place-items-center rounded-full text-forest/30 transition hover:bg-cream hover:text-pink-deep"
                    aria-label={t("money.ledger.deleteAria", { label: e.label || t("money.ledger.costFallback") })}
                    onClick={() => deleteExpense(tripId, e.id).catch(() => toast({ text: t("money.ledger.couldntDelete") }))}
                  >
                    <X size={16} strokeWidth={2.5} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/**
 * Who paid, who shares it, then amount + label. Lives in a sheet footer.
 * Draft state resets when it remounts, so give it a `key` per place / opening.
 */
export function ExpenseComposer({
  tripId,
  uid,
  placeId,
  placeName,
  crew,
  profiles,
  goers = [],
}: {
  tripId: string;
  uid: string;
  placeId: string; // "" = other costs
  placeName: string; // for the activity line
  crew: string[];
  profiles: Map<string, UserProfile>;
  goers?: string[]; // the place's "split between" (set on the Split costs sheet); [] = everyone
}) {
  const toast = useToast();
  const { t } = useT();
  const [amount, setAmount] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  // Whoever logs it isn't always who paid. Who shares it follows the place.
  const [paidBy, setPaidBy] = useState(uid);
  const amountRef = useRef<HTMLInputElement>(null);

  const value = parseFloat(amount.replace(/,/g, ""));
  const valid = isFinite(value) && value > 0 && value < 1e9;
  const draftSplit: SplitInput = { paidBy, splitWith: goers };

  const add = async () => {
    if (!valid || busy) return;
    setBusy(true);
    try {
      await addExpense(tripId, uid, { amount: value, label, placeId, ...draftSplit }, placeName);
      setAmount("");
      setLabel("");
      amountRef.current?.focus();
    } catch {
      toast({ text: t("common.couldntSave") });
    } finally {
      setBusy(false);
    }
  };

  return (
    // Sheet footers only pad 0.5rem on phones; match the desktop 1.25rem so the inputs clear the edge.
    <div className="pb-3 md:pb-0">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <div className="relative w-24 shrink-0">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-muted">฿</span>
          <input
            ref={amountRef}
            className="field !pl-8 !pr-2 font-semibold tabular-nums"
            inputMode="decimal"
            placeholder="0"
            aria-label={t("money.composer.amountAria")}
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))}
          />
        </div>
        <input
          className="field min-w-0 flex-1"
          placeholder={placeId ? t("money.composer.whatForPlaceholder") : t("money.composer.otherPlaceholder")}
          aria-label={t("money.composer.whatForAria")}
          maxLength={100}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <span className="flex items-center">
          <PayerButton value={paidBy} crew={crew} profiles={profiles} me={uid} onChange={setPaidBy} allowNone />
        </span>
        <button type="submit" className="btn btn-forest shrink-0 !px-4" disabled={!valid || busy}>
          {t("common.add")}
        </button>
      </form>
    </div>
  );
}

/**
 * "Who went" for one place: costs logged here split between them by default,
 * so a place only part of the crew went to doesn't need fixing cost by cost.
 */
export function GoersPicker({
  uid,
  value,
  onSave,
  crew,
  profiles,
  canEdit,
}: {
  uid: string;
  value: string[]; // the saved group; [] = everyone
  onSave: (group: string[]) => Promise<void>; // [] when everyone is picked
  crew: string[];
  profiles: Map<string, UserProfile>;
  canEdit: boolean;
}) {
  const toast = useToast();
  const { t } = useT();
  const saved = value.length ? value.filter((g) => crew.includes(g)) : crew;
  const [picked, setPicked] = useState<string[]>(saved);
  const savedKey = saved.join(",");
  useEffect(() => setPicked(savedKey ? savedKey.split(",") : []), [savedKey]);

  const everyone = crew.every((c) => picked.includes(c));
  const save = async (next: string[]) => {
    if (!next.length) return; // somebody went
    const prev = picked;
    setPicked(next);
    try {
      await onSave(crew.every((c) => next.includes(c)) ? [] : next);
    } catch {
      setPicked(prev);
      toast({ text: t("common.couldntSave") });
    }
  };

  if (!canEdit) {
    if (everyone) return null;
    return (
      <p className="text-[13px] text-muted">
        {t("money.goers.title")}: {picked.map((id) => firstName(t, profiles, id, uid)).join(", ")}
      </p>
    );
  }

  return (
    <div className="card p-3.5">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[13px] font-semibold text-forest">
          {t("money.goers.title")} · {everyone ? t("money.everyone") : t(picked.length === 1 ? "money.people_one" : "money.people_other", { n: picked.length })}
        </span>
        {!everyone && (
          <button type="button" className="text-[12px] font-bold text-pink hover:underline" onClick={() => save(crew)}>
            {t("money.everyone")}
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {crew.map((id) => {
          const on = picked.includes(id);
          return (
            <PersonChip
              key={id}
              id={id}
              on={on}
              check
              profiles={profiles}
              me={uid}
              onClick={() => save(on ? picked.filter((x) => x !== id) : [...picked, id])}
            />
          );
        })}
      </div>
    </div>
  );
}

function PersonChip({
  id,
  on,
  check = false,
  profiles,
  me,
  onClick,
}: {
  id: string;
  on: boolean;
  check?: boolean;
  profiles: Map<string, UserProfile>;
  me: string;
  onClick: () => void;
}) {
  const { t } = useT();
  return (
    <button type="button" className="chip !h-8 shrink-0 !pl-1 !text-[13px]" data-active={on} onClick={onClick} aria-pressed={on}>
      <Avatar profile={profiles.get(id) ?? { uid: id, displayName: "", photoURL: "" }} size={22} />
      {firstName(t, profiles, id, me)}
      {check && on && <Check size={13} strokeWidth={3} className="-mr-0.5" />}
    </button>
  );
}
