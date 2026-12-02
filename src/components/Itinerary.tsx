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
import { motion } from "motion/react";
import { GripVertical, Heart, Navigation, Plus, SquareArrowOutUpRight } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { savePlaceOrder, toggleLike } from "@/lib/db";
import { formatTime } from "@/lib/dates";
import { placeMapsLink, routeLink } from "@/lib/maps";
import type { Place, UserProfile } from "@/lib/types";
import { Avatar } from "./ui";
import { useToast } from "./Toast";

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
  showAuthors,
  profiles,
  onOpen,
  onAdd,
}: {
  tripId: string;
  places: Place[];
  groups: DayGroup[];
  canEdit: boolean;
  canLike: boolean;
  showAuthors: boolean;
  profiles: Map<string, UserProfile>;
  onOpen: (p: Place) => void;
  onAdd: (date: string) => void;
}) {
  const toast = useToast();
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
      toast({ text: "Couldn't move that. Try again?", emoji: "⚠️" });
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
              showAuthors={showAuthors}
              profiles={profiles}
              tripId={tripId}
              onOpen={onOpen}
              onAdd={() => onAdd(g.id === NONE ? "" : g.id)}
              dragging={!!activeId}
              singleGroup={groups.length === 1}
            />
          );
        })}
      </div>

      <DragOverlay dropAnimation={{ duration: 220, easing: "cubic-bezier(0.22, 1.2, 0.36, 1)" }}>
        {active ? (
          <div className="rotate-[-1.5deg] scale-[1.03]">
            <PlaceCardView place={active} index={0} lifted canLike={false} showAuthor={false} profiles={profiles} tripId={tripId} />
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
  showAuthors,
  profiles,
  tripId,
  onOpen,
  onAdd,
  dragging,
  singleGroup,
}: {
  group: DayGroup;
  ids: string[];
  places: Place[];
  canEdit: boolean;
  canLike: boolean;
  showAuthors: boolean;
  profiles: Map<string, UserProfile>;
  tripId: string;
  onOpen: (p: Place) => void;
  onAdd: () => void;
  dragging: boolean;
  singleGroup: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: group.id, disabled: !canEdit });
  const route = routeLink(places);

  if (!canEdit && places.length === 0) return null;

  return (
    <section>
      {!singleGroup && (
        <header className="mb-3 flex items-end justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <h3 className="font-display text-[1.6rem] font-semibold leading-none text-forest">{group.title}</h3>
            <span className="text-sm font-medium text-muted">{group.sub}</span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {route && (
              <a
                href={route}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-ghost btn-sm !h-8 !px-2.5 text-[13px]"
                title="Route this day in Google Maps"
              >
                <Navigation size={14} /> Route
              </a>
            )}
            {canEdit && (
              <button className="icon-btn !h-8 !w-8" onClick={onAdd} aria-label={`Add to ${group.title}`}>
                <Plus size={18} />
              </button>
            )}
          </div>
        </header>
      )}
      <SortableContext id={group.id} items={ids} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          className={`flex min-h-[3.5rem] flex-col gap-2.5 rounded-[1.4rem] transition-colors ${
            isOver || (dragging && ids.length === 0) ? "bg-pink-soft/60 outline-2 outline-dashed outline-pink/40" : ""
          }`}
        >
          {places.map((p, i) => (
              <SortablePlace
                key={p.id}
                place={p}
                index={i}
                canEdit={canEdit}
                canLike={canLike}
                showAuthor={showAuthors}
                profiles={profiles}
                tripId={tripId}
                onOpen={onOpen}
              />
            ))}
          {places.length === 0 && canEdit && !dragging && (
            <button
              onClick={onAdd}
              className="flex h-14 items-center justify-center gap-2 rounded-[1.4rem] border-2 border-dashed border-sand-deep text-sm font-semibold text-forest/50 transition hover:border-forest/40 hover:text-forest"
            >
              <Plus size={16} /> Add a place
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
  canEdit: boolean;
  canLike: boolean;
  showAuthor: boolean;
  profiles: Map<string, UserProfile>;
  tripId: string;
  onOpen: (p: Place) => void;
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
      className={`place-enter touch-manipulation outline-none ${isDragging ? "opacity-30" : ""}`}
    >
      <PlaceCardView
        place={props.place}
        index={props.index}
        canLike={props.canLike}
        showAuthor={props.showAuthor}
        profiles={props.profiles}
        tripId={props.tripId}
        onOpen={() => props.onOpen(props.place)}
        draggable={props.canEdit}
      />
    </div>
  );
}

function PlaceCardView({
  place,
  index,
  lifted = false,
  canLike,
  showAuthor,
  profiles,
  tripId,
  onOpen,
  draggable = false,
}: {
  place: Place;
  index: number;
  lifted?: boolean;
  canLike: boolean;
  showAuthor: boolean;
  profiles: Map<string, UserProfile>;
  tripId: string;
  onOpen?: () => void;
  draggable?: boolean;
}) {
  const { user } = useAuth();
  const liked = !!user && place.likes.includes(user.uid);
  const author = profiles.get(place.createdBy);

  return (
    <div
      role="button"
      tabIndex={-1}
      onClick={onOpen}
      className={`group relative flex cursor-pointer items-start gap-3 rounded-[1.4rem] bg-paper p-3.5 pr-2.5 ring-1 ring-sand transition-shadow sm:p-4 sm:pr-3 ${
        lifted ? "cursor-grabbing shadow-lift ring-2 ring-pink" : "hover:shadow-soft"
      }`}
    >
      {draggable && (
        <GripVertical
          size={16}
          className="absolute left-1 top-1/2 hidden -translate-y-1/2 text-sand-deep opacity-0 transition group-hover:opacity-100 md:block"
        />
      )}
      <span
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${
          place.emoji ? "bg-cream text-2xl" : "bg-forest font-display text-lg font-semibold text-cream"
        }`}
      >
        {place.emoji || index + 1}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <div className="flex items-center gap-2">
          <h4 className="truncate text-[15.5px] font-semibold leading-snug text-ink">{place.name}</h4>
          {place.time && (
            <span className="tag shrink-0 bg-pink-soft !text-[11px] text-pink-deep">{formatTime(place.time)}</span>
          )}
        </div>
        {place.address && <p className="truncate text-[13px] text-muted">{place.address}</p>}
        {place.note && <p className="mt-1 line-clamp-2 text-[13.5px] leading-snug text-forest/75">{place.note}</p>}
        {showAuthor && author && (
          <span className="mt-2 inline-flex items-center gap-1.5 text-[11.5px] font-medium text-muted">
            <Avatar profile={author} size={16} /> {author.displayName.split(" ")[0]}
          </span>
        )}
      </div>
      <div className="flex shrink-0 items-center" onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
        {(canLike || place.likes.length > 0) && (
          <motion.button
            whileTap={{ scale: 0.75 }}
            disabled={!canLike}
            onClick={() => user && toggleLike(tripId, place, user.uid).catch(() => {})}
            className={`flex h-9 items-center gap-1 rounded-full px-2 text-[13px] font-bold transition-colors ${
              liked ? "text-pink" : "text-forest/40 hover:text-pink"
            }`}
            aria-label={liked ? "Unlike" : "Like"}
          >
            <motion.span key={String(liked)} initial={{ scale: liked ? 0.4 : 1 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 600, damping: 12 }}>
              <Heart size={17} fill={liked ? "currentColor" : "none"} strokeWidth={2.25} />
            </motion.span>
            {place.likes.length > 0 && place.likes.length}
          </motion.button>
        )}
        <a
          href={placeMapsLink(place)}
          target="_blank"
          rel="noopener noreferrer"
          className="icon-btn !h-9 !w-9 text-forest/60 hover:text-forest"
          aria-label="Open in Google Maps"
          title="Open in Google Maps"
        >
          <SquareArrowOutUpRight size={17} />
        </a>
      </div>
    </div>
  );
}
