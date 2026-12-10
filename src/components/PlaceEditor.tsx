"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Heart, Link2, Pencil, SendHorizontal, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { addComment, addPlace, deleteComment, deletePlace, formatBaht, toggleLike, updatePlace, type PlaceInput } from "@/lib/db";
import { useProfiles } from "@/lib/hooks";
import { isMapsUrl, placeMapsLink, resolvePlaceInput } from "@/lib/maps";
import { suggestEmoji } from "@/lib/emoji-data";
import { formatDay, formatTime, timeAgo } from "@/lib/dates";
import type { Comment, Expense, Place, UserProfile } from "@/lib/types";
import { Sheet } from "./Sheet";
import { EmojiField, EmojiPanel } from "./EmojiPicker";
import { Avatar, GoogleMapsIcon, Segmented, Spinner } from "./ui";
import { ExpenseComposer, ExpenseLedger } from "./ExpenseSheet";
import { useToast } from "./Toast";
import { useT } from "@/lib/i18n";

export type PlaceTab = "details" | "costs";

export interface DayOption {
  value: string; // "" = anytime
  label: string;
  sub?: string;
}

const blank = (): PlaceInput => ({
  name: "",
  url: "",
  address: "",
  lat: null,
  lng: null,
  note: "",
  date: "",
  time: "",
  emoji: "",
});

export function PlaceEditor({
  open,
  onClose,
  tripId,
  place,
  prefill,
  dayOptions,
  freeDates,
  canEdit,
  nextOrder,
  comments,
  onCommentPosted,
  onCommentDeleted,
  tab,
  onTab,
  costs,
  crew,
  profiles,
}: {
  open: boolean;
  onClose: () => void;
  tripId: string;
  place: Place | null;
  prefill: Partial<PlaceInput> | null;
  dayOptions: DayOption[];
  freeDates: boolean; // trip has no dates → show a date input
  canEdit: boolean;
  nextOrder: (date: string) => number;
  comments: Comment[] | null; // this place's comments, oldest first; null while loading
  onCommentPosted: (c: Comment) => void;
  onCommentDeleted: (placeId: string, id: string) => void;
  tab: PlaceTab; // which tab the detail view shows (the wallet icon opens "costs")
  onTab: (t: PlaceTab) => void;
  costs: Expense[]; // this place's costs
  crew: string[];
  profiles: Map<string, UserProfile>;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const { t } = useT();
  const [form, setForm] = useState<PlaceInput>(blank);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [emojiTouched, setEmojiTouched] = useState(false);
  const [nameTouched, setNameTouched] = useState(false);
  const [linkState, setLinkState] = useState<"idle" | "loading" | "ok" | "bad">("idle");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [mode, setMode] = useState<"view" | "edit">("edit");
  const [confirmingComment, setConfirmingComment] = useState<string | null>(null);
  const lastResolved = useRef("");
  const authors = useProfiles((comments ?? []).map((c) => c.authorId));

  const fillFrom = (p: Place) => {
    const { name, url, address, lat, lng, note, date, time, emoji } = p;
    setForm({ name, url, address, lat, lng, note, date, time, emoji });
    setEmojiTouched(true);
    setNameTouched(true);
    setLinkState(url ? "ok" : "idle");
    lastResolved.current = url;
  };

  // An existing place opens on its detail view; a new one goes straight to the form.
  // Keyed on the id so live updates to the place don't reset the sheet.
  useEffect(() => {
    if (!open) return;
    setEmojiOpen(false);
    setBusy(false);
    setConfirmDelete(false);
    setMode(place ? "view" : "edit");
    setConfirmingComment(null);
    if (place) {
      fillFrom(place);
    } else {
      const f = { ...blank(), ...prefill };
      if (!f.emoji && f.name) f.emoji = suggestEmoji(f.name) ?? "";
      setForm(f);
      setEmojiTouched(false);
      setNameTouched(!!prefill?.name);
      setLinkState(prefill?.url ? "ok" : "idle");
      lastResolved.current = prefill?.url ?? "";
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, place?.id, prefill]);

  const startEdit = () => {
    if (!place) return;
    fillFrom(place); // pick up any changes made since the sheet opened
    setConfirmDelete(false);
    setMode("edit");
  };

  const set = <K extends keyof PlaceInput>(k: K, v: PlaceInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  const onLink = async (raw: string) => {
    set("url", raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      setLinkState("idle");
      return;
    }
    if (trimmed === lastResolved.current) return;
    if (!/^https?:\/\//i.test(trimmed) && !trimmed.includes("http")) {
      setLinkState("idle");
      return;
    }
    setLinkState("loading");
    lastResolved.current = trimmed;
    const parsed = await resolvePlaceInput(trimmed);
    if (!parsed) {
      setLinkState(isMapsUrl(trimmed) ? "ok" : "bad");
      return;
    }
    setLinkState("ok");
    setForm((f) => {
      const name = nameTouched && f.name ? f.name : parsed.name || f.name;
      return {
        ...f,
        url: parsed.url,
        name,
        address: parsed.address || f.address,
        lat: parsed.lat,
        lng: parsed.lng,
        emoji: emojiTouched ? f.emoji : (suggestEmoji(name) ?? f.emoji),
      };
    });
  };

  const save = async () => {
    if (!user || !form.name.trim()) return;
    setBusy(true);
    try {
      if (place) {
        await updatePlace(tripId, place.id, user.uid, form);
        toast({ text: t("trip.place.updated") });
        setBusy(false);
        setMode("view");
        return;
      }
      await addPlace(tripId, user.uid, form, nextOrder(form.date));
      toast({ text: t("trip.place.added", { name: form.name }) });
      onClose();
    } catch (e) {
      console.error(e);
      toast({ text: t("trip.couldntSave") });
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!user || !place) return;
    setBusy(true);
    try {
      await deletePlace(tripId, place, user.uid);
      toast({ text: t("trip.place.removed", { name: place.name }) });
      onClose();
    } catch {
      toast({ text: t("trip.place.removeFailed") });
      setBusy(false);
    }
  };

  // ---------- detail view ----------
  if (place && mode === "view") {
    const liked = !!user && place.likes.includes(user.uid);
    const commentCount = comments?.length ?? place.commentCount ?? 0;
    const costTotal = costs.reduce((s, e) => s + e.amount, 0);
    const when = [place.date && formatDay(place.date, { weekday: true }), place.time && formatTime(place.time)]
      .filter(Boolean)
      .join(" · ");
    return (
      <Sheet
        open={open}
        onClose={onClose}
        title={
          <span className="flex items-center gap-2.5">
            {place.emoji && <span className="emoji">{place.emoji}</span>}
            <span className="line-clamp-2">{place.name}</span>
          </span>
        }
        tall
        footer={
          !user ? undefined : tab === "details" ? (
            <CommentComposer
              onSend={async (text) => {
                const c = await addComment(tripId, user.uid, place, text, canEdit);
                if (c) onCommentPosted(c);
              }}
            />
          ) : canEdit ? (
            <ExpenseComposer
              key={`${place.id}:${place.goers.join(",")}`}
              tripId={tripId}
              uid={user.uid}
              placeId={place.id}
              placeName={place.name}
              crew={crew}
              profiles={profiles}
              goers={place.goers}
            />
          ) : undefined
        }
      >
        <div className="flex flex-col gap-4 pt-1">
          {when && <p className="-mt-1 text-sm font-semibold text-forest">{when}</p>}
          <Segmented
            id="place-tab"
            value={tab}
            onChange={onTab}
            options={[
              ["details", commentCount ? t("trip.place.detailsN", { n: commentCount }) : t("trip.place.details")],
              ["costs", costTotal ? t("trip.place.costsN", { amount: formatBaht(costTotal) }) : t("trip.costs")],
            ]}
          />
          {tab === "costs" ? (
            <div>
              <ExpenseLedger tripId={tripId} uid={user?.uid ?? ""} expenses={costs} profiles={profiles} crew={crew} canEdit={canEdit} />
            </div>
          ) : (
          <>
          {place.address && <p className="-mt-1 text-[15px] text-muted">{place.address}</p>}
          {place.note && (
            <p className="whitespace-pre-wrap rounded-xl bg-cream p-3.5 text-[15px] leading-relaxed text-forest">{place.note}</p>
          )}
          <div className="flex gap-2">
            <a href={placeMapsLink(place)} target="_blank" rel="noopener noreferrer" className="btn btn-outline min-w-0 flex-1">
              <GoogleMapsIcon size={18} /> Google Maps
            </a>
            <button
              type="button"
              onClick={() => user && toggleLike(tripId, place, user.uid).catch(() => {})}
              className={`btn btn-outline shrink-0 !px-3.5 ${liked ? "!text-pink" : ""}`}
              aria-label={liked ? t("trip.place.unlike") : t("trip.place.like")}
            >
              <Heart size={17} fill={liked ? "currentColor" : "none"} strokeWidth={2.25} />
              {place.likes.length > 0 && place.likes.length}
            </button>
            {canEdit && (
              <button type="button" onClick={startEdit} className="btn btn-outline shrink-0 !px-3.5">
                <Pencil size={16} /> {t("common.edit")}
              </button>
            )}
          </div>

          <section className="border-t border-sand pt-4">
            <h3 className="label">{t("trip.place.comments")}{!!comments?.length && ` · ${comments.length}`}</h3>
            {comments === null ? (
              <p className="flex items-center gap-2 text-sm text-muted">
                <Spinner className="h-4 w-4" /> {t("common.loading")}
              </p>
            ) : comments.length === 0 ? (
              <p className="text-sm text-muted">{t("trip.place.noComments")}</p>
            ) : (
              <ul className="flex flex-col gap-3.5">
                {comments.map((c) => {
                  const author = authors.get(c.authorId);
                  return (
                    <li key={c.id} className="flex gap-2.5">
                      <Avatar profile={author} size={30} className="shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] leading-tight">
                          <span className="font-semibold text-forest">{author?.displayName.split(" ")[0] ?? t("common.someone")}</span>
                          <span className="ml-1.5 text-muted">{timeAgo(c.createdAt?.toDate())}</span>
                          {c.authorId === user?.uid &&
                            (confirmingComment === c.id ? (
                              <span className="ml-2">
                                <span className="text-forest">{t("trip.place.deleteQ")}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmingComment(null);
                                    deleteComment(tripId, place.id, c.id)
                                      .then(() => onCommentDeleted(place.id, c.id))
                                      .catch(() => toast({ text: t("trip.place.deleteFailed") }));
                                  }}
                                  className="ml-2 font-semibold text-pink-deep"
                                >
                                  {t("trip.yes")}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmingComment(null)}
                                  className="ml-2 font-semibold text-muted"
                                >
                                  {t("trip.no")}
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmingComment(c.id)}
                                className="ml-2 text-muted hover:text-pink-deep"
                              >
                                {t("common.delete")}
                              </button>
                            ))}
                        </p>
                        <p className="mt-0.5 whitespace-pre-wrap break-words text-[15px] leading-snug text-ink">{c.text}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          </>
          )}
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={place ? t("trip.place.edit") : t("trip.addPlace")}
      footer={
        <div className="flex gap-2.5">
          {place && (
            <button
              className={`btn ${confirmDelete ? "btn-pink" : "btn-outline"} shrink-0`}
              onClick={() => (confirmDelete ? remove() : setConfirmDelete(true))}
              disabled={busy}
              aria-label={t("trip.place.removePlace")}
            >
              <Trash2 size={17} />
              {confirmDelete && t("trip.place.removeQ")}
            </button>
          )}
          <button className="btn btn-pink flex-1" onClick={save} disabled={busy || !form.name.trim()}>
            {busy ? t("common.saving") : place ? t("common.save") : t("trip.place.addToTrip")}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-5 pt-2">
        {/* Link */}
        <div>
          <a
            href={
              form.name.trim()
                ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(form.name.trim())}`
                : "https://www.google.com/maps"
            }
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-outline mb-4 w-full"
          >
            <GoogleMapsIcon size={20} /> {t("trip.place.openMaps")}
          </a>
          <span className="label">{t("trip.place.mapsLink")}</span>
          <div className="relative">
            <Link2 size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
            <input
              className="field !pl-11 !pr-11"
              placeholder={t("trip.place.linkPlaceholder")}
              inputMode="url"
              value={form.url}
              onChange={(e) => onLink(e.target.value)}
            />
            <span className="absolute right-4 top-1/2 -translate-y-1/2">
              <AnimatePresence mode="wait">
                {linkState === "loading" && (
                  <motion.span key="l" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    <Spinner className="h-4 w-4 text-forest-3" />
                  </motion.span>
                )}
                {linkState === "ok" && form.url && (
                  <motion.span
                    key="ok"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    className="grid h-5 w-5 place-items-center rounded-full bg-forest text-cream"
                  >
                    <Check size={12} strokeWidth={3} />
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
          </div>
          {linkState === "bad" && <p className="mt-1.5 text-xs font-semibold text-pink-deep">{t("trip.place.badLink")}</p>}
          {linkState === "idle" && !form.url && (
            <p className="mt-1.5 text-xs text-muted">{t("trip.place.linkHint")}</p>
          )}
        </div>

        {/* Emoji + name */}
        <div>
          <span className="label">{t("trip.place.place")}</span>
          <div className="flex items-center gap-3">
            <EmojiField value={form.emoji} onChange={(e) => set("emoji", e)} open={emojiOpen} setOpen={setEmojiOpen} size="md" allowClear />
            <input
              className="field font-semibold"
              placeholder={t("trip.place.name")}
              value={form.name}
              maxLength={200}
              onChange={(e) => {
                setNameTouched(true);
                const name = e.target.value;
                setForm((f) => ({ ...f, name, emoji: emojiTouched ? f.emoji : (suggestEmoji(name) ?? f.emoji) }));
              }}
            />
          </div>
          <EmojiPanel
            open={emojiOpen}
            allowClear
            onPick={(e) => {
              set("emoji", e);
              setEmojiTouched(true);
              setEmojiOpen(false);
            }}
          />
          {form.address && <p className="mt-2 truncate px-1 text-[13px] text-muted">{form.address}</p>}
        </div>

        {/* Day */}
        <div>
          <span className="label">{t("trip.place.day")}</span>
          {freeDates ? (
            <div className="flex gap-2">
              <input type="date" className="field" value={form.date} onChange={(e) => set("date", e.target.value)} />
              {form.date && (
                <button type="button" className="btn btn-outline shrink-0" onClick={() => set("date", "")}>
                  {t("trip.anytime")}
                </button>
              )}
            </div>
          ) : (
            <div className="scrollbar-none -mx-5 flex gap-2 overflow-x-auto px-5 md:-mx-7 md:px-7">
              {dayOptions.map((d) => {
                const on = form.date === d.value;
                return (
                  <button
                    key={d.value || "none"}
                    type="button"
                    onClick={() => set("date", d.value)}
                    className={`flex shrink-0 flex-col items-center justify-center rounded-xl px-3.5 py-2 transition-colors ${
                      on ? "bg-forest text-cream" : "bg-paper text-forest shadow-[inset_0_0_0_1.5px_var(--color-sand)] hover:bg-sand/50"
                    }`}
                  >
                    <span className="text-[13px] font-bold">{d.label}</span>
                    {d.sub && <span className={`text-[11px] ${on ? "text-cream/70" : "text-muted"}`}>{d.sub}</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Time */}
        <div>
          <span className="label">{t("trip.place.time")}</span>
          <div className="flex gap-2">
            <input type="time" className="field" value={form.time} onChange={(e) => set("time", e.target.value)} />
            {form.time && (
              <button type="button" className="btn btn-outline shrink-0" onClick={() => set("time", "")}>
                {t("trip.clear")}
              </button>
            )}
          </div>
        </div>

        {/* Note */}
        <div>
          <span className="label">{t("trip.place.notes")}</span>
          <textarea
            className="field"
            rows={3}
            maxLength={2000}
            placeholder={t("trip.place.notesPlaceholder")}
            value={form.note}
            onChange={(e) => set("note", e.target.value)}
          />
        </div>
      </div>
    </Sheet>
  );
}

function CommentComposer({ onSend }: { onSend: (text: string) => Promise<void> }) {
  const toast = useToast();
  const { t } = useT();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    try {
      await onSend(body);
      setText("");
    } catch {
      toast({ text: t("trip.place.postFailed") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <input
        className="field"
        placeholder={t("trip.place.addComment")}
        value={text}
        maxLength={1000}
        enterKeyHint="send"
        onChange={(e) => setText(e.target.value)}
      />
      <button type="submit" className="btn btn-pink shrink-0 !px-3.5" disabled={!text.trim() || busy} aria-label={t("trip.place.postComment")}>
        <SendHorizontal size={18} />
      </button>
    </form>
  );
}
