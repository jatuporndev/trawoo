"use client";

import { useEffect, useMemo, useState } from "react";
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronRight, GripVertical, Heart, LocateFixed, MessageCircle, Navigation, Plus, Wallet } from "lucide-react";
import { formatBaht, savePlaceOrder } from "@/lib/db";
import { formatTime } from "@/lib/dates";
import { placeMapsLink, routeLink } from "@/lib/maps";
import type { Place, UserProfile } from "@/lib/types";
import { GoogleMapsIcon } from "./ui";
import { useToast } from "./Toast";
import { Sheet } from "./Sheet";
import { useT } from "@/lib/i18n";

export interface DayGroup {
  id: string; // date string or "none"
  title: string;
  sub: string;
}

const NONE = "none";

function groupItems(places: Place[], groups: DayGroup[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  groups.forEach((g) => (out[g.id] = []));
  [...places]
    .sort((a, b) => a.order - b.order)
    .forEach((p) => {
      const key = p.date && out[p.date] ? p.date : NONE;
      (out[key] ??= []).push(p.id);
    });
  return out;
}

export function Itinerary({
  tripId,
  places,
  groups,
  canEdit,
  canLike,
  profiles,
  onOpen,
  onAdd,
  costs,
  onCosts,
}: {
  tripId: string;
  places: Place[];
  groups: DayGroup[];
  canEdit: boolean;
  canLike: boolean;
  profiles: Map<string, UserProfile>;
  onOpen: (p: Place) => void;
  onAdd: (date: string) => void;
  costs: Map<string, number>;
  onCosts: (p: Place) => void;
}) {
  const toast = useToast();
  const { t } = useT();
  const [optimistic, setOptimistic] = useState<Map<string, { order: number; date: string }>>(new Map());
  const [dragItems, setDragItems] = useState<Record<string, string[]> | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);

  // Fresh server data supersedes local guesses.
  useEffect(() => setOptimistic(new Map()), [places]);

  const merged = useMemo(
    () => places.map((p) => (optimistic.has(p.id) ? { ...p, ...optimistic.get(p.id)! } : p)),
    [places, optimistic],
  );
  const byId = useMemo(() => new Map(merged.map((p) => [p.id, p])), [merged]);
  const baseItems = useMemo(() => groupItems(merged, groups), [merged, groups]);
  const items = dragItems ?? baseItems;

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const findContainer = (id: string, src = items) => (id in src ? id : Object.keys(src).find((k) => src[k].includes(id)));

  const onDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id));
    setDragItems(baseItems);
    navigator.vibrate?.(8);
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const a = String(active.id);
    const o = String(over.id);
    setDragItems((prev) => {
      if (!prev) return prev;
      const from = findContainer(a, prev);
      const to = findContainer(o, prev);
      if (!from || !to || from === to) return prev;
      const toItems = prev[to];
      let index = toItems.length;
      if (!(o in prev)) {
        const overIndex = toItems.indexOf(o);
        const translated = active.rect.current.translated;
        const below = translated ? translated.top > over.rect.top + over.rect.height / 2 : false;
        index = overIndex >= 0 ? overIndex + (below ? 1 : 0) : toItems.length;
      }
      return {
        ...prev,
        [from]: prev[from].filter((x) => x !== a),
        [to]: [...toItems.slice(0, index), a, ...toItems.slice(index)],
      };
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const a = String(active.id);
    let next = dragItems ?? baseItems;
    setActiveId(null);
    setDragItems(null);
    if (!over) return;
    const container = findContainer(a, next);
    const overContainer = findContainer(String(over.id), next);
    if (!container) return;
    if (container === overContainer) {
      const list = next[container];
      const oldI = list.indexOf(a);
      const newI = list.indexOf(String(over.id));
      if (newI >= 0 && oldI !== newI) next = { ...next, [container]: arrayMove(list, oldI, newI) };
    }

    // Compute minimal writes: give the moved card a midpoint order; renumber the day if squeezed.
    const list = next[container];
    const i = list.indexOf(a);
    const date = container === NONE ? "" : container;
    const prevP = i > 0 ? byId.get(list[i - 1]) : undefined;
    const nextP = i < list.length - 1 ? byId.get(list[i + 1]) : undefined;
    const moved = byId.get(a)!;
    const changes: { id: string; order: number; date: string }[] = [];

    let order: number;
    if (prevP && nextP) order = (prevP.order + nextP.order) / 2;
    else if (prevP) order = prevP.order + 1024;
    else if (nextP) order = nextP.order - 1024;
    else order = moved.order;

    const squeezed = prevP && nextP && (nextP.order - prevP.order < 1e-6 || prevP.order >= nextP.order);
    if (squeezed) {
      list.forEach((id, idx) => {
        const p = byId.get(id)!;
        const o = (idx + 1) * 1024;
        if (p.order !== o || p.date !== date) changes.push({ id, order: o, date });
      });
    } else if (order !== moved.order || date !== moved.date) {
      changes.push({ id: a, order, date });
    }
    if (!changes.length) return;

    setOptimistic(new Map(changes.map((c) => [c.id, { order: c.order, date: c.date }])));
    savePlaceOrder(tripId, changes).catch(() => {
      setOptimistic(new Map());
      toast({ text: t("trip.moveFailed") });
    });
  };

  const active = activeId ? byId.get(activeId) : null;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setActiveId(null);
        setDragItems(null);
      }}
    >
      <div className="flex flex-col gap-7">
        {groups.map((g) => {
          const ids = items[g.id] ?? [];
          const dayPlaces = ids.map((id) => byId.get(id)).filter(Boolean) as Place[];
          return (
            <DayColumn
              key={g.id}
              group={g}
              ids={ids}
              places={dayPlaces}
              canEdit={canEdit}
              canLike={canLike}
              profiles={profiles}
              tripId={tripId}
              onOpen={onOpen}
              onAdd={() => onAdd(g.id === NONE ? "" : g.id)}
              costs={costs}
              onCosts={onCosts}
              dragging={!!activeId}
              singleGroup={groups.length === 1}
            />
          );
        })}
      </div>

      <DragOverlay dropAnimation={{ duration: 220, easing: "cubic-bezier(0.22, 1.2, 0.36, 1)" }}>
        {active ? (
          <div className="scale-[1.02]">
            <PlaceCardView place={active} index={0} lifted canLike={false} profiles={profiles} tripId={tripId} cost={costs.get(active.id) ?? 0} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function DayColumn({
  group,
  ids,
  places,
  canEdit,
  canLike,
  profiles,
  tripId,
  onOpen,
  onAdd,
  dragging,
  singleGroup,
  costs,
  onCosts,
}: {
  group: DayGroup;
  ids: string[];
  places: Place[];
  canEdit: boolean;
  canLike: boolean;
  profiles: Map<string, UserProfile>;
  tripId: string;
  onOpen: (p: Place) => void;
  onAdd: () => void;
  dragging: boolean;
  singleGroup: boolean;
  costs: Map<string, number>;
  onCosts: (p: Place) => void;
}) {
  const { t } = useT();
  const { setNodeRef, isOver } = useDroppable({ id: group.id, disabled: !canEdit });
  const [routing, setRouting] = useState(false);

  if (!canEdit && places.length === 0) return null;

  return (
    <section id={`day-${group.id}`} className="scroll-mt-36 md:scroll-mt-8">
      {!singleGroup && (
        <header className="mb-3 flex items-end justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <h3 className="font-display text-[1.35rem] font-semibold leading-none text-forest">{group.title}</h3>
            <span className="text-sm font-medium text-muted">{group.sub}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {places.length > 0 && (
              <button
                onClick={() => setRouting(true)}
                className="btn btn-ghost btn-sm !px-2.5 text-[13px]"
                title={t("trip.route.dayTitle")}
              >
                <Navigation size={14} /> {t("trip.route.button")}
              </button>
            )}
            {canEdit && (
              <button className="icon-btn !h-9 !w-9" onClick={onAdd} aria-label={t("trip.addTo", { day: group.title })}>
                <Plus size={18} />
              </button>
            )}
          </div>
        </header>
      )}
      <RouteSheet open={routing} onClose={() => setRouting(false)} places={places} title={group.title} />
      <SortableContext id={group.id} items={ids} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className={`flex min-h-[3.5rem] flex-col gap-2 rounded-2xl transition-colors ${
            isOver || (dragging && ids.length === 0) ? "bg-pink-soft/60 outline-2 outline-dashed outline-pink/40" : ""
          }`}
        >
          {places.map((p, i) => (
              <SortablePlace
                key={p.id}
                place={p}
                index={i}
                last={i === places.length - 1}
                canEdit={canEdit}
                canLike={canLike}
                profiles={profiles}
                tripId={tripId}
                onOpen={onOpen}
                cost={costs.get(p.id) ?? 0}
                onCosts={onCosts}
              />
            ))}
          {places.length === 0 && canEdit && !dragging && (
            <button
              onClick={onAdd}
              className="flex h-14 items-center justify-center gap-2 rounded-2xl border-[1.5px] border-dashed border-sand-deep text-sm font-semibold text-forest/50 transition hover:border-forest/40 hover:text-forest"
            >
              <Plus size={16} /> {t("trip.addPlace")}
            </button>
          )}
        </div>
      </SortableContext>
    </section>
  );
}

function SortablePlace(props: {
  place: Place;
  index: number;
  last: boolean;
  canEdit: boolean;
  canLike: boolean;
  profiles: Map<string, UserProfile>;
  tripId: string;
  onOpen: (p: Place) => void;
  cost: number;
  onCosts: (p: Place) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.place.id,
    disabled: !props.canEdit,
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      className={`place-enter flex touch-manipulation outline-none ${isDragging ? "opacity-30" : ""}`}
    >
      {/* Timeline rail: a dot per stop and a line to the next one */}
      <div className="relative w-2 shrink-0" aria-hidden>
        <span
          className={`absolute left-[3px] w-px bg-sand-deep ${props.index === 0 ? "top-1/2" : "top-0"} ${
            props.last ? "h-1/2" : "-bottom-2"
          } ${props.index === 0 && props.last ? "hidden" : ""}`}
        />
        <span
          className={`absolute left-0 top-1/2 h-[7px] w-[7px] -translate-y-1/2 rounded-full ${
            props.place.time ? "bg-forest" : "bg-paper ring-[1.5px] ring-sand-deep"
          }`}
        />
      </div>
      <div className="min-w-0 flex-1 pl-3">
        <PlaceCardView
          place={props.place}
          index={props.index}
          canLike={props.canLike}
          profiles={props.profiles}
          tripId={props.tripId}
          onOpen={() => props.onOpen(props.place)}
          draggable={props.canEdit}
          cost={props.cost}
          canSpend={props.canEdit}
          onCosts={() => props.onCosts(props.place)}
        />
      </div>
    </div>
  );
}

function PlaceCardView({
  place,
  index,
  lifted = false,
  canLike,
  profiles,
  tripId,
  onOpen,
  draggable = false,
  showTime = true,
  cost = 0,
  canSpend = false,
  onCosts,
}: {
  place: Place;
  index: number;
  showTime?: boolean;
  lifted?: boolean;
  canLike: boolean;
  profiles: Map<string, UserProfile>;
  tripId: string;
  onOpen?: () => void;
  draggable?: boolean;
  cost?: number;
  canSpend?: boolean;
  onCosts?: () => void;
}) {
  const { t } = useT();
  const comments = Math.max(0, place.commentCount ?? 0);
  return (
    <div
      role="button"
      tabIndex={-1}
      onClick={onOpen}
      className={`group relative flex cursor-pointer items-center gap-3 rounded-2xl bg-paper p-3 pr-1.5 ring-1 ring-sand sm:p-4 sm:pr-3 ${
        lifted ? "cursor-grabbing shadow-lift ring-2 ring-pink" : ""
      }`}
    >
      {draggable && (
        <GripVertical
          size={16}
          className="absolute left-1 top-1/2 hidden -translate-y-1/2 text-sand-deep opacity-0 transition group-hover:opacity-100 md:block"
        />
      )}
      <span
        className={`grid shrink-0 place-items-center ${
          place.emoji ? "emoji h-7 w-7 text-[1.4rem]" : "h-7 w-7 rounded-full bg-forest text-[13px] font-bold leading-none tabular-nums text-cream"
        }`}
      >
        {place.emoji || index + 1}
      </span>
      <div className="min-w-0 flex-1">
        {showTime && place.time && (
          <p className="text-[12px] font-semibold leading-none text-pink-deep tabular-nums mb-1">{formatTime(place.time)}</p>
        )}
        <h4 className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink">{place.name}</h4>
        {place.address && <p className="truncate text-[13px] text-muted">{place.address}</p>}
        {place.note && <p className="mt-1 line-clamp-2 text-[13.5px] leading-snug text-forest/75">{place.note}</p>}
        <p className="mt-1 flex items-center gap-2.5 text-[12px] tabular-nums">
          <span className={cost > 0 ? "font-semibold text-forest" : "font-medium text-muted"}>{formatBaht(cost)}</span>
          {place.likes.length > 0 && (
            <span className="inline-flex items-center gap-1 font-medium text-muted" aria-label={t("trip.card.likes", { n: place.likes.length })}>
              <Heart size={12} strokeWidth={2.25} /> {place.likes.length}
            </span>
          )}
          {comments > 0 && (
            <span className="inline-flex items-center gap-1 font-medium text-muted" aria-label={t("trip.card.comments", { n: comments })}>
              <MessageCircle size={12} strokeWidth={2.25} /> {comments}
            </span>
          )}
        </p>
      </div>
      <div className="flex shrink-0 items-center" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
        {(cost > 0 || canSpend) && (
          <button
            type="button"
            onClick={onCosts}
            className="grid h-10 w-10 place-items-center rounded-full text-forest/40 transition-colors hover:text-forest"
            aria-label={cost > 0 ? t("trip.card.costs", { amount: formatBaht(cost) }) : t("trip.card.addCost")}
            title={cost > 0 ? t("trip.costs") : t("trip.card.addCost")}
          >
            <Wallet size={17} strokeWidth={2.25} />
          </button>
        )}
        <a
          href={placeMapsLink(place)}
          target="_blank"
          rel="noopener noreferrer"
          className="icon-btn"
          aria-label={t("trip.openInMaps")}
          title={t("trip.openInMaps")}
        >
          <GoogleMapsIcon size={19} />
        </a>
      </div>
    </div>
  );
}

function RouteSheet({ open, onClose, places, title }: { open: boolean; onClose: () => void; places: Place[]; title: string }) {
  const { t } = useT();
  const fromHere = routeLink(places, "here");
  const fromFirst = routeLink(places, "first");
  const first = places[0];
  const option = (href: string, icon: React.ReactNode, label: string, sub: string) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClose}
      className="flex min-h-16 items-center gap-3.5 px-4 py-3 transition-colors hover:bg-cream active:bg-cream"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-cream text-forest">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold text-forest">{label}</span>
        <span className="block truncate text-[13px] text-muted">{sub}</span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-forest/30" />
    </a>
  );
  const stops = t(places.length === 1 ? "trip.route.stops_one" : "trip.route.stops_other", { n: places.length });

  return (
    <Sheet open={open} onClose={onClose} title={t("trip.route.title", { day: title })}>
      <div className="pt-1">
        <div className="card divide-y divide-sand overflow-hidden">
          {fromHere && option(fromHere, <LocateFixed size={19} />, t("trip.route.fromHere"), t("trip.route.navigateNow", { stops }))}
          {fromFirst &&
            first &&
            option(fromFirst, <span className="text-[13px] font-bold">1</span>, t("trip.route.fromFirst", { name: first.name }), t("trip.route.wholeDay"))}
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
          <GoogleMapsIcon size={13} /> {t("trip.route.opens")}{places.length > 10 ? t("trip.route.first10") : ""}
        </p>
      </div>
    </Sheet>
  );
}
