/**
 * Evento de XP: lo único que se persiste (#216, FR-006). Todo lo demás (nivel,
 * racha, logros) se deriva de la lista de eventos, así una regla nueva aplica
 * también al historial.
 */

import { XP_ACTIVITY_KINDS, xpFor, type XpActivity, type XpActivityKind } from "./xp-rules";

export interface XpEvent {
  kind: XpActivityKind;
  xp: number;
  /** Día local (días desde epoch) en que se ganó. */
  day: number;
  /** Instante (ms epoch). */
  at: number;
  /** Conversación sin errores (alimenta el logro «Clean sheet»). */
  clean?: boolean;
  /**
   * Cuántas actividades resume (por defecto 1). Sólo lo llevan los eventos
   * compactados: así recortar el historial no baja el XP ni los logros.
   */
  count?: number;
}

/** Actividades que representa un evento (1 salvo en eventos compactados). */
export function eventCount(event: XpEvent): number {
  return event.count ?? 1;
}

/** Guarda del borde: el origen es disco local y puede venir corrupto. */
export function isXpEvent(value: unknown): value is XpEvent {
  if (typeof value !== "object" || value === null) return false;
  const e = value as Record<string, unknown>;
  return (
    typeof e.kind === "string" &&
    (XP_ACTIVITY_KINDS as readonly string[]).includes(e.kind) &&
    typeof e.xp === "number" &&
    Number.isFinite(e.xp) &&
    e.xp >= 0 &&
    typeof e.day === "number" &&
    typeof e.at === "number" &&
    (e.clean === undefined || typeof e.clean === "boolean") &&
    (e.count === undefined || (Number.isInteger(e.count) && (e.count as number) >= 1))
  );
}

function eventFor(activity: XpActivity, at: number, day: number): XpEvent {
  const event: XpEvent = { kind: activity.kind, xp: xpFor(activity), day, at };
  if (activity.kind === "conversation" && activity.turns > 0 && activity.errors === 0) {
    event.clean = true;
  }
  return event;
}

export function eventsFor(activities: readonly XpActivity[], when: { at: number; day: number }): XpEvent[] {
  return activities.map((a) => eventFor(a, when.at, when.day));
}

function groupKey(e: XpEvent): string {
  return `${e.day}|${e.kind}|${e.clean === true}`;
}

/** Funde eventos del mismo día, tipo y limpieza en uno solo, sin perder XP ni conteos. */
function groupEvents(events: readonly XpEvent[]): XpEvent[] {
  const groups = new Map<string, XpEvent>();
  for (const e of events) {
    const key = groupKey(e);
    const prev = groups.get(key);
    groups.set(
      key,
      prev
        ? { ...prev, xp: prev.xp + e.xp, at: Math.max(prev.at, e.at), count: eventCount(prev) + eventCount(e) }
        : { ...e, count: eventCount(e) },
    );
  }
  return [...groups.values()].sort((a, b) => a.day - b.day);
}

/**
 * Mantiene el historial bajo `max` sin cambiar nada de lo que se deriva de él
 * (XP, nivel, racha, meta, logros): los eventos más viejos se funden por día y
 * tipo en vez de descartarse. Si ni así entra, se funde todo: el tamaño queda
 * acotado por días × tipos, que crece mucho más lento que las actividades.
 */
export function compactEvents(events: readonly XpEvent[], max: number): readonly XpEvent[] {
  if (events.length <= max) return events;
  const keepRecent = Math.floor(max / 2);
  const recent = events.slice(events.length - keepRecent);
  const partial = [...groupEvents(events.slice(0, events.length - keepRecent)), ...recent];
  return partial.length <= max ? partial : groupEvents(events);
}
