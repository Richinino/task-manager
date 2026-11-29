import { addDays, timeToMinutes, zonedInstant } from "@/lib/dates";
import { DEFAULT_FIXED_MIN } from "@/lib/day-timeline";

/**
 * Automatické odškrtnutie — kedy sa úloha s `autoComplete` zaráta ako hotová.
 *
 * Tréning sa stane. Nemá zmysel ho odškrtávať ručne, a keď sa to raz
 * zabudne, návyk aj týždenný prehľad tvrdia, že nebol. Predpoklad sa preto
 * otáča: keď čas úlohy prejde, je hotová — a ručne sa rieši len výnimka.
 *
 * Čisté funkcie bez `new Date()` — „teraz" prichádza zvonku, ako všade.
 */

/** Čo z úlohy treba na výpočet. Stačí riadok z `tasks`. */
export interface AutoCompleteTask {
  plannedDate: string | null;
  plannedTime: string | null;
  estimateMin: number | null;
  allDay: boolean;
}

export interface AutoCompleteMoment {
  /** Od tohto okamihu sa úloha smie odškrtnúť. */
  dueAt: Date;
  /**
   * Čo sa zapíše do `completed_at`.
   *
   * Nie „teraz", ale chvíľa, keď sa vec naozaj stala. Včerajší tréning,
   * ktorý appka odškrtne dnes ráno, patrí včerajšku — návyk si deň berie
   * práve z `completed_at` a inak by mu včerajšok chýbal a dnešok bol
   * zarátaný zadarmo.
   */
  completedAt: Date;
}

/**
 * Kedy sa úloha odškrtne sama. `null`, keď na to nemá deň.
 *
 * - **S hodinou:** na konci svojho bloku — hodina + odhad. Bez odhadu
 *   s rovnakou dĺžkou, akú jej kreslí os dňa (`DEFAULT_FIXED_MIN`), aby
 *   sa neodškrtla skôr, než na osi skončí.
 * - **Bez hodiny a celodenná:** na konci svojho dňa. Zapíše sa posledná
 *   sekunda toho dňa, aby `completed_at` padlo do správneho dňa.
 * - **Blok cez polnoc** (23:30 + 2 h) sa zarazí na konci dňa — úloha
 *   patrí dňu, na ktorý je naplánovaná.
 */
export function autoCompleteMoment(
  task: AutoCompleteTask,
  timeZone: string,
): AutoCompleteMoment | null {
  if (task.plannedDate === null) return null;

  const endOfDay = zonedInstant(addDays(task.plannedDate, 1), "00:00", timeZone);
  if (endOfDay === null) return null;
  const wholeDay: AutoCompleteMoment = {
    dueAt: endOfDay,
    completedAt: new Date(endOfDay.getTime() - 1000),
  };

  const startMin = task.allDay ? null : timeToMinutes(task.plannedTime?.slice(0, 5));
  if (startMin === null) return wholeDay;

  const endMin = startMin + Math.max(0, task.estimateMin ?? DEFAULT_FIXED_MIN);
  if (endMin >= 24 * 60) return wholeDay;

  const end = zonedInstant(task.plannedDate, minutesToTime(endMin), timeZone);
  if (end === null) return wholeDay;
  return { dueAt: end, completedAt: end };
}

/** Prešiel už čas úlohy? Bez dňa nikdy. */
export function isAutoCompleteDue(
  task: AutoCompleteTask,
  timeZone: string,
  now: Date,
): boolean {
  const moment = autoCompleteMoment(task, timeZone);
  return moment !== null && moment.dueAt.getTime() <= now.getTime();
}

/** Krátky popis do rozhrania: „o 18:30" alebo „večer". */
export function autoCompleteLabel(task: AutoCompleteTask): string {
  const startMin = task.allDay ? null : timeToMinutes(task.plannedTime?.slice(0, 5));
  if (startMin === null) return "na konci dňa";
  const endMin = startMin + Math.max(0, task.estimateMin ?? DEFAULT_FIXED_MIN);
  if (endMin >= 24 * 60) return "na konci dňa";
  return `o ${minutesToTime(endMin)}`;
}

function minutesToTime(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
