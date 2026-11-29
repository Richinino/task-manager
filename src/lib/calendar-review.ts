import { addDays, parseIsoDate, startOfWeek } from "@/lib/dates";
import { budgetEligible, type CalendarEvent } from "@/lib/google-calendar";

/**
 * Týždenný prehľad rodinného kalendára — „čo z toho sa ťa týka?".
 *
 * Raz za týždeň, v deň pred začiatkom týždňa (nedeľa) a v jeho prvý deň
 * (pondelok), ukáže Dnes všetky udalosti z kalendárov „pýtať sa" na
 * najbližší týždeň. Ostatné dni sa nepýta nahlas — nerozhodnutá udalosť
 * má len značku „týka sa ťa?" priamo v kalendári dňa.
 *
 * Čisté funkcie, dnešok prichádza zvonku.
 */

export interface ReviewRange {
  /** Prvý deň, vrátane. */
  from: string;
  /** Posledný deň, vrátane. */
  to: string;
}

/**
 * Za aké dni sa dnes pýtať. `null` = dnes nie je deň prehľadu.
 *
 * - V prvý deň týždňa: od dneška do konca týždňa.
 * - Deň pred ním: od dneška do konca budúceho týždňa — v nedeľu večer sa
 *   chystáš na pondelok, a dnešok ešte môže mať nerozhodnutý koncert.
 */
export function familyReviewRange(todayIso: string, weekStartsOn = 1): ReviewRange | null {
  const weekday = parseIsoDate(todayIso).getDay();
  const dayBefore = (weekStartsOn + 6) % 7;

  if (weekday === weekStartsOn) {
    return { from: todayIso, to: addDays(startOfWeek(todayIso, weekStartsOn), 6) };
  }
  if (weekday === dayBefore) {
    return { from: todayIso, to: addDays(todayIso, 7) };
  }
  return null;
}

/** Udalosti, o ktorých sa v prehľade rozhoduje: z kalendára „pýtať sa" a zaberajú čas. */
export function reviewableEvents<T extends CalendarEvent>(events: readonly T[]): T[] {
  return events.filter((event) => event.ask && budgetEligible(event));
}

/** Rozdelí udalosti podľa prvého dňa, v poradí dní. */
export function groupByStartDate<T extends CalendarEvent>(
  events: readonly T[],
): { date: string; events: T[] }[] {
  const days = new Map<string, T[]>();
  for (const event of events) {
    const list = days.get(event.startDate);
    if (list === undefined) days.set(event.startDate, [event]);
    else list.push(event);
  }
  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, list]) => ({ date, events: list }));
}
