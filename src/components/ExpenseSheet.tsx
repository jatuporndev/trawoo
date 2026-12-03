"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { addExpense, deleteExpense, formatBaht } from "@/lib/db";
import { timeAgo } from "@/lib/dates";
import type { Expense, UserProfile } from "@/lib/types";
import { Sheet } from "./Sheet";
import { useToast } from "./Toast";

/**
 * A small ledger: one place's costs, or the trip's "other costs" (placeId "").
 * `expenses` arrives already filtered. Oldest first, composer pinned at the bottom.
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
  canEdit: boolean;
}) {
  const toast = useToast();
  const [amount, setAmount] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setAmount("");
    setLabel("");
  }, [open, placeId]);

  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const value = parseFloat(amount.replace(/,/g, ""));
  const valid = isFinite(value) && value > 0 && value < 1e9;

  const add = async () => {
    if (!valid || busy) return;
    setBusy(true);
    try {
      await addExpense(tripId, uid, { amount: value, label, placeId }, placeId ? title : "");
      setAmount("");
      setLabel("");
      amountRef.current?.focus();
    } catch {
      toast({ text: "Couldn't save that. Try again?" });
    } finally {
      setBusy(false);
    }
  };

  const composer = canEdit && (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        add();
      }}
    >
      <div className="relative w-28 shrink-0">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-muted">฿</span>
        <input
          ref={amountRef}
          className="field !pl-8 !pr-2 font-semibold tabular-nums"
          inputMode="decimal"
          placeholder="0"
          aria-label="Amount in baht"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))}
        />
      </div>
      <input
        className="field min-w-0 flex-1"
        placeholder={placeId ? "What for?" : "Tolls, fuel, parking…"}
        aria-label="What for"
        maxLength={100}
        value={label}
        onChange={(e) => setLabel(e.target.value)}
      />
      <button type="submit" className="btn btn-forest shrink-0 !px-4" disabled={!valid || busy}>
        Add
      </button>
    </form>
  );

  return (
    <Sheet open={open} onClose={onClose} title={title} footer={composer || undefined}>
      <p className="font-display text-4xl font-semibold leading-none tabular-nums text-forest">{formatBaht(total)}</p>
      <p className="mt-1.5 text-sm text-muted">
        {expenses.length ? `${expenses.length} ${expenses.length === 1 ? "cost" : "costs"}` : "Nothing logged yet."}
      </p>

      {expenses.length > 0 && (
        <ul className="mt-4 border-t border-sand">
          {expenses.map((e) => {
            const who = profiles.get(e.createdBy)?.displayName.split(" ")[0];
            return (
              <li key={e.id} className="flex items-center gap-3 border-b border-sand py-3">
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-[15px] ${e.label ? "text-ink" : "text-muted"}`}>{e.label || "Untitled"}</p>
                  <p className="text-[12.5px] text-muted">
                    {[who, timeAgo(e.createdAt?.toDate())].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <span className="shrink-0 text-[15px] font-semibold tabular-nums text-forest">{formatBaht(e.amount)}</span>
                {canEdit && (
                  <button
                    className="-mr-2 grid h-9 w-9 shrink-0 place-items-center rounded-full text-forest/30 transition hover:bg-cream hover:text-pink-deep"
                    aria-label={`Delete ${e.label || "cost"}`}
                    onClick={() => deleteExpense(tripId, e.id).catch(() => toast({ text: "Couldn't delete that." }))}
                  >
                    <X size={16} strokeWidth={2.5} />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Sheet>
  );
}
