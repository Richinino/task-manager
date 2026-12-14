import "server-only";

import { agendaDateSk, agendaTimeLabel, agendaTypeLabel, hhmm, isCancelled } from "@/lib/agenda";
import { addDays } from "@/lib/dates";
import {
  EVENT_KIND_LABEL,
  RESPONSE_LABEL,
  budgetEligible,
  eventsOnDay,
  reminderLabel,
  type CalendarEvent,
} from "@/lib/google-calendar";
import type { AgendaItemRow } from "@/server/queries/agenda";
import type { LessonRow } from "@/server/queries/school";
import type { TaskWithRelations } from "@/server/queries/tasks";

/*
  Tvar dát pre MCP nástroje.

  Model dostane kompaktný JSON — len polia, podľa ktorých sa dá rozhodovať,
  bez farieb a interných väzieb. Mená polí sú anglické (sú to kľúče API),
  hodnoty sú tak, ako ich človek zapísal, teda po slovensky.
*/

export interface McpTask {
  id: string;
  title: string;
  status: string;
  planned: string | null;
  time: string | null;
  due: string | null;
  estimateMin: number | null;
  /** 1 najvyššia … 3 bežná. */
  priority: number;
  energy: string | null;
  context: string | null;
  project: string | null;
  area: string | null;
  subject: string | null;
  tags: string[];
  allDay: boolean;
  /** Odškrtne sa sama, keď jej čas prejde (tréning). Len keď áno. */
  autoComplete?: true;
  isPriorityOfDay: boolean;
  /** Koľkokrát sa už odložila na neskôr. */
  postponed: number;
  /** Len pri opakovanej — odškrtnutie či zahodenie založí ďalší výskyt. */
  recurring?: true;
  note?: string;
  /** Poznámka je dlhšia než to, čo model dostal. */
  noteTruncated?: true;
}

/** Koľko z poznámky dostane model. Dlhšiu nech nepíše celú nanovo — stratil by koniec. */
const NOTE_LIMIT = 500;

function noteFields(raw: string | null, withNote: boolean): { note?: string; noteTruncated?: true } {
  const note = raw?.trim();
  if (!withNote || note === undefined || note === "") return {};
  return note.length > NOTE_LIMIT
    ? { note: `${note.slice(0, NOTE_LIMIT)}…`, noteTruncated: true }
    : { note };
}

export function mcpTask(task: TaskWithRelations, withNote = false): McpTask {
  return {
    id: task.id,
    title: task.title,
    status: task.status,
    planned: task.plannedDate,
    time: hhmm(task.plannedTime),
    due: task.dueDate,
    estimateMin: task.estimateMin,
    priority: task.priority,
    energy: task.energy,
    context: task.context,
    project: task.project?.name ?? null,
    area: task.area?.name ?? null,
    subject: task.subject?.code ?? null,
    tags: task.tags.map((tag) => tag.name),
    allDay: task.allDay,
    ...(task.autoComplete ? { autoComplete: true as const } : {}),
    isPriorityOfDay: task.isFrog,
    postponed: task.postponeCount,
    ...(task.recurrenceRule !== null ? { recurring: true as const } : {}),
    ...noteFields(task.note, withNote),
  };
}

/**
 * Udalosť alebo deadline. Polia sú tie isté, ktoré berú `update_event`
 * a `create_event` — model tak vidí, čo presne mení.
 */
export function mcpAgenda(item: AgendaItemRow, todayIso: string) {
  return {
    id: item.id,
    kind: item.kind,
    /** `exam` · `oral` · `submit` · `other` — hodnota pre `update_event`. */
    type: item.type,
    label: agendaTypeLabel(item.type),
    title: item.title,
    date: item.date,
    endDate: item.endDate,
    /** Pri deadline je `end` hodina „do" a `start` chýba. */
    start: hhmm(item.startTime),
    end: hhmm(item.endTime),
    /** Poradie vyučovacej hodiny, keď písomka leží na hodine — čas je z rozvrhu. */
    lesson: item.period,
    when: `${agendaDateSk(item, todayIso)} · ${agendaTimeLabel(item)}`,
    place: item.place,
    subject: item.subject?.code ?? null,
    cancelled: isCancelled(item),
    /** Príprava (úlohy pod udalosťou): hotové / všetky. */
    prep: item.progress.total > 0 ? `${item.progress.done}/${item.progress.total}` : null,
    grade: item.grade,
    ...(item.gradeNote ? { gradeNote: item.gradeNote } : {}),
    ...noteFields(item.note, true),
  };
}

export function mcpLesson(lesson: LessonRow) {
  return {
    period: lesson.period,
    time: `${lesson.startTime}–${lesson.endTime}`,
    subject: lesson.subjectName ?? lesson.subjectCode,
    room: lesson.room,
    cancelled: lesson.cancelled,
    substitutionFor: lesson.originalSubjectName ?? lesson.originalSubjectCode,
    note: lesson.note,
  };
}

/**
 * Udalosť z Google Kalendára. Prázdne polia sa vynechajú, aby model nečítal
 * stĺpce `null`. Popis sa skracuje — celý je v Google cez `link`.
 */
/** „Týka sa ťa?" pre model: yes / no / ask (ešte nerozhodnuté). */
function concernsLabel(event: CalendarEvent): string {
  if (event.mine === true) {
    if (event.mineAuto) return "yes (you created it)";
    return event.mineForSeries ? "yes (whole series)" : "yes";
  }
  if (event.mine === false) return event.mineForSeries ? "no (whole series)" : "no";
  return "ask";
}

export function mcpEvent(event: CalendarEvent & { minutes?: number }) {
  const time = event.allDay
    ? "celý deň"
    : `${event.start ?? "?"}–${event.end ?? "?"}`;
  const description =
    event.description === null
      ? null
      : event.description.length > 500
        ? `${event.description.slice(0, 500)}…`
        : event.description;

  const out = {
    /* Id a séria len pri kalendári „pýtať sa" — iba tam s nimi Claude niečo robí. */
    id: event.ask ? event.id : null,
    seriesId: event.ask ? event.seriesKey : null,
    concernsYou: event.ask && budgetEligible(event) ? concernsLabel(event) : null,
    title: event.title,
    calendar: event.calendarName,
    time,
    days: event.endDate > event.startDate ? `${event.startDate} až ${event.endDate}` : null,
    minutes: event.minutes,
    countsInTimeBudget: event.countsInBudget,
    freeTime: event.busy ? null : true,
    kind: EVENT_KIND_LABEL[event.kind],
    category: event.category,
    tentative: event.tentative || null,
    myResponse: event.response === null ? null : RESPONSE_LABEL[event.response],
    location: event.location,
    description,
    createdBy: event.createdBy,
    createdByYou: event.createdBySelf || null,
    attendees:
      event.attendees.length === 0
        ? null
        : event.attendees.map((a) => (a.response === null ? a.name : `${a.name} (${RESPONSE_LABEL[a.response]})`)),
    recurring: event.recurring || null,
    reminders: event.reminders.length === 0 ? null : event.reminders.map(reminderLabel),
    private: event.private || null,
    meetLink: event.meetLink,
    link: event.link,
  };
  return Object.fromEntries(
    Object.entries(out).filter(([, value]) => value !== null && value !== undefined),
  );
}

/** Udalosti z kalendára po dňoch od `fromIso` po `toIso` — len dni, kde niečo je. */
export function calendarByDay(
  events: readonly CalendarEvent[],
  fromIso: string,
  toIso: string,
  timeZone: string,
): Record<string, ReturnType<typeof mcpEvent>[]> {
  const out: Record<string, ReturnType<typeof mcpEvent>[]> = {};
  for (let day = fromIso; day <= toIso; day = addDays(day, 1)) {
    const onDay = eventsOnDay(events, day, timeZone);
    if (onDay.length > 0) out[day] = onDay.map((event) => mcpEvent(event));
  }
  return out;
}

/** Výsledok nástroja — JSON v textovom obsahu, ako ho MCP klienti čítajú najspoľahlivejšie. */
export function jsonResult(data: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] };
}

/** Neúspech nástroja — `isError`, aby model vedel, že akcia neprebehla. */
export function errorResult(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}
