"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { formatBaht } from "@/lib/db";
import { toBaht, treatAmounts } from "@/lib/split";
import type { Treat, UserProfile } from "@/lib/types";
import { Avatar } from "./ui";
import { PayerButton, firstName } from "./SplitPicker";
import { useToast } from "./Toast";
import { useT } from "@/lib/i18n";

type T = ReturnType<typeof useT>["t"];

const QUICK = [10, 20, 50];

/** "Mint covers 10%" · "Mint covers ฿200" */
export function treatLabel(t: T, treat: Treat, profiles: Map<string, UserProfile>, me: string) {
  const name = firstName(t, profiles, treat.by, me);
  const self = treat.by === me; // "You cover", not "You covers"
  return treat.pct != null
    ? t(self ? "money.treat.pctMe" : "money.treat.pct", { name, pct: treat.pct })
    : t(self ? "money.treat.bahtMe" : "money.treat.baht", { name, x: formatBaht(treat.baht ?? 0) });
}

/** One line for a list row: the single treat, or how many people chip in. */
export function treatsSummary(t: T, treats: Treat[], profiles: Map<string, UserProfile>, me: string) {
  if (!treats.length) return "";
  return treats.length === 1 ? treatLabel(t, treats[0], profiles, me) : t("money.treat.many", { n: new Set(treats.map((x) => x.by)).size });
}

/**
 * People covering part of a bill, as a % or a fixed amount. What they cover
 * comes off first; the rest is split as usual with them still in it.
 */
export function TreatEditor({
  uid,
  crew,
  profiles,
  treats,
  total,
  sharers,
  onSave,
}: {
  uid: string;
  crew: string[];
  profiles: Map<string, UserProfile>;
  treats: Treat[];
  total: number; // satang of the bill (costs with a payer)
  sharers: number; // how many split what's left, for the preview
  onSave: (treats: Treat[]) => Promise<void>;
}) {
  const { t } = useT();
  const toast = useToast();
  const [editing, setEditing] = useState<number | null>(null); // index, or treats.length for a new one
  const [by, setBy] = useState(uid);
  const [unit, setUnit] = useState<"pct" | "baht">("pct");
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);

  const covered = treatAmounts(treats, total).reduce((s, x) => s + x.amount, 0);
  const each = sharers > 0 ? Math.ceil((total - covered) / sharers) : 0;

  const open = (i: number) => {
    const cur = treats[i];
    setEditing(i);
    setBy(cur?.by ?? uid);
    setUnit(cur?.baht != null ? "baht" : "pct");
    setValue(cur ? String(cur.pct ?? cur.baht ?? "") : "");
  };

  const num = parseFloat(value.replace(/,/g, ""));
  const valid = isFinite(num) && num > 0 && (unit === "baht" || num <= 100);

  const save = async (next: Treat[]) => {
    setBusy(true);
    try {
      await onSave(next);
      setEditing(null);
    } catch {
      toast({ text: t("common.couldntSave") });
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    if (!valid || editing == null) return;
    const item: Treat = unit === "pct" ? { by, pct: Math.round(num * 100) / 100 } : { by, baht: Math.round(num * 100) / 100 };
    const next = [...treats];
    next.splice(editing, editing < treats.length ? 1 : 0, item);
    save(next);
  };

  return (
    <div className="mt-4">
      <span className="label">{t("money.treat.title")}</span>
      <div className="card divide-y divide-sand overflow-hidden">
        {treats.map((tr, i) =>
          editing === i ? null : (
            <div key={i} className="flex min-h-12 items-center gap-3 px-3.5 py-2">
              <button className="flex min-w-0 flex-1 items-center gap-2.5 text-left" onClick={() => open(i)}>
                <Avatar profile={profiles.get(tr.by) ?? { uid: tr.by, displayName: "", photoURL: "" }} size={26} />
                <span className="min-w-0 flex-1 truncate text-[14px] text-ink">{treatLabel(t, tr, profiles, uid)}</span>
              </button>
              {tr.pct != null && <span className="shrink-0 text-[13px] tabular-nums text-muted">{formatBaht(toBaht(treatAmounts(treats, total)[i].amount))}</span>}
              <button
                className="-mr-2 grid h-9 w-9 shrink-0 place-items-center rounded-full text-forest/30 transition hover:bg-cream hover:text-pink-deep"
                aria-label={t("common.remove")}
                disabled={busy}
                onClick={() => save(treats.filter((_, k) => k !== i))}
              >
                <X size={16} strokeWidth={2.5} />
              </button>
            </div>
          ),
        )}

        {editing != null ? (
          <form
            className="flex flex-col gap-2.5 p-3.5"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <PayerButton value={by} crew={crew} profiles={profiles} me={uid} onChange={setBy} heading={t("money.treat.who")} />
              {QUICK.map((p) => (
                <button
                  key={p}
                  type="button"
                  className="chip !h-9"
                  data-active={unit === "pct" && num === p}
                  onClick={() => {
                    setUnit("pct");
                    setValue(String(p));
                  }}
                >
                  {p}%
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <input
                  className="field !pr-20 font-semibold tabular-nums"
                  inputMode="decimal"
                  placeholder="0"
                  aria-label={t("money.treat.amountAria")}
                  value={value}
                  onChange={(e) => setValue(e.target.value.replace(/[^\d.,]/g, ""))}
                />
                {/* % or ฿, inside the field */}
                <span className="absolute right-1.5 top-1/2 flex -translate-y-1/2 rounded-full bg-sand p-0.5">
                  {(["pct", "baht"] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      className={`h-7 w-8 rounded-full text-[13px] font-bold transition-colors ${unit === u ? "bg-forest text-cream" : "text-forest/60"}`}
                      aria-pressed={unit === u}
                      onClick={() => setUnit(u)}
                    >
                      {u === "pct" ? "%" : "฿"}
                    </button>
                  ))}
                </span>
              </div>
              <button type="button" className="btn btn-ghost shrink-0 !px-3" onClick={() => setEditing(null)}>
                {t("common.cancel")}
              </button>
              <button type="submit" className="btn btn-forest shrink-0 !px-4" disabled={!valid || busy}>
                {busy ? t("common.saving") : t("common.save")}
              </button>
            </div>
          </form>
        ) : (
          treats.length < 10 && (
            <button
              className="flex min-h-12 w-full items-center gap-2.5 px-3.5 text-left text-[14px] font-semibold text-forest transition-colors hover:bg-cream"
              onClick={() => open(treats.length)}
            >
              <Plus size={16} strokeWidth={2.5} /> {t("money.treat.add")}
            </button>
          )
        )}
      </div>
      {treats.length > 0 && sharers > 0 && total > 0 && (
        <p className="mt-2 text-[13px] tabular-nums text-muted">{t("money.treat.rest", { x: formatBaht(toBaht(each)) })}</p>
      )}
    </div>
  );
}
